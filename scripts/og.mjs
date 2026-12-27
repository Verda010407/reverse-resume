// 화면마다 쓰는 공유 그림(og:image)을 만든다. 개발할 때만 실행하고, Playwright가 필요하다.
// BASE=http://localhost:3000 node scripts/og.mjs
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { COMPANIES } from '../public/lib/companies.js';
import { esc } from '../public/lib/view.js';
import { fieldIndex, questionIndex } from '../server/pages.js';

const { chromium } = createRequire(`${execSync('npm root -g').toString().trim()}/`)('playwright');
const { briefs } = JSON.parse(await readFile(new URL('../data/records.json', import.meta.url), 'utf8'));
const list = Object.values(briefs);
const OUT = new URL('../public/og/', import.meta.url).pathname;
await mkdir(OUT, { recursive: true });

const form = (rows) => rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
const cards = [
  { file: 'home', kicker: '거꾸로 이력서', title: '이번엔 회사가 이력서를 냅니다', rows: [['받는 사람', '면접을 앞둔 지원자'], ['적힌 것', '열린 공고, 지원 절차, 면접 소재']] },
  ...COMPANIES.map((c) => ({ file: `company-${c.id}`, kicker: '이력서', title: c.name, rows: [['분야', briefs[c.id]?.categories.slice(0, 2).map((x) => x.name).join(', ') || '기록 있음'], ['받는 사람', `${c.name} 면접을 앞둔 지원자`]] })),
  ...[...fieldIndex(list).values()].map((f) => ({ file: `field-${f.key}`, kicker: '분야로 회사 고르기', title: f.name, rows: [['이력서를 낸 회사', f.companies.slice(0, 4).map((c) => briefs[c.id].name).join(', ')], ['받는 사람', '이 분야에 지원할 사람']] })),
  ...[...questionIndex(list).values()].map((q) => ({ file: `question-${q.slug}`, kicker: '질문으로 회사 고르기', title: q.text, rows: [['자주 나온 회사', q.companies.slice(0, 4).map((c) => c.name).join(', ')], ['쓸 곳', '지원 동기와 경쟁사 질문']] })),
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@500;700&family=Song+Myung&display=swap">
<style>*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:#f6c90e;color:#17160f;font:500 30px/1.4 "IBM Plex Sans KR",sans-serif;padding:52px 64px 0;word-break:keep-all}
main{background:#fff;height:600px;padding:46px 56px}p{color:#c9231a;font-weight:700}h1{font:400 92px/1.15 "Song Myung",serif;margin:8px 0 34px;text-wrap:balance}
dl{border:3px solid #17160f}dl div{display:grid;grid-template-columns:250px 1fr}dl div+div{border-top:2px solid #17160f}dt{background:#fff4bf;padding:14px 20px}dd{padding:14px 20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}</style><main><p></p><h1></h1><dl></dl></main>`, { waitUntil: 'networkidle' });
for (const c of cards) {
  await page.evaluate(({ kicker, title, rows }) => {
    document.querySelector('p').textContent = kicker;
    const h = document.querySelector('h1'); h.textContent = title;
    document.querySelector('dl').innerHTML = rows;
    let size = 104; do { size -= 4; h.style.fontSize = `${size}px`; } while (h.getBoundingClientRect().height > 236 && size > 44);
  }, { ...c, rows: form(c.rows) });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${OUT}${c.file}.png` });
}
await browser.close();
console.log(`${cards.length}장`);
