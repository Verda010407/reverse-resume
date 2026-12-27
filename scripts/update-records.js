// 회사별 GenRank 기록을 새 측정 주에 맞춰 다시 모은다. 매주 월요일 GitHub Actions가 실행한다.
// 키는 배포한 서버에만 있으므로 배포 주소의 /api/brief를 거쳐 읽는다. 분당 한도에 맞춰 천천히 부른다.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { COMPANIES } from '../public/lib/companies.js';

const SITE = process.env.SITE ?? 'https://reverse-resume-ut8i.vercel.app';
const GAP = Number(process.env.GAP_MS ?? 8800); // 회사 하나에 API를 4번 부른다. 1분에 7곳이면 30번을 넘지 않는다.
const FILE = new URL('../data/records.json', import.meta.url);

const saved = await readFile(FILE, 'utf8').then(JSON.parse, () => ({ savedAt: null, briefs: {} }));
const briefs = { ...saved.briefs };
let read = 0;
for (const company of COMPANIES) {
  const start = Date.now();
  try {
    const res = await fetch(`${SITE}/api/brief?id=${company.id}&refresh=${new Date().toISOString().slice(0, 10)}`, { signal: AbortSignal.timeout(70_000) });
    const body = await res.json();
    if (!res.ok) throw new Error(body.message);
    if (body.missing.length) throw new Error(`빠진 자료: ${body.missing}`);
    // 화면에 쓰는 만큼만 저장한다.
    briefs[company.id] = { ...body, questions: body.questions.filter((q) => q.mentions > 0), models: undefined, domains: undefined, description: undefined };
    read += 1;
  } catch (e) { console.warn(`${company.name}: ${e.message}`); }
  await new Promise((r) => setTimeout(r, Math.max(0, GAP - (Date.now() - start))));
}
// 절반도 읽지 못했으면 새 주의 기록으로 치지 않는다.
if (read < COMPANIES.length / 2) throw new Error(`${read}곳만 읽었습니다. 저장하지 않았습니다.`);
await mkdir(new URL('.', FILE), { recursive: true });
await writeFile(FILE, `{"savedAt":"${new Date().toISOString()}","briefs":{\n${Object.entries(briefs).map(([id, b]) => `${JSON.stringify(id)}:${JSON.stringify(b)}`).join(',\n')}\n}}\n`);
console.log(`${read}곳 저장`);
