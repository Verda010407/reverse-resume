// 모든 화면을 서버에서 HTML로 완성해 보낸다. 자바스크립트가 돌기 전에도 이력서와 근거 링크가 다 보인다.
import { existsSync } from 'node:fs';
import { GENRANK, categoryUrl, headline, josa, talkingPoints, trend } from '../public/lib/brief.js';
import { COMPANIES, grouped } from '../public/lib/companies.js';
import { LOGOS } from '../public/lib/logos.js';
import { ROLES } from '../public/lib/posting.js';
import { TIPS, box, companyPath, day, esc, jobPath, lines, md, memo, needsBox, out, roleName } from '../public/lib/view.js';
import { findsOf, topFinds, weeklyMoves } from './finds.js';

const SITE = '거꾸로 이력서';
const known = new Map(COMPANIES.map((c) => [c.id, c]));
const ourName = (id, name) => known.get(id)?.name ?? name;
const kstDay = (t = Date.now()) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
const daysAgo = (n) => kstDay(Date.now() - n * 86400_000);
const week = (w) => (w ? `<time datetime="${w}">${md(w)} 주 측정</time>` : '');
const empty = (text) => `<p class="in note">${lines(text)}</p>`;
const ogOf = (kind, id) => {
  const file = `/og/${kind}-${id}.png`;
  return existsSync(new URL(`../public${file}`, import.meta.url)) ? file : '/og/home.png';
};
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

// 사진 칸에는 회사 이름을 세로로 쓴다. 길면 첫 낱말만 쓴다.
const photo = (name) => {
  const word = name.length > 8 ? name.split(' ')[0].slice(0, 8) : name;
  return `<div class="photo" aria-hidden="true" style="--n:${word.length}"><span>${esc(word)}</span></div>`;
};

export function page({ baseUrl, path, title, description, image = '/og/home.png', body, cls = '', index = true, ld = null }) {
  const url = baseUrl + path;
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${index ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">
${index ? `<link rel="canonical" href="${esc(url)}">` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE}">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(baseUrl + image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f6c90e" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1b1a12" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${SITE} 새 소식" href="/feed.xml">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;700&family=Song+Myung&display=swap">
<link rel="stylesheet" href="/style.css">
<script>document.documentElement.classList.add('js')</script>
${ld ? jsonLd(ld) : ''}
</head>
<body class="${cls}">
${body}
<footer>
  <p>출처: <a href="${GENRANK}">GenRank.com</a></p>
  <p>${lines('GenRank는 매주 일요일에 AI 여섯 종류에게 같은 질문을 하고, 답변에 나온 이름을 셉니다. 이름이 나온 횟수는 회사의 실적이나 근무 환경을 뜻하지 않아요.')}</p>
  <p>${lines('채용공고는 각 회사가 공식 채용 시스템(Greenhouse)에 공개한 내용이에요. 지원하기 전에 공식 공고를 꼭 확인하세요. 로고는 각 회사의 상표이고, 제휴 관계를 뜻하지 않아요.')}</p>
  <p><a href="/">첫 화면</a> <a href="/feed.xml">새 공고 RSS</a> <a href="https://github.com/Verda010407/reverse-resume">만든 방법</a></p>
</footer>
<script type="module" src="/app.js"></script>
</body>
</html>`;
}

/* ---------- 조각 ---------- */

const findLinks = (f) => f.links.map((l) => out(l.url, l.text)).join(' ');
const findHtml = (f, home) => `<article class="find"><h3>${home ? `<a href="${companyPath(ourName(f.id, f.company))}#finds">${esc(f.title)}</a>` : esc(f.title)}</h3>
  <p>${lines(f.fact)}</p>${f.jobs.length ? `<p class="note">나온 공고: ${f.jobs.map((j) => `<a href="${jobPath(ourName(f.id, f.company), j.id)}">${esc(j.title)}</a>`).join(', ')}</p>` : ''}
  ${home ? '' : `<p class="use"><b>면접에서</b> ${lines(f.use)}</p>`}
  <p class="src">근거: GenRank ${findLinks(f)} ${week(f.week)}</p></article>`;

/** 순위 기록을 이은 선. 숫자가 선과 겹치지 않게 선이 지나가지 않는 쪽에 쓴다. */
function chart(c) {
  const p = c.points;
  if (p.length < 2) return '';
  const W = 640, H = 130, top = 36, bottom = 86, ranks = p.map((x) => x.rank), lo = Math.min(...ranks), hi = Math.max(...ranks);
  const t0 = Date.parse(p[0].week), span = Date.parse(p.at(-1).week) - t0 || 1;
  const xy = p.map((x) => [14 + ((Date.parse(x.week) - t0) / span) * (W - 28), hi === lo ? (top + bottom) / 2 : top + ((x.rank - lo) / (hi - lo)) * (bottom - top)].map((n) => Math.round(n)));
  const y = (at, next) => xy[at][1] + (xy[next][1] < xy[at][1] ? 32 : -17), n = xy.length - 1;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.name)} 순위 ${md(p[0].week)} ${ranks[0]}위에서 ${md(p[n].week)} ${ranks[n]}위"><polyline points="${xy.map((q) => q.join()).join(' ')}"/><circle cx="${xy[0][0]}" cy="${xy[0][1]}" r="6"/><circle class="now" cx="${xy[n][0]}" cy="${xy[n][1]}" r="8"/><text x="4" y="${y(0, 1)}">${ranks[0]}위</text><text x="${W - 4}" y="${y(n, n - 1)}" text-anchor="end">${ranks[n]}위</text><text class="d" x="4" y="${H - 3}">${md(p[0].week)}</text><text class="d" x="${W - 4}" y="${H - 3}" text-anchor="end">${md(p[n].week)}</text></svg>`;
}

function careerRow(c) {
  const t = trend(c), now = c.points.at(-1);
  const text = !t ? '아직 견줄 지난 기록이 없어요.' : t.moved > 0 ? `${md(t.from.week)} 주보다 ${t.moved}계단 올랐어요.` : t.moved < 0 ? `${md(t.from.week)} 주보다 ${-t.moved}계단 내려갔어요.` : `${md(t.from.week)} 주와 순위가 같아요.`;
  return `<div class="in career"><h3>${out(c.url, c.name)} <b>${now.rank}위</b> <small>${now.total}곳 가운데</small></h3><p class="note">${text} ${week(now.week)} <a href="/field/${encodeURIComponent(c.key)}">이 분야의 다른 회사</a></p>${chart(c)}</div>`;
}

const questionRow = (q, pages) => `<li><span>${out(q.url, q.text)}${pages?.has(q.slug) ? ` <a class="more" href="/question/${encodeURIComponent(q.slug)}">같이 불린 회사</a>` : ''}</span><b>${q.trials}번 중 ${q.mentions}번</b><i style="--w:${Math.min(100, Math.round(q.rate * 100))}%"></i></li>`;

function resumeHtml(b, pages) {
  const lost = (part, text) => (b.missing?.includes(part) ? '이 칸은 지금 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.' : text);
  const w = week(b.week);
  return `
${box('경력', `분야별 AI 추천 순위, ${w}`, b.career.map(careerRow).join('') || empty(lost('history', '아직 순위에 오른 기록이 없어요.')))}
${box('특기', `최근 4주 동안 이름이 나온 질문, ${w}`, b.questions.length ? `<ul class="skills">${b.questions.slice(0, 6).map((q) => questionRow(q, pages)).join('')}</ul>` : empty('이름이 나온 질문이 아직 없어요.'))}
${box('추천사', `AI가 실제로 쓴 문장, ${w}`, b.words.length ? `${b.words.map((x) => `<blockquote>${lines(x.text)}<cite>${esc(x.model)}</cite></blockquote>`).join('')}<p class="in src">질문: ${out(b.wordsFrom?.url, b.wordsFrom?.text)} <span class="s">틀린 내용일 수 있으니 면접에서 말하기 전에 확인하세요.</span></p>` : empty(lost('answers', '회사를 설명한 문장을 찾지 못했어요.')))}
<div class="cols">
${box('함께 불린 회사', w, b.rivals.length ? `<ul class="plain">${b.rivals.slice(0, 6).map((r) => { const name = ourName(r.id, r.name), mine = known.has(r.id); return `<li><span>${mine ? `<a href="${companyPath(name)}">${esc(name)} 이력서</a>` : esc(name)}<small>같은 답변 ${r.answers}개</small></span>${out(r.url, 'GenRank 기록', 'more')}</li>`; }).join('')}</ul>` : empty(lost('graph', '함께 나온 회사가 아직 없어요.')))}
${box('면접 전에 읽을 글', `AI가 인용한 글, ${w}`, b.pages.length ? `<ul class="plain">${b.pages.map((p) => `<li><span>${out(p.url, p.title)}<small>${esc(p.domain)}</small></span></li>`).join('')}</ul><p class="in src">인용된 질문: ${out(b.wordsFrom?.url, b.wordsFrom?.text)}</p>` : empty('인용된 글이 아직 없어요.'))}
</div>`;
}

function stepsBox(company, job) {
  const steps = job.steps.map((s) => { const tip = TIPS.find(([re]) => re.test(s))?.[1]; return `<li><b>${esc(s)}</b>${tip ? `<p class="note">${lines(tip)}</p>` : ''}</li>`; }).join('');
  return box('지원하는 절차', '공고에 적힌 순서', `${steps ? `<ol class="steps">${steps}</ol>` : empty('이 공고에는 절차가 따로 적혀 있지 않아요. 공식 공고에서 확인해 주세요.')}`);
}

/** 답변을 쓰고, 묶고, 날을 잡고, 지원하는 일까지 한곳에서 한다. */
function todoBox(company, job, careers) {
  const official = job?.url ?? careers;
  return `<section class="box todo" id="todo" data-company="${esc(company.name)}" data-id="${esc(company.id)}" data-job="${job?.id ?? ''}" data-title="${esc(job?.title ?? '')}" data-url="${esc(official)}">
<h2>지원 준비 <small>적은 글은 이 브라우저에만 저장돼요</small></h2>
<ol>
<li><div><b>답변 쓰기</b> <span id="count" class="note">아래 질문에 짧게라도 적어 보세요.</span></div><button type="button" data-do="next" class="main">이어서 쓰기</button></li>
<li><div><b>지원서에 붙일 글로 묶기</b> <span class="note">질문과 답변을 한 번에 모아요.</span></div><span class="acts"><button type="button" data-do="copy">복사</button><button type="button" data-do="save">파일로 저장</button></span></li>
<li><div><b><label for="when">지원할 날 정하기</label></b> <span class="note">달력 앱이 하루 전에 알려 줘요.</span></div><span class="acts"><input type="date" id="when"><button type="button" data-do="ics">달력에 넣기</button></span></li>
<li><div><b>${job ? '공식 공고에서 지원하기' : '공식 채용 페이지에서 공고 찾기'}</b> <span class="note">지원한 뒤 표시해 두면 첫 화면에 남아요.</span></div><span class="acts"><a class="btn main" href="${esc(official)}" target="_blank" rel="noopener" data-do="apply">${job ? '지원하러 가기' : '채용 페이지 찾기'}</a><button type="button" data-do="done" aria-pressed="false">지원했어요</button></span></li>
</ol></section>`;
}

function pointsBox(b, role) {
  const points = talkingPoints(b, role);
  if (!points.length) return '';
  return box('면접 소재', `${roleName(role)}${role === 'general' ? ' 지원자도 쓸 수 있는 공통 질문' : ' 직무 기준'}, ${week(b.week)}`, points.map((p) => `<div class="point"><h3>${esc(p.title)}</h3>${p.fact ? `<p>${lines(p.fact)} ${out(p.url ?? b.url, 'GenRank에서 보기', 'more')}</p>` : ''}<p class="note">${lines(p.say)}</p>${memo(p.id, '내 답변', '한두 문장이면 충분해요')}</div>`).join(''), ' id="points"');
}

function jobsBox(company, jobs, current) {
  if (!jobs) return box('채용공고', '', `<p class="in">${lines(`${josa(company.name, '은', '는')} 공고를 공개 자료로 내놓지 않아 자동으로 가져오지 못해요. 공식 채용 페이지에서 본 공고를 붙여넣으면 직무에 맞춰 드려요.`)}</p><p class="in acts"><a class="btn" href="${careersUrl(company)}" target="_blank" rel="noopener">공식 채용 페이지 찾기</a><a class="btn" href="/?paste=${encodeURIComponent(company.name)}#other">공고 붙여넣기</a></p>`, ' id="jobs"');
  const by = Map.groupBy(jobs.open, (j) => j.role);
  const groups = Object.keys(ROLES).filter((r) => by.has(r)).map((r) => `<details${by.size === 1 ? ' open' : ''}><summary>${ROLES[r].label} <b>${by.get(r).length}</b></summary><ul class="plain">${by.get(r).map((j) => `<li${j.id === current ? ' aria-current="true"' : ''}><span><a href="${jobPath(company.name, j.id)}">${esc(j.title)}</a><small>${day(j.posted)} 등록</small></span></li>`).join('')}</ul></details>`).join('');
  return box(current ? '다른 직무의 공고' : '지금 열린 공고', `${day(jobs.updated)} 확인, ${jobs.open.length}개`, `<div class="roles">${groups}</div>${jobs.closed.length ? `<p class="in note">${lines(`마감된 공고 ${jobs.closed.length}개도 확인해 뒀어요. 첫 화면에서 회사를 누르면 볼 수 있어요.`)}</p>` : ''}`, ' id="jobs"');
}

export const careersUrl = (company) => `https://www.google.com/search?q=${encodeURIComponent(`${company.name} 공식 채용`)}`;

/* ---------- 회사 이력서 ---------- */

export function companyPage({ baseUrl, company, brief: b, problem, jobs, job, role, pages, briefs, index = true }) {
  const byId = new Map(briefs.map((x) => [x.id, x]));
  const finds = b ? findsOf(b, byId, jobs) : [];
  const useRole = ROLES[role] ? role : job?.role ?? 'general';
  const closed = job && !job.open;
  const path = job ? jobPath(company.name, job.id) : companyPath(company.name);
  const best = b?.career.toSorted((x, y) => x.points.at(-1).rank - y.points.at(-1).rank)[0];
  const title = job ? `${job.title} | ${company.name} 지원 준비` : `${company.name} 이력서: 면접 전에 읽는 회사 기록 | ${SITE}`;
  const description = job
    ? `${company.name} ${job.title} 공고의 ${job.steps?.length ? '지원 절차와 ' : ''}자격요건, ${md(b?.week)} 주 GenRank 기록으로 만든 면접 소재에 답을 적고 바로 지원하세요.`
    : `${best ? `${best.name} 분야 AI 추천 ${best.points.at(-1).rank}위. ` : ''}${finds[0]?.title ?? (b ? headline(b) : `${company.name} 면접을 준비하세요.`)}${jobs ? ` 열린 공고 ${jobs.open.length}개.` : ''}`;
  const body = `
<header class="bar"><a href="/" class="home">${SITE}</a><a href="/#list">다른 회사</a><button type="button" data-do="keep" aria-pressed="false">담아 두기</button></header>
<main class="paper" id="paper">
<h1 class="top">이력서 <span class="sr">${esc(company.name)}${job ? ` ${esc(job.title)}` : ''}</span></h1>
<div class="who">${photo(company.name)}<dl>
<div><dt>회사</dt><dd class="big">${b ? out(b.url, company.name) : esc(company.name)}</dd></div>
${b?.categories.length ? `<div><dt>분야</dt><dd>${b.categories.map((c) => out(c.url, c.name)).join(', ')}</dd></div>` : ''}
${job ? `<div><dt>모집 직무</dt><dd><span class="state${closed ? ' past' : ''}">${closed ? '마감' : '모집 중'}</span> ${esc(job.title)}</dd></div>` : ''}
<div id="pasted-row" hidden><dt>모집 직무</dt><dd></dd></div>
${b?.week ? `<div><dt>측정 주</dt><dd>${day(b.week)}까지 4주</dd></div>` : ''}
${b?.website ? `<div><dt>홈페이지</dt><dd>${out(b.website, new URL(b.website).host)}</dd></div>` : ''}
</dl></div>
${b ? `<p class="intro">${lines(headline(b))}</p>` : box('GenRank 기록', '', empty(problem || '지금은 기록을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.'))}
${closed ? box('지난 공고', '', `<p class="in">${lines(`${day(job.lastSeen)}까지 모집을 확인했고, 지금은 내려간 공고예요. 아래에서 지금 열린 공고를 골라 보세요.`)}</p>`) : ''}
${finds.length ? box('이력서에 안 적힌 사실', '공고와 여러 회사의 기록을 겹쳐 찾았어요', finds.map((f) => findHtml(f)).join(''), ' id="finds"') : ''}
${todoBox(company, closed ? null : job, careersUrl(company))}
${job && !closed ? stepsBox(company, job) + needsBox(job) : ''}<div id="pasted"></div>
${b ? pointsBox(b, useRole) : ''}
${jobsBox(company, jobs, job?.id)}
${b ? resumeHtml(b, pages) : ''}
</main>
<div id="next" class="next" hidden><span></span><button type="button" data-do="next" class="main">이어서 쓰기</button></div>
<p id="toast" role="status" aria-live="polite"></p>`;
  return page({ baseUrl, path, title, description, image: ogOf('company', company.id), body, cls: 'resume', index: index && Boolean(b),
    ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, inLanguage: 'ko', url: baseUrl + path, about: { '@type': 'Organization', name: company.name, ...(b?.website ? { url: b.website } : {}) }, ...(b ? { isBasedOn: b.url } : {}) } });
}

/* ---------- 첫 화면 ---------- */

const logo = (l, again) => {
  const c = COMPANIES.find((x) => x.name === l.name);
  const inner = `${l.path ? `<svg viewBox="${l.name === '삼성전자' ? '0 8 24 8' : '0 0 24 24'}" style="color:${l.color}" aria-hidden="true"><path d="${l.path}"/></svg>` : ''}${l.name === '삼성전자' ? '<span class="sr">삼성전자</span>' : l.name}`;
  return c ? `<a href="${companyPath(c.name)}"${again ? ' tabindex="-1" aria-hidden="true"' : ''}>${inner}</a>` : `<span>${inner}</span>`;
};

export function homePage({ baseUrl, briefs, allJobs, pages }) {
  const jobsById = new Map(allJobs.map((j) => [j.company.id, j]));
  const byId = new Map(briefs.map((b) => [b.id, b]));
  const finds = topFinds(briefs, jobsById);
  const moves = weeklyMoves(briefs);
  const since = daysAgo(7);
  const fresh = allJobs.flatMap((j) => j.open.filter((x) => x.posted >= since).map((x) => ({ ...x, company: j.company.name }))).sort((a, b) => b.posted.localeCompare(a.posted));
  const open = allJobs.reduce((n, j) => n + j.open.length, 0);
  const latest = briefs.map((b) => b.week).filter(Boolean).sort().at(-1);
  // 오늘의 이력서: 공고가 있는 회사를 날마다 돌아가며 보여준다.
  const withJobs = allJobs.filter((j) => byId.has(j.company.id));
  const today = withJobs[Math.floor((Date.now() + 9 * 3600_000) / 86400_000) % Math.max(1, withJobs.length)];
  const tb = today && byId.get(today.company.id);
  const sample = tb ? `<section class="paper mini" id="today"><p class="kicker">오늘의 이력서</p>
<div class="who">${photo(today.company.name)}<dl>
<div><dt>회사</dt><dd class="big"><a href="${companyPath(today.company.name)}">${esc(today.company.name)}</a></dd></div>
<div><dt>경력</dt><dd>${tb.career.slice(0, 2).map((c) => `${out(c.url, c.name)} ${c.points.at(-1).rank}위`).join(', ')}</dd></div>
<div><dt>특기</dt><dd>${tb.questions.slice(0, 2).map((q) => `${out(q.url, q.text)} ${q.trials}번 중 ${q.mentions}번`).join('<br>')}</dd></div>
<div><dt>측정 주</dt><dd>${day(tb.week)}까지 4주</dd></div></dl></div>
${tb.words[0] ? `<blockquote>${lines(tb.words[0].text)}<cite>${esc(tb.words[0].model)}, 질문: ${out(tb.wordsFrom?.url, tb.wordsFrom?.text)}</cite></blockquote>` : ''}
<p class="acts"><a class="btn main" href="${companyPath(today.company.name)}">${esc(today.company.name)} 이력서로 면접 준비하기</a><a class="btn" href="${companyPath(today.company.name)}#jobs">열린 공고 ${today.open.length}개 보기</a></p></section>` : '';

  const body = `
<div id="cover">
  <div class="say"><h1>이번엔 회사가<br>이력서를 냅니다</h1><p>${lines('면접 전날, 지원할 회사가 낸 이력서를 읽고 내 답변까지 써 두세요.')}</p></div>
  <form id="quick" action="/find" role="search"><label for="q" class="sr">지원할 회사</label><input id="q" name="q" list="names" autocomplete="off" required minlength="2" maxlength="100" placeholder="지원할 회사 이름"><button class="main">이력서 받기</button></form>
  <div id="belt"><div>${LOGOS.map((l) => logo(l)).join('')}${LOGOS.map((l) => logo(l, true)).join('')}</div></div>
  <div class="go"><button type="button" id="start">시작하기</button><p class="fresh">최근 7일 새 공고 <b>${fresh.length}개</b>${latest ? `, GenRank ${week(latest)}` : ''}</p>${finds[0] ? `<p class="hot">이번 주에 찾은 사실<a href="${companyPath(ourName(finds[0].id, finds[0].company))}#finds">${esc(finds[0].title)}</a></p>` : ''}</div>
  <datalist id="names">${COMPANIES.map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist>
</div>
<div id="app">
<main class="home">
<section id="mine" hidden><h2>내 지원</h2><ul></ul></section>
<section id="list"><h2>어느 회사에 지원하세요?</h2><p>${lines(`GenRank에 기록이 있는 회사 ${COMPANIES.length}곳이에요. 열린 공고는 ${open}개예요.`)}</p>
<nav id="index" aria-label="첫소리로 고르기"></nav>
<div id="companies" class="paper">${grouped().map(([k, cs]) => `<div class="group" data-k="${k}"><h3${k.length > 1 ? ' class="wide"' : ''}>${k}</h3><div>${cs.map((c) => `<a class="company" href="${companyPath(c.name)}" data-company="${c.id}"${c.jobs ? ' data-jobs' : ''}>${esc(c.name)}${jobsById.has(c.id) ? `<small>공고 ${jobsById.get(c.id).open.length}</small>` : ''}</a>`).join('')}</div></div>`).join('')}</div>
<details id="other"><summary>목록에 없는 회사 찾기, 공고 붙여넣기</summary>
<form id="ask" action="/find"><label for="company">회사 이름이나 홈페이지 주소</label><input id="company" name="q" autocomplete="off" required minlength="2" maxlength="100" placeholder="예: 배달의민족, samsung.com">
<label for="posting">채용공고 (없어도 돼요)</label><textarea id="posting" rows="6" placeholder="공고 내용을 그대로 붙여넣으세요"></textarea>
<p class="note">${lines('공고 글은 이 브라우저에서만 읽고, 회사 이름만 조회에 써요.')}</p><button class="main">이력서 받기</button></form></details></section>
${finds.length ? `<section class="paper" id="found"><h2>이번 주에 찾은 사실</h2><p class="note">${lines('채용공고와 여러 회사의 AI 답변 기록을 겹쳐야 보이는 것들이에요. 면접에서 되물을 질문으로 써 보세요.')}</p>${finds.map((f) => findHtml(f, true)).join('')}</section>` : ''}
${sample}
<div class="cols">
<section class="paper" id="fresh"><h2>새로 열린 공고 <small>최근 7일 ${fresh.length}개</small></h2>${fresh.length ? `<ul class="plain">${fresh.slice(0, 8).map((j) => `<li><span><a href="${jobPath(j.company, j.id)}">${esc(j.title)}</a><small>${esc(j.company)}, ${md(j.posted)} 등록</small></span></li>`).join('')}</ul>` : empty('최근 7일 동안 새로 열린 공고가 없어요.')}<p class="src"><a href="/feed.xml">새 공고를 RSS로 받기</a></p></section>
<section class="paper" id="moves"><h2>이번 주 순위가 바뀐 회사 <small>${latest ? week(latest) : ''}</small></h2>${moves.length ? `<ul class="plain">${moves.map((m) => `<li><span><a href="${companyPath(m.company)}">${esc(m.company)}</a><small>${out(m.url, m.category)} ${m.from}위에서 ${m.to}위로</small></span></li>`).join('')}</ul>` : empty('지난주와 크게 달라진 회사가 없어요.')}<p class="src">${lines('순위는 매주 월요일에 새로 바뀌어요.')}</p></section>
</div>
${pages.size ? `<section class="paper" id="asked"><h2>회사를 못 정했다면 질문으로 고르기</h2><ul class="plain">${[...pages.values()].sort((a, b) => b.companies.length - a.companies.length).slice(0, 8).map((q) => `<li><span><a href="/question/${encodeURIComponent(q.slug)}">${esc(q.text)}</a><small>${q.companies.slice(0, 3).map((c) => esc(c.name)).join(', ')} 등 ${q.companies.length}곳이 나왔어요.</small></span></li>`).join('')}</ul></section>` : ''}
</main>
</div>
<dialog id="sheet" aria-labelledby="sheet-name"></dialog>
<p id="toast" role="status" aria-live="polite"></p>`;
  return page({ baseUrl, path: '/', title: `${SITE}: 면접 전에 읽는 회사 기록과 채용공고`, description: `지원할 회사를 고르면 회사가 이력서를 냅니다. 열린 공고 ${open}개의 지원 절차와 GenRank 기록으로 만든 면접 소재에 답을 적고 바로 지원하세요.`, body, cls: 'front',
    ld: { '@context': 'https://schema.org', '@type': 'WebApplication', name: SITE, url: `${baseUrl}/`, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', inLanguage: 'ko', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' } } });
}

/* ---------- 분야와 질문 ---------- */

/** 우리 목록의 회사가 두 곳 이상 나온 질문만 화면으로 만든다. */
export function questionIndex(briefs) {
  const all = new Map();
  for (const b of briefs) for (const q of b.questions) {
    if (q.mentions < 2) continue;
    const row = all.get(q.slug) ?? { slug: q.slug, text: q.text, url: q.url, week: b.week, companies: [] };
    row.companies.push({ id: b.id, name: ourName(b.id, b.name), url: b.url, mentions: q.mentions, trials: q.trials });
    all.set(q.slug, row);
  }
  for (const [slug, q] of all) if (q.companies.length < 2) all.delete(slug); else q.companies.sort((a, b) => b.mentions / b.trials - a.mentions / a.trials);
  return all;
}
export function fieldIndex(briefs) {
  const all = new Map();
  for (const b of briefs) for (const c of b.career) {
    const row = all.get(c.key) ?? { key: c.key, name: c.name, url: c.url, week: b.week, companies: [] };
    row.companies.push({ id: b.id, name: ourName(b.id, b.name), url: b.url, points: c.points, top: b.questions[0] });
    all.set(c.key, row);
  }
  for (const f of all.values()) f.companies.sort((a, b) => a.points.at(-1).rank - b.points.at(-1).rank);
  return all;
}
const chrome = (body) => `<header class="bar"><a href="/" class="home">${SITE}</a><a href="/#list">회사 고르기</a></header><main class="paper">${body}</main>`;

export function questionPage({ baseUrl, q, briefs, jobsById }) {
  const byId = new Map(briefs.map((b) => [b.id, b]));
  const [first, second] = q.companies;
  const title = `“${q.text}”에 나온 회사 ${q.companies.length}곳 | ${SITE}`;
  const description = `AI에게 “${q.text}”라고 물으면 ${first.name}${second ? `, ${second.name}` : ''} 등이 나와요. ${md(q.week)} 주 기록으로 지원할 회사와 면접 질문을 고르세요.`;
  const body = chrome(`<p class="kicker">질문으로 회사 고르기</p><h1>${esc(q.text)}</h1>
<p class="intro">${lines(`사람들이 AI에게 이렇게 물을 때 ${josa(first.name, '이', '가')} 가장 자주 나와요. 지원 동기를 이 장면에서 시작해 보세요.`)}</p>
<p class="src">${out(q.url, '이 질문의 AI 답변 전문을 GenRank에서 보기')} ${week(q.week)}</p>
${box('이 질문에 나온 회사', '최근 4주', `<ul class="plain">${q.companies.map((c) => { const b = byId.get(c.id), jobs = jobsById.get(c.id); return `<li><span><a href="${companyPath(c.name)}">${esc(c.name)} 이력서</a><small>${c.trials}번 중 ${c.mentions}번 나왔어요.${jobs ? `<br>열린 공고 ${jobs.open.length}개` : ''}</small></span>${out(b.url, 'GenRank 기록', 'more')}</li>`; }).join('')}</ul>`)}
${box('면접에서 이렇게 쓰기', '', `<p class="in">${lines(`“${q.text}”라고 묻는 사람은 무엇이 불편했을까요? 그 답을 ${first.name}의 서비스에서 찾아 지원 동기로 말해 보세요.${second ? ` ${josa(second.name, '과', '와')} 다른 점을 하나 더하면 경쟁사 질문에도 답할 수 있어요.` : ''}`)}</p>`)}`);
  return page({ baseUrl, path: `/question/${encodeURIComponent(q.slug)}`, title, description, image: ogOf('question', q.slug), body });
}

export function fieldPage({ baseUrl, f, jobsById }) {
  const title = `${f.name} 분야에 지원한다면: ${f.companies.slice(0, 3).map((c) => c.name).join(', ')} | ${SITE}`;
  const description = `${f.name} 분야에서 AI가 추천한 회사 ${f.companies.length}곳의 이력서와 열린 공고를 모았어요. ${md(f.week)} 주 GenRank 기록이에요.`;
  const body = chrome(`<p class="kicker">분야로 회사 고르기</p><h1>${esc(f.name)}</h1>
<p class="intro">${lines(`이 분야에서 이력서를 낸 회사는 ${f.companies.length}곳이에요. 한 곳만 준비하지 말고, 옆 회사와 무엇이 다른지도 읽어 보세요.`)}</p>
<p class="src">${out(f.url, `${f.name} 전체 순위를 GenRank에서 보기`)} ${week(f.week)}</p>
${box('이력서를 낸 회사', week(f.week), `<ul class="plain">${f.companies.map((c) => { const jobs = jobsById.get(c.id), now = c.points.at(-1); return `<li><span><a href="${companyPath(c.name)}">${esc(c.name)} 이력서</a><small>AI 추천 ${now.rank}위.${c.top?.mentions ? ` 자주 불리는 질문: ${out(c.top.url, c.top.text)}` : ''}${jobs ? `<br>열린 공고 ${jobs.open.length}개` : ''}</small></span>${out(c.url, 'GenRank 기록', 'more')}</li>`; }).join('')}</ul>`)}`);
  return page({ baseUrl, path: `/field/${encodeURIComponent(f.key)}`, title, description, image: ogOf('field', f.key), body });
}

/* ---------- 찾기, 오류, 소식 ---------- */

export function findPage({ baseUrl, q, companies }) {
  const body = chrome(`<h1>${companies.length ? '어느 곳인가요?' : `“${esc(q)}” 기록이 없어요`}</h1>
<p>${lines(companies.length ? '이름이 비슷한 곳을 모두 찾았어요. 지원할 회사를 골라 주세요.' : '앱이나 브랜드 이름, 또는 홈페이지 주소(예: samsung.com)로 다시 찾아보세요. 기업끼리만 거래하는 회사나 작은 회사는 기록이 없을 수 있어요.')}</p>
${companies.length ? `<ul class="plain">${companies.map((c) => `<li><span><a href="/company/${encodeURIComponent(c.id)}">${esc(c.name)}</a><small>${esc(c.categories.join(', '))} AI 답변 ${c.answers}개</small></span></li>`).join('')}</ul>` : ''}
<form action="/find" class="again"><label for="q2">회사 이름이나 홈페이지 주소</label><input id="q2" name="q" value="${esc(q)}" required minlength="2" maxlength="100"><button class="main">다시 찾기</button></form>`);
  return page({ baseUrl, path: '/find', title: `${q} 찾기 | ${SITE}`, description: '지원할 회사를 찾습니다.', body, index: false });
}
export function messagePage({ baseUrl, title, text }) {
  return page({ baseUrl, path: '/', title: `${title} | ${SITE}`, description: text, index: false, body: chrome(`<h1>${esc(title)}</h1><p>${lines(text)}</p><p class="acts"><a class="btn main" href="/">첫 화면으로</a><button type="button" onclick="location.reload()">다시 시도</button></p>`) });
}
export function sitemap({ baseUrl, briefs, allJobs, pages, fields }) {
  const latest = briefs.map((b) => b.week).filter(Boolean).sort().at(-1);
  const urls = ['/', ...COMPANIES.map((c) => companyPath(c.name)), ...[...fields.keys()].map((k) => `/field/${encodeURIComponent(k)}`), ...[...pages.keys()].map((k) => `/question/${encodeURIComponent(k)}`)].map((p) => [p, latest]);
  const jobs = allJobs.flatMap((j) => j.open.map((x) => [jobPath(j.company.name, x.id), x.posted]));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...urls, ...jobs].map(([p, d]) => `<url><loc>${esc(baseUrl + p)}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('')}</urlset>`;
}
export function feed({ baseUrl, briefs, allJobs }) {
  const date = (d) => new Date(`${d}T00:00:00+09:00`).toUTCString();
  const jobs = allJobs.flatMap((j) => j.open.map((x) => ({ ...x, company: j.company.name }))).sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? '')).slice(0, 40)
    .map((j) => ({ title: `[${j.company}] ${j.title}`, link: baseUrl + jobPath(j.company, j.id), date: j.posted, text: `${roleName(j.role)} 직무의 새 공고예요.` }));
  const finds = topFinds(briefs, new Map(allJobs.map((j) => [j.company.id, j]))).map((f) => ({ title: f.title, link: `${baseUrl}${companyPath(ourName(f.id, f.company))}#finds`, date: f.week, text: `${f.fact} 출처: GenRank.com` }));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${SITE} 새 소식</title><link>${baseUrl}/</link><description>새로 열린 공고와 이번 주에 찾은 사실. 출처: GenRank.com</description><language>ko</language>${[...finds, ...jobs].map((i) => `<item><title>${esc(i.title)}</title><link>${esc(i.link)}</link><guid>${esc(i.link)}${i.date ?? ''}</guid>${i.date ? `<pubDate>${date(i.date)}</pubDate>` : ''}<description>${esc(i.text)}</description></item>`).join('')}</channel></rss>`;
}
