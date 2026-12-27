// 화면마다 쓰는 공유 그림(og:image)을 만든다. 개발할 때만 실행하고, Playwright가 필요하다.
// BASE=http://localhost:3000 node scripts/og.mjs
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { COMPANIES } from '../public/lib/companies.js';
import { VERDICTS, esc } from '../public/lib/view.js';
import { claimsOf } from '../server/claims.js';
import { createJobs } from '../server/data.js';
import { fieldIndex, questionIndex } from '../server/pages.js';

const { chromium } = createRequire(`${execSync('npm root -g').toString().trim()}/`)('playwright');
const { briefs } = JSON.parse(await readFile(new URL('../data/records.json', import.meta.url), 'utf8'));
const list = Object.values(briefs), byId = new Map(list.map((b) => [b.id, b]));
const jobs = createJobs({ remote: false });
const says = new Map(await Promise.all(COMPANIES.filter((c) => briefs[c.id]).map(async (c) => [c.id, claimsOf({ ...briefs[c.id], name: c.name }, byId, await jobs.of(c)).find((x) => x.id !== 'words')?.say])));
const OUT = new URL('../public/og/', import.meta.url).pathname;
await mkdir(OUT, { recursive: true });

const form = (rows) => rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
const cards = [
  { file: 'home', kicker: '거꾸로 이력서', title: '이번엔 회사가 이력서를 냅니다', rows: [['심사하는 사람', '지원자인 나'], ['결과', '합격, 보류, 불합격 통지서']], stamp: '합격' },
  ...COMPANIES.map((c) => ({ file: `company-${c.id}`, kicker: '이력서', title: c.name, rows: [['자기소개', says.get(c.id) ?? '이력서를 냈습니다.'], ['심사하는 사람', '지원자인 나']] })),
  ...COMPANIES.flatMap((c) => Object.entries(VERDICTS).map(([k, v]) => ({ file: `notice-${k}-${c.id}`, kicker: '지원자가 회사에 보낸', title: v.title, rows: [['받는 회사', c.name], ['심사한 말', says.get(c.id) ?? '이력서']], stamp: v.label }))),
  ...[...fieldIndex(list).values()].map((f) => ({ file: `field-${f.key}`, kicker: '분야로 회사 고르기', title: f.name, rows: [['이력서를 낸 회사', f.companies.slice(0, 4).map((c) => briefs[c.id].name).join(', ')], ['받는 사람', '이 분야에 지원할 사람']] })),
  ...[...questionIndex(list).values()].map((q) => ({ file: `question-${q.slug}`, kicker: '질문으로 회사 고르기', title: q.text, rows: [['자주 나온 회사', q.companies.slice(0, 4).map((c) => c.name).join(', ')], ['쓸 곳', '지원 동기와 경쟁사 질문']] })),
];
const browser = await chromium.launch();
const HTML = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@500;700&family=Song+Myung&display=swap">
<style>*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:#f6c90e;color:#17160f;font:500 30px/1.4 "IBM Plex Sans KR",sans-serif;padding:52px 64px 0;word-break:keep-all;overflow:hidden}
main{position:relative;background:#fff;height:600px;padding:46px 56px}p{color:#c9231a;font-weight:700}h1{font:400 92px/1.15 "Song Myung",serif;margin:8px 0 34px;text-wrap:balance}
dl{border:3px solid #17160f}dl div{display:grid;grid-template-columns:230px 1fr}dl div+div{border-top:2px solid #17160f}dt{background:#fff4bf;padding:14px 20px}dd{padding:14px 20px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
i{position:absolute;right:52px;top:30px;width:210px;height:210px;display:grid;place-content:center;border:10px solid #c9231a;outline:4px solid #c9231a;outline-offset:-23px;border-radius:50%;color:#c9231a;font:400 70px/1 "Song Myung",serif;transform:rotate(-11deg)}i:empty{display:none}</style><main><p></p><h1></h1><dl></dl><i></i></main>`;
// 그림이 850장이 넘어 네 화면에 나눠 그린다.
let at = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(HTML, { waitUntil: 'networkidle' });
  while (at < cards.length) {
    const c = cards[at++];
    await page.evaluate(async ({ kicker, title, rows, stamp }) => {
      document.querySelector('p').textContent = kicker;
      const h = document.querySelector('h1'), i = document.querySelector('i'); h.textContent = title;
      i.textContent = stamp ?? ''; i.style.fontSize = stamp?.length > 2 ? '54px' : '';
      h.style.paddingRight = stamp ? '220px' : '';
      document.querySelector('dl').innerHTML = rows;
      let size = 104; do { size -= 4; h.style.fontSize = `${size}px`; } while (h.getBoundingClientRect().height > 236 && size > 44);
      await document.fonts.ready;
    }, { ...c, rows: form(c.rows) });
    await page.screenshot({ path: `${OUT}${c.file}.png` });
  }
}));
await browser.close();
console.log(`${cards.length}장`);
