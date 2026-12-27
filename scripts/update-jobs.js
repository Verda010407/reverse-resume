// 회사들이 Greenhouse 채용 시스템으로 공개한 공고를 받아 public/data/jobs에 저장한다.
// 어제 있던 공고가 오늘 없으면 "지난 공고"로 옮긴다. 하루 한 번 GitHub Actions가 실행한다.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { findRole, findSections } from '../public/lib/posting.js';
import { findSteps, toText } from './posting-html.js';

const OUT = fileURLToPath(new URL('../public/data/jobs/', import.meta.url));
const BOARDS = { coupang: ['coupang'], daangn: ['daangn', 'daangnpay'] };
const KOREA = /korea|seoul|서울|한국/i;
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

const readJson = async (path) => { try { return JSON.parse(await readFile(path, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const roleOf = (title, dept = '') => { const r = findRole(title); return r === 'general' ? findRole(dept) : r; };
const tidy = (title) => title.replace(/\s+/g, ' ').trim();

async function readBoard(board) {
  const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${board}: HTTP ${res.status}`);
  const { jobs } = await res.json();
  return jobs.filter((j) => KOREA.test(j.location?.name ?? '')).map((j) => {
    const text = toText(j.content ?? '');
    const { duties, needs, plus } = findSections(text);
    return { id: j.id, title: tidy(j.title), role: roleOf(j.title, j.departments?.map((d) => d.name).join(' ')), url: j.absolute_url, posted: j.first_published?.slice(0, 10) ?? null, steps: findSteps(text), duties: duties.slice(0, 4), needs: needs.slice(0, 4), plus: plus.slice(0, 3) };
  });
}

function fromSeed(seed) {
  return (seed?.jobs ?? []).map((line) => {
    const [id, posted, title] = line.split('|');
    return { id: Number(id), title: tidy(title), role: roleOf(title), posted, lastSeen: seed.lastSeen };
  });
}

const seeds = await readJson(new URL('./closed-seed.json', import.meta.url));
const index = { updated: today, companies: {} };
await mkdir(OUT, { recursive: true });
for (const [company, boards] of Object.entries(BOARDS)) {
  const before = await readJson(`${OUT}${company}.json`);
  const open = (await Promise.all(boards.map(readBoard))).flat();
  // 응답이 비면 전부 마감된 것으로 잘못 기록하지 않도록 멈춘다.
  if (!open.length) throw new Error(`${company}: 공고가 0개입니다. 데이터를 바꾸지 않았습니다.`);
  const live = new Set(open.map((j) => j.id)), titles = new Set(open.map((j) => j.title));
  const gone = (before?.open ?? []).filter((j) => !live.has(j.id)).map(({ id, title, role, posted }) => ({ id, title, role, posted, lastSeen: before.updated }));
  const past = new Map([...(before?.closed ?? fromSeed(seeds[company])), ...gone].map((j) => [j.id, j]));
  // 다시 올라온 공고는 지난 공고에서 뺀다.
  const closed = [...past.values()].filter((j) => !live.has(j.id) && !titles.has(j.title)).sort((a, b) => (b.lastSeen + b.posted).localeCompare(a.lastSeen + a.posted));
  open.sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? ''));
  await writeFile(`${OUT}${company}.json`, `{"updated":"${today}","open":[\n${open.map((j) => JSON.stringify(j)).join(',\n')}\n],"closed":[\n${closed.map((j) => JSON.stringify(j)).join(',\n')}\n]}\n`);
  index.companies[company] = { open: open.length, closed: closed.length };
}
await writeFile(`${OUT}index.json`, `${JSON.stringify(index, null, 2)}\n`);
console.log(index);
