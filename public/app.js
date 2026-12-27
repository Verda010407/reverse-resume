import { headline, talkingPoints, trend } from './lib/brief.js';
import { ROLES, readPosting } from './lib/posting.js';
import { COMPANIES, grouped } from './lib/companies.js';
import { LOGOS } from './lib/logos.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** 문장이 줄 중간에서 갈라지지 않도록 문장마다 줄을 바꾼다. */
const lines = (text) => String(text).split(/(?<=[.!?”])\s+(?=\S)/).map((s) => `<span class="s">${esc(s)}</span>`).join(' ');
const day = (d) => (d ? `${d.slice(0, 4)}년 ${+d.slice(5, 7)}월 ${+d.slice(8)}일` : '');
const store = {
  get(k) { try { return localStorage.getItem(`resume:${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`resume:${k}`, v); } catch { /* 저장이 막힌 브라우저에서도 화면은 동작한다 */ } },
};
const state = { company: null, job: null, brief: null, problem: '', run: 0 };

async function call(path) {
  let res;
  try { res = await fetch(path); } catch { throw new Error('인터넷 연결을 확인하고 다시 해 주세요.'); }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.message ?? '문제가 생겼어요. 잠시 뒤 다시 해 주세요.');
  return body;
}

/* ---------- 표지 ---------- */

const logo = (l) => `<span>${l.path ? `<svg viewBox="${l.name === '삼성전자' ? '0 8 24 8' : '0 0 24 24'}" style="color:${l.color}"><path d="${l.path}"/></svg>` : ''}${l.name === '삼성전자' ? '' : l.name}</span>`;
$('belt').innerHTML = `<div>${[...LOGOS, ...LOGOS].map(logo).join('')}</div>`;

function enter(smooth = true) {
  if (!smooth) { $('cover').style.transition = 'none'; }
  $('cover').classList.add('gone');
  $('app').inert = false;
}

/* ---------- 회사 목록 ---------- */

let counts = {};
function drawCompanies(pick = '전체') {
  const list = pick === '공고 있음' ? COMPANIES.filter((c) => c.jobs) : COMPANIES;
  const groups = grouped(list).filter(([k]) => ['전체', '공고 있음', k].includes(pick));
  $('index').innerHTML = ['전체', '공고 있음', ...grouped().map(([k]) => k)].map((k) => `<button type="button" data-pick="${k}" aria-pressed="${k === pick}">${k}</button>`).join('');
  $('companies').innerHTML = groups.map(([k, cs]) => `<section class="group"><h3${k.length > 1 ? ' class="wide"' : ''}>${k}</h3><div>${cs.map((c) => `<button type="button" class="company" data-company="${c.id}">${esc(c.name)}${c.jobs && counts[c.jobs] ? `<small>공고 ${counts[c.jobs].open}</small>` : ''}</button>`).join('')}</div></section>`).join('');
}

/* ---------- 직무 창 ---------- */

const sheet = $('sheet');
const view = { company: null, jobs: null, tab: 'open' };

async function openSheet(company) {
  Object.assign(view, { company, jobs: null, tab: 'open' });
  drawSheet(company.jobs ? '공고를 불러오고 있어요.' : '');
  if (!sheet.open) sheet.showModal();
  if (!company.jobs) return;
  try {
    const jobs = await call(`data/jobs/${company.jobs}.json`);
    if (view.company !== company) return;
    view.jobs = jobs;
    drawSheet();
  } catch (e) { if (view.company === company) drawSheet(e.message); }
}

function drawSheet(message = '') {
  const { company, jobs, tab } = view;
  const top = `<div class="sheet-top"><h2 id="sheet-name">${esc(company.name)}</h2><button type="button" data-do="close">닫기</button></div>`;
  const acts = `<div class="acts"><button type="button" data-do="resume">공고 없이 이력서만 보기</button></div>`;
  if (!jobs) {
    const search = `https://www.google.com/search?q=${encodeURIComponent(`${company.name} 공식 채용`)}`;
    const none = `<p>${lines('이 회사의 공고는 아직 자동으로 받아 오지 못해요. 공식 채용 페이지에서 공고를 복사해 붙여넣으면 직무에 맞춰 드려요.')}</p><a class="link" href="${search}" target="_blank" rel="noopener">공식 채용 페이지 찾아보기</a><div class="acts"><button type="button" data-do="paste">공고 붙여넣기</button><button type="button" data-do="resume">이력서만 보기</button></div>`;
    sheet.innerHTML = `${top}<div class="sheet-in">${message ? `<p>${lines(message)}</p>${acts}` : none}</div>`;
    return;
  }
  const list = jobs[tab];
  const by = Map.groupBy(list, (j) => j.role);
  const roles = Object.keys(ROLES).filter((r) => by.has(r));
  sheet.innerHTML = `${top}
    <div class="tabs" role="tablist"><button type="button" role="tab" data-tab="open" aria-selected="${tab === 'open'}">진행 중 ${jobs.open.length}</button><button type="button" role="tab" data-tab="closed" aria-selected="${tab === 'closed'}">지난 공고 ${jobs.closed.length}</button></div>
    <div class="sheet-in">
      <p class="note">${lines(tab === 'open' ? `${day(jobs.updated)} 기준이에요. 직무를 누르면 공고가 나와요.` : list.length ? '내려간 것을 확인한 공고예요. 확인을 시작하기 전에 끝난 공고는 기록이 없어요.' : '아직 내려간 것을 확인한 공고가 없어요. 매일 확인해서 마감된 공고를 여기에 모아요.')}</p>
      <div class="chips">${roles.map((r) => `<button type="button" data-role="${r}" aria-pressed="false">${ROLES[r].label} ${by.get(r).length}</button>`).join('')}</div>
      ${acts}
    </div>`;
}

sheet.addEventListener('click', (e) => {
  if (e.target === sheet) return sheet.close();
  const b = e.target.closest('button');
  if (!b) return;
  const { company, jobs } = view;
  if (b.dataset.tab) { view.tab = b.dataset.tab; return drawSheet(); }
  if (b.dataset.role) {
    // 창을 다시 그리지 않고 눌린 색이 서서히 옮겨 가게 한다.
    for (const x of sheet.querySelectorAll('[data-role]')) x.setAttribute('aria-pressed', String(x === b));
    const old = sheet.querySelector('.jobs');
    const next = document.createElement('div');
    next.className = 'jobs';
    next.innerHTML = jobs[view.tab].filter((j) => j.role === b.dataset.role).map((j) => `<button type="button" data-job="${j.id}">${esc(j.title)}<small>${day(j.posted)} 등록${j.lastSeen ? `, ${day(j.lastSeen)}까지 모집 확인` : ''}</small></button>`).join('');
    if (old) old.replaceWith(next); else sheet.querySelector('.acts').before(next);
    return;
  }
  sheet.close();
  if (b.dataset.job) return openResume(company, { ...jobs[view.tab].find((j) => String(j.id) === b.dataset.job), open: view.tab === 'open' });
  if (b.dataset.do === 'resume') return openResume(company, null);
  if (b.dataset.do === 'paste') { $('other').open = true; $('company').value = company.name; $('posting').value = ''; $('posting').focus(); $('other').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
});

/* ---------- 이력서 ---------- */

const link = (url, text) => (url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text));
const box = (title, sub, body) => `<section><h3>${title}${sub ? `<small>${esc(sub)}</small>` : ''}</h3>${body}</section>`;
const empty = (text) => `<p class="in note">${lines(text)}</p>`;
const lost = (part, text) => (state.brief.missing?.includes(part) ? '이 칸은 지금 불러오지 못했어요. 잠시 뒤 다시 조회해 주세요.' : text);

const TIPS = [
  [/서류|application|resume/i, '아래 자격요건마다 내 경험을 한 줄씩 짝지어 이력서 앞쪽에 쓰세요.'],
  [/과제|테스트|코딩|실기|test/i, '마감 시간과 제출 형식을 먼저 확인하고, 풀이 과정을 설명할 수 있게 남겨 두세요.'],
  [/전화|화상|스크리닝|phone|screen/i, '1분 자기소개와 지원 이유를 소리 내어 연습하세요.'],
  [/역량|컬[처쳐]|문화|focus|leadership|임원/i, '협업, 갈등, 실패 경험을 하나씩 상황과 결과로 정리하세요.'],
  [/레퍼런스|평판|reference/i, '함께 일한 사람에게 미리 연락해 동의를 받아 두세요.'],
  [/처우|offer/i, '희망 연봉과 입사할 수 있는 날짜를 정해 두세요.'],
  [/직무|job fit|면접|인터뷰|interview/i, '아래 면접 소재에 내 답변을 적고, 대표 경험을 깊게 설명할 준비를 하세요.'],
];

function applyBox(job) {
  if (!job?.id) return '';
  if (!job.open) return box('지난 공고', '', `<p class="in">${lines(`${day(job.lastSeen)}까지 모집을 확인했고, 지금은 내려간 공고예요. 비슷한 공고가 다시 열릴 수 있으니 진행 중인 공고도 확인해 보세요.`)}</p>`);
  const steps = job.steps.map((s) => { const tip = TIPS.find(([re]) => re.test(s))?.[1]; return `<li><div><b>${esc(s)}</b>${tip ? `<p class="note">${lines(tip)}</p>` : ''}</div></li>`; }).join('');
  return box('지원하는 절차', '공고에 적힌 순서', `${steps ? `<ol class="steps">${steps}</ol>` : empty('이 공고에는 절차가 따로 적혀 있지 않아요. 공식 공고에서 확인해 주세요.')}<div class="end"><span class="note">${lines('절차와 일정은 바뀔 수 있어요.')}</span>${`<a class="link" href="${esc(job.url)}" target="_blank" rel="noopener">공식 공고에서 지원하기</a>`}</div>`);
}

function needsBox(job) {
  const list = [['하는 일', job?.duties], ['자격요건', job?.needs], ['우대사항', job?.plus]].filter(([, l]) => l?.length);
  return list.length ? box('공고에서 챙길 것', '공고의 앞부분만 옮겼어요', list.map(([t, l]) => `<div class="in"><b>${t}</b><ul>${l.map((x) => `<li>${lines(x)}</li>`).join('')}</ul></div>`).join('')) : '';
}

function careerRow(c, i) {
  const t = trend(c);
  const now = c.points.at(-1);
  const text = !t ? '아직 비교할 지난 기록이 없어요.' : t.moved > 0 ? `${t.from.rank}위에서 ${t.moved}계단 올랐어요.` : t.moved < 0 ? `${t.from.rank}위에서 ${-t.moved}계단 내려갔어요.` : '처음과 순위가 같아요.';
  return `<div class="in career"><p>${link(c.url, c.name)} <b>${now.rank}위</b> <span class="note">/ ${now.total}곳</span></p><p class="note">${text}</p>${t ? `<svg data-c="${i}" role="img" aria-label="${esc(c.name)} 순위 ${t.from.rank}위에서 ${t.to.rank}위"></svg>` : ''}</div>`;
}

function drawCharts() {
  for (const svg of document.querySelectorAll('svg[data-c]')) {
    const { points } = state.brief.career[svg.dataset.c];
    const w = svg.clientWidth, h = 150, top = 24, bottom = h - 48;
    const ranks = points.map((p) => p.rank), lo = Math.min(...ranks), hi = Math.max(...ranks);
    const first = Date.parse(points[0].week), span = Date.parse(points.at(-1).week) - first || 1;
    const xy = points.map((p) => [18 + ((Date.parse(p.week) - first) / span) * (w - 36), hi === lo ? (top + bottom) / 2 : top + ((p.rank - lo) / (hi - lo)) * (bottom - top)]);
    // 숫자가 선과 겹치지 않게 선이 지나가지 않는 쪽에 쓴다.
    const labelY = (at, next) => xy[at][1] + (xy[next][1] < xy[at][1] ? 22 : -11);
    const end = xy.at(-1), md = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
    svg.innerHTML = `<line x1="0" x2="${w}" y1="${h - 20}" y2="${h - 20}"/><polyline points="${xy.map((p) => p.join()).join(' ')}"/>
      <circle cx="${xy[0][0]}" cy="${xy[0][1]}" r="5"/><circle cx="${end[0]}" cy="${end[1]}" r="6"/>
      <text x="${xy[0][0]}" y="${labelY(0, 1)}">${ranks[0]}위</text><text x="${end[0]}" y="${labelY(xy.length - 1, xy.length - 2)}" text-anchor="end">${ranks.at(-1)}위</text>
      <text x="0" y="${h - 3}">${md(points[0].week)}</text><text x="${w}" y="${h - 3}" text-anchor="end">${md(points.at(-1).week)}</text>`;
  }
}

const pointHtml = (p) => `<div class="point"><h4>${esc(p.title)}</h4>${p.fact ? `<p>${lines(p.fact)}${p.url ? ` <a href="${esc(p.url)}" target="_blank" rel="noopener">데이터 보기</a>` : ''}</p>` : ''}<p class="note">${lines(p.say)}</p><label for="memo-${p.id}">내 답변</label><textarea id="memo-${p.id}" data-memo="${p.id}" rows="3">${esc(store.get(`memo:${state.company.id}:${p.id}`))}</textarea></div>`;

/** 데이터에서 나온 소재에, 공고를 골랐으면 자격요건 질문을 더한다. */
function points() {
  const { brief, job } = state;
  const need = job?.needs?.[0];
  return [
    ...(need ? [{ id: `need-${job.id ?? 'pasted'}`, title: '이 일을 해 본 경험이 있나요?', fact: `공고의 첫 자격요건은 “${need}”이에요.`, url: null, say: '상황, 내가 한 일, 결과를 순서대로 적어 보세요. 결과에는 숫자를 하나 넣으면 좋아요.' }] : []),
    ...(brief ? talkingPoints(brief, job?.role ?? 'general') : []),
  ];
}

function briefHtml(b) {
  const top = b.models[0], low = b.models.at(-1);
  const gap = b.models.length > 1 && top.rate > low.rate ? `<p class="in note">${lines(`${top.name}에서 가장 자주 나왔어요(${top.trials}개 중 ${top.mentions}개). ${low.name}에서는 가장 드물게 나왔어요(${low.trials}개 중 ${low.mentions}개).`)}</p>` : '';
  return `
    ${box('경력', '분야별 AI 추천 순위', b.career.map(careerRow).join('') || empty(lost('history', '아직 순위에 오른 기록이 없어요.')))}
    ${box('특기', '최근 4주, 이름이 나온 AI 답변 수', b.questions.slice(0, 6).map((q) => `<div class="row"><span>${link(q.url, q.text)}</span><b>${q.trials}개 중 ${q.mentions}개</b><div class="bar"><i style="width:${Math.min(100, q.rate * 100)}%"></i></div></div>`).join('') + gap || empty('이름이 나온 질문이 아직 없어요.'))}
    ${box('AI가 쓴 추천사', '', b.words.map((w) => `<blockquote>${lines(w.text)}<cite>${esc(w.model)}</cite></blockquote>`).join('') + (b.words.length ? `<p class="in note"><span class="s">질문: ${link(b.wordsFrom?.url, b.wordsFrom?.text)}</span> ${lines('틀린 내용일 수 있으니 면접에서 말하기 전에 확인하세요.')}</p>` : empty(lost('answers', '회사를 설명한 문장을 찾지 못했어요.'))))}
    <div class="cols">
      ${box('함께 불린 회사', '다음 지원 후보', b.rivals.map((r) => `<div class="row rival"><span><b>${esc(r.name)}</b><br><span class="note">같은 답변 ${r.answers}개</span></span><button type="button" data-id="${esc(r.id)}" data-name="${esc(r.name)}">보기</button></div>`).join('') || empty(lost('graph', '함께 언급된 회사가 아직 없어요.')))}
      ${box('면접 전에 읽을 글', 'AI가 인용한 출처', (b.pages.length ? b.pages.map((p) => `<div class="row"><span>${link(p.url, p.title)}<br><span class="note">${esc(p.domain)}</span></span></div>`) : b.domains.map((d) => `<div class="row"><span>${esc(d.domain)}</span><span class="note">답변 ${d.answers}개</span></div>`)).join('') || empty('인용된 글이 아직 없어요.'))}
    </div>`;
}

function render() {
  const { company, job, brief: b } = state;
  const list = points();
  const badge = job?.id ? `<span class="state${job.open ? '' : ' past'}">${job.open ? '모집 중' : '마감'}</span>` : '';
  $('paper').innerHTML = `
    <div class="top"><h2>이력서</h2></div>
    <div class="who"><div class="photo" aria-hidden="true">${esc([...company.name].slice(0, 2).join(''))}</div><dl>
      <div><dt>회사</dt><dd class="big">${link(b?.url, company.name)}</dd></div>
      ${b?.categories.length ? `<div><dt>분야</dt><dd>${b.categories.map((c) => link(c.url, c.name)).join(', ')}</dd></div>` : ''}
      ${job ? `<div><dt>모집 직무</dt><dd>${badge}${esc(job.title ?? ROLES[job.role].label)}</dd></div>` : ''}
      ${b?.website ? `<div><dt>홈페이지</dt><dd>${link(b.website, new URL(b.website).host)}</dd></div>` : ''}
    </dl></div>
    ${b ? `<p class="intro">${lines(headline(b))}</p>` : ''}
    ${applyBox(job)}${needsBox(job)}
    ${list.length ? box('면접 소재', job ? `${ROLES[job.role].label} 직무 기준` : '', `${list.map(pointHtml).join('')}<div class="end"><span class="note">${lines('답변은 이 브라우저에만 저장돼요.')}</span><button type="button" id="copy">면접 소재 복사</button></div>`) : ''}
    ${b ? briefHtml(b) : box('AI 추천 기록', '', empty(state.problem))}
    <p class="note" style="margin-top:16px">출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>${b?.window?.to_week ? `, ${day(b.window.to_week)} 주까지 최근 ${b.window.weeks}주` : ''}</p>`;
  if (b) drawCharts();
}

async function openResume(company, job, { scroll = true } = {}) {
  const run = ++state.run;
  const paper = $('paper');
  paper.classList.add('fade');
  $('status').innerHTML = '<p>이력서를 쓰고 있어요.</p>';
  if (scroll) $('status').scrollIntoView({ behavior: 'smooth', block: 'start' });
  const [brief] = await Promise.all([call(`/api/brief?id=${encodeURIComponent(company.id)}`).catch((e) => e), wait(550)]);
  if (run !== state.run) return;
  const failed = brief instanceof Error;
  Object.assign(state, { company, job, brief: failed ? null : brief, problem: failed ? brief.message : '' });
  try { history.replaceState(null, '', `?c=${encodeURIComponent(company.id)}${job?.id ? `&job=${job.id}` : ''}`); } catch { /* 주소를 바꿀 수 없는 곳에서도 결과는 보여준다 */ }
  $('status').innerHTML = '';
  paper.hidden = false;
  render();
  void paper.offsetWidth;
  paper.classList.remove('fade');
  if (scroll) paper.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- 목록에 없는 회사 ---------- */

let pasted = null;
async function find(name) {
  const run = ++state.run;
  const say = (html) => { $('status').innerHTML = html; $('status').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  say('<p>회사를 찾고 있어요.</p>');
  try {
    const { companies } = await call(`/api/search?q=${encodeURIComponent(name)}`);
    if (run !== state.run) return;
    const sure = companies.filter((c) => c.sure);
    if (sure.length === 1) return openResume({ id: sure[0].id, name: sure[0].name }, pasted);
    if (!companies.length) return say(`<p>${lines(`GenRank에 “${name}” 기록이 없어요. 앱이나 브랜드 이름, 또는 홈페이지 주소(예: samsung.com)로 찾아보세요. 기업 간 거래만 하는 회사나 작은 회사는 기록이 없을 수 있어요.`)}</p>`);
    say(`<p>${lines(`${sure.length ? '어느 곳인가요?' : '이름이 꼭 맞는 곳은 없어요. 혹시 이 중에 있나요?'} 없으면 홈페이지 주소로 찾아보세요.`)}</p><div class="chips">${companies.map((c) => `<button type="button" data-id="${esc(c.id)}" data-name="${esc(c.name)}" data-pasted>${esc(c.name)}<small>${esc(c.categories.join(', '))}</small><small>AI 답변 ${c.answers}개</small></button>`).join('')}</div>`);
  } catch (e) { if (run === state.run) say(`<p>${lines(e.message)}</p>`); }
}

function readPasted() {
  const text = $('posting').value.trim();
  if (!text) return null;
  const { role, sections } = readPosting(text);
  return { role, ...sections };
}

$('posting').addEventListener('input', () => { const n = readPosting($('posting').value).companies[0]; if (n && !$('company').value.trim()) $('company').value = n; });
$('ask').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('company').value.trim();
  pasted = readPasted();
  const known = COMPANIES.find((c) => c.name === name);
  if (known) return openResume(known, pasted);
  if (name.length < 2) { $('status').innerHTML = '<p>회사 이름을 두 글자 이상 적어 주세요.</p>'; return $('company').focus(); }
  find(name);
});

/* ---------- 시작 ---------- */

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'start') return enter();
  if (b.dataset.pick) return drawCompanies(b.dataset.pick);
  if (b.dataset.company) return openSheet(COMPANIES.find((c) => c.id === b.dataset.company));
  if (b.dataset.id) return openResume({ id: b.dataset.id, name: b.dataset.name }, 'pasted' in b.dataset ? pasted : null);
  if (b.id === 'copy') {
    const text = points().map((p) => `${p.title}\n${p.fact ? `- 사실: ${p.fact}\n` : ''}- 준비: ${p.say}\n- 내 답변: ${$(`memo-${p.id}`).value}`).join('\n\n');
    try { await navigator.clipboard.writeText(`${state.company.name} 면접 소재\n\n${text}\n\n출처: GenRank.com`); b.textContent = '복사했어요'; } catch { b.textContent = '복사하지 못했어요'; }
  }
});
$('paper').addEventListener('input', (e) => { const id = e.target.dataset.memo; if (id) store.set(`memo:${state.company.id}:${id}`, e.target.value); });
const ro = new ResizeObserver(() => state.brief && !$('paper').hidden && drawCharts());
ro.observe($('paper'));

$('app').inert = true;
drawCompanies();
call('data/jobs/index.json').then((i) => { counts = i.companies; drawCompanies(document.querySelector('#index [aria-pressed=true]').dataset.pick); }, () => {});

const query = new URLSearchParams(location.search);
if (query.get('c')) {
  enter(false);
  const id = query.get('c');
  const company = COMPANIES.find((c) => c.id === id);
  const job = company?.jobs && query.get('job') ? await call(`data/jobs/${company.jobs}.json`).then((d) => {
    const open = d.open.find((j) => String(j.id) === query.get('job'));
    return open ? { ...open, open: true } : d.closed.find((j) => String(j.id) === query.get('job')) ?? null;
  }, () => null) : null;
  if (company) openResume(company, job);
  else call(`/api/brief?id=${encodeURIComponent(id)}`).then((b) => openResume({ id, name: b.name }, null), (e) => { $('status').innerHTML = `<p>${lines(e.message)}</p>`; });
}
