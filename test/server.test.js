import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient, editionStart } from '../server/genrank.js';
import { createApp } from '../server/app.js';
import { sampleRaw } from './fixtures/sample.js';

const reply = (status, body, headers) => new Response(JSON.stringify(body), { status, headers });
async function setup(t, fetchFn, opts = {}) {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'resume-'));
  const client = fetchFn && createClient({ key: 'grk_secret', cacheDir, base: 'http://api.test/v2', fetchFn, ...opts });
  const server = createApp({ client }).listen(0);
  await new Promise((r) => server.once('listening', r));
  t.after(() => server.close());
  return (p) => fetch(`http://127.0.0.1:${server.address().port}${p}`);
}
const fake = (calls, over = {}) => async (url, init) => {
  const u = new URL(url); calls.push(u); assert.equal(init.headers.Authorization, 'Bearer grk_secret');
  const kind = u.pathname.endsWith('/search') ? 'search' : u.pathname.endsWith('/history') ? 'history' : u.pathname.endsWith('/graph') ? 'graph' : u.pathname.endsWith('/results') ? 'answers' : 'detail';
  if (over[kind]) return over[kind](u);
  return reply(200, kind === 'search' ? { entities: [{ id: 'a', name: '가', match: { kind: 'exact' } }] } : sampleRaw[kind]);
};

test('이력서 한 장에 4번 호출하고, 다시 열면 호출하지 않는다', async (t) => {
  const calls = []; const get = await setup(t, fake(calls));
  const b = await (await get('/api/brief?id=sample-pay')).json();
  assert.equal(b.name, '샘플페이'); assert.deepEqual(b.missing, []); assert.equal(calls.length, 4);
  assert.ok(calls.every((u) => u.searchParams.get('language') === 'ko'));
  await get('/api/brief?id=sample-pay'); assert.equal(calls.length, 4);
});
test('일부가 실패하면 나머지로 쓰고 빠진 칸을 알린다', async (t) => {
  const get = await setup(t, fake([], { graph: () => reply(500, { code: 'INTERNAL_ERROR' }) }));
  const res = await get('/api/brief?id=x'); assert.equal(res.status, 200); assert.deepEqual((await res.json()).missing, ['graph']);
});
test('이름과 같은 회사를 먼저 열고, 없으면 검색해 많이 나온 순으로 보여준다', async (t) => {
  let calls = []; let get = await setup(t, fake(calls, { detail: () => reply(200, { entity: { id: 'u1', name: '가나전자', score_summary: { mentions_4w: 50 } } }) }));
  await get('/api/search?q=가나전자');
  assert.deepEqual((await (await get('/api/search?q=가나전자')).json()).companies.map((c) => c.id), ['가나전자']);
  assert.equal(calls.length, 1);
  const hit = (name, mentions_4w, kind) => ({ id: name, name, score_summary: { mentions_4w }, match: { kind } });
  get = await setup(t, fake([], { detail: () => reply(404, { code: 'NOT_FOUND' }), search: () => reply(200, { entities: [hit('가나 광고', 2, 'name'), hit('비슷', 99, 'semantic'), hit('없음', 0, 'name'), hit('가나', 30, 'alias')] }) }));
  const res = await get('/api/search?q=가나마켓');
  assert.deepEqual((await res.json()).companies.map((c) => c.name), ['가나', '가나 광고', '비슷']);
  assert.match(res.headers.get('cache-control'), /s-maxage/);
});
test('법인 이름의 기록이 적으면 홈페이지가 같은 브랜드를 찾는다', async (t) => {
  const calls = []; const get = await setup(t, fake(calls, {
    detail: () => reply(200, { entity: { id: 'corp', name: '가나전자', site: { host: 'gana.example' }, score_summary: { mentions_4w: 1 } } }),
    search: () => reply(200, { entities: [{ id: 'brand', name: '가나', score_summary: { mentions_4w: 80 }, match: { kind: 'website' } }] }) }));
  assert.deepEqual((await (await get('/api/search?q=가나전자')).json()).companies.map((c) => c.name), ['가나', '가나전자']);
  assert.equal(calls[1].searchParams.get('domain'), 'gana.example');
});
test('홈페이지 주소로도 찾는다', async (t) => {
  const calls = []; const get = await setup(t, fake(calls, { search: () => reply(200, { entities: [{ id: 'a', name: '가', score_summary: { mentions_4w: 9 } }] }) }));
  assert.equal((await (await get(`/api/search?q=${encodeURIComponent('https://www.gana.example/jobs?id=1')}`)).json()).companies.length, 1);
  assert.equal(calls.length, 1); assert.equal(calls[0].searchParams.get('domain'), 'gana.example');
});
test('한도 초과와 없는 회사를 안내한다', async (t) => {
  let get = await setup(t, fake([], { detail: () => reply(404, { code: 'NOT_FOUND' }), search: () => reply(429, { code: 'QUOTA_EXCEEDED' }, { 'retry-after': '23' }) }));
  let res = await get('/api/search?q=ab'); assert.equal(res.status, 429); assert.equal(res.headers.get('retry-after'), '23'); assert.match((await res.json()).message, /한도/);
  get = await setup(t, fake([], { detail: () => reply(404, { code: 'NOT_FOUND' }) }));
  res = await get('/api/brief?id=none'); assert.equal(res.status, 404);
});
test('합쳐진 회사는 새 id로 다시 조회한다', async (t) => {
  const calls = []; const get = await setup(t, fake(calls, { detail: (u) => (u.pathname.endsWith('/old') ? reply(301, { redirected_to: { id: 'new', slug: 'new-slug' } }) : reply(200, sampleRaw.detail)) }));
  assert.equal((await get('/api/brief?id=old')).status, 200); assert.ok(calls.some((u) => u.pathname.endsWith('/new')));
  assert.ok(calls.filter((u) => /history|graph/.test(u.pathname)).every((u) => u.pathname.includes('/sample-pay/')));
});
test('한도를 넘으면 지난 응답을 보여준다', async (t) => {
  let ok = true, time = Date.UTC(2026, 11, 26); const get = await setup(t, fake([], { search: () => (ok ? reply(200, { entities: [] }) : reply(429, { code: 'RATE_LIMITED' })), detail: () => (ok ? reply(404, {}) : reply(429, { code: 'RATE_LIMITED' })) }), { now: () => time });
  await get('/api/search?q=ab'); ok = false; time += 7 * 86400_000; assert.equal((await get('/api/search?q=ab')).status, 200);
});
test('키가 없으면 예시 모드이고, 비밀 파일은 열리지 않는다', async (t) => {
  const get = await setup(t, null);
  assert.deepEqual(await (await get('/api/status')).json(), { live: false });
  assert.equal((await get('/api/search?q=ab')).status, 503);
  assert.equal((await get('/')).status, 200);
  for (const p of ['/..%2f.env', '/%2e%2e%2fpackage.json', '/lib', '/x%00.js', '/%E0%A4%A']) assert.equal((await get(p)).status, 404, p);
});

test('저장한 응답은 월요일 0시(KST)에 새로 읽는다', () => {
  const monday = Date.UTC(2026, 11, 27, 15); // 12월 28일 0시 KST
  assert.equal(editionStart(monday), monday);
  assert.equal(editionStart(monday - 1), monday - 7 * 86400_000);
});
test('분당 한도를 다 쓰면 초기화까지 기다린 뒤 호출한다', async () => {
  let time = 1_000_000_000_000; const waits = [], sent = [];
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'resume-'));
  const reset = String(time / 1000 + 10);
  const client = createClient({ key: 'k', cacheDir, now: () => time, sleep: async (ms) => { waits.push(ms); time += ms; },
    fetchFn: async (u) => { sent.push(u); return reply(200, { entities: [] }, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset }); } });
  await client.search('하나'); await client.search('둘');
  assert.equal(sent.length, 2); assert.equal(waits.length, 1); assert.ok(waits[0] >= 10_000);
});
test('하루 한도를 다 쓰면 더 호출하지 않는다', async () => {
  let n = 0; const cacheDir = await mkdtemp(path.join(tmpdir(), 'resume-'));
  const client = createClient({ key: 'k', cacheDir, fetchFn: async () => { n += 1; return reply(200, { entities: [] }, { 'x-quota-remaining': '0' }); } });
  await client.search('하나');
  await assert.rejects(client.search('둘'), { code: 'QUOTA_EXCEEDED' }); assert.equal(n, 1);
});

test('한도를 다 쓰면 저장해 둔 이력서를 보여주고, 없는 회사는 한도를 알린다', async (t) => {
  const get = await setup(t, async () => reply(429, { code: 'QUOTA_EXCEEDED' }, { 'Retry-After': '100' }));
  const res = await get('/api/brief?id=a312e8a9-4880-4b92-a68d-1a26cd068ac4');
  assert.equal(res.status, 200); assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal((await res.json()).name, '쿠팡');
  assert.equal((await get('/api/brief?id=other')).status, 429);
});
