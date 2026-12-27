import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBrief, headline, josa, trend } from '../public/lib/brief.js';
import { claimsOf } from '../server/claims.js';
import { sampleRaw } from './fixtures/sample.js';

test('조사를 받침에 맞춘다', () => {
  assert.equal(josa('샘플페이', '은', '는'), '샘플페이는');
  assert.equal(josa('국민은행', '은', '는'), '국민은행은');
});
test('횟수로 비율을 계산하고 높은 순으로 놓는다', () => {
  const b = buildBrief(sampleRaw);
  assert.deepEqual([b.questions[0].mentions, b.questions[0].trials], [13, 16]);
  assert.match(headline(b), /대학생/);
  assert.equal(trend(b.career[0]).moved, 9);
  assert.equal(b.words.length, 3);
  assert.equal(b.pages[0].answers, 3);
  const claims = claimsOf(b, new Map(), null);
  assert.deepEqual(claims.map((c) => c.id), ['strong', 'rival', 'record', 'words']);
  for (const c of claims) { assert.ok(c.say && c.check && c.ask && c.motive, c.id); assert.ok(c.links.every((l) => /^https:/.test(l.url)), c.id); assert.doesNotMatch(JSON.stringify(c), /undefined|NaN/); }
  assert.match(claims[0].say, /16번 중 13번/);
});
test('데이터가 비어 있어도 지어내지 않는다', () => {
  const b = buildBrief({ detail: { entity: { id: 'x', slug: 'x', name: '빈회사' } } });
  assert.deepEqual(claimsOf(b, new Map(), null), []);
  assert.match(headline(b), /거의 나오지 않았어요/);
});
test('비교할 수 없는 산정 방식의 순위는 잇지 않는다', () => {
  const history = { categories: [{ category: { key: 'k', name_ko: '분야' }, points: [
    { week_start: '2026-01-11', methodology_version: '7.0', rank: 3, total: 9 },
    { week_start: '2026-01-04', methodology_version: '5.1', rank: 5, total: 9 },
    { week_start: '2025-12-28', methodology_version: '3.0', rank: 1, total: 9 }] }] };
  const b = buildBrief({ detail: sampleRaw.detail, history });
  assert.deepEqual(b.career[0].points.map((p) => p.rank), [5, 3]);
});
test('홈페이지는 저장된 호스트로 만든다', () => {
  const detail = structuredClone(sampleRaw.detail);
  detail.entity.site = { host: 'pay.example' };
  assert.equal(buildBrief({ detail }).website, 'https://pay.example');
});
test('위험한 주소는 링크로 쓰지 않는다', () => {
  const answers = structuredClone(sampleRaw.answers);
  answers.responses[0].citations = [{ url: 'javascript:alert(1)', domain: 'x' }];
  assert.ok(buildBrief({ ...sampleRaw, answers }).pages.every((p) => p.url.startsWith('https://')));
});
