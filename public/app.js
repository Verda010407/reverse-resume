// 화면은 서버가 완성해 보낸다. 여기서는 고르기, 답변 저장, 지원 준비처럼 손이 가는 일만 맡는다.
import { ROLES, readPosting } from './lib/posting.js';
import { VERDICTS, companyPath, day, esc, jobPath, lines, md, needsBox, noticeHtml, noticePath, roleName, seal } from './lib/view.js';

const SITE_NAME = '거꾸로 이력서';
const $ = (id) => document.getElementById(id);
const all = (sel, from = document) => [...from.querySelectorAll(sel)];
const store = {
  get(k, fallback = null) { try { return JSON.parse(localStorage.getItem(`resume:${k}`)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(`resume:${k}`, JSON.stringify(v)); return true; } catch { return false; } },
};
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const daysTo = (d) => Math.round((Date.parse(d) - Date.parse(today())) / 86400_000);

let hideToast;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(hideToast);
  hideToast = setTimeout(() => $('toast').classList.remove('on'), 2600);
}
async function call(path) {
  let res;
  try { res = await fetch(path); } catch { throw new Error('인터넷 연결을 확인하고 다시 해 주세요.'); }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.message ?? '문제가 생겼어요. 잠시 뒤 다시 해 주세요.');
  return body;
}
for (const f of all('form[action="/find"]')) f.addEventListener('submit', () => { const b = f.querySelector('button.main'); b.textContent = '찾고 있어요'; setTimeout(() => { b.textContent = '이력서 받기'; }, 8000); });

/* ---------- 첫 화면 ---------- */

function front() {
  const cover = $('cover');
  const enter = (smooth) => {
    if (!smooth) cover.style.transition = 'none';
    cover.classList.add('gone');
    $('app').inert = false;
    try { sessionStorage.setItem('entered', '1'); } catch { /* 다음에 표지가 다시 나올 뿐이다 */ }
  };
  const query = new URLSearchParams(location.search);
  let entered = false;
  try { entered = Boolean(sessionStorage.getItem('entered')); } catch { /* 표지부터 보여준다 */ }
  const apps = Object.values(store.get('apps', {}));
  // 다시 온 사람, 담아 둔 지원이 있는 사람은 표지를 건너뛰고 새 소식부터 본다.
  if (entered || location.hash || query.has('paste') || apps.length) enter(false);
  else $('app').inert = true;
  $('start').addEventListener('click', () => { enter(true); scrollTo(0, 0); });

  const draw = (pick) => {
    for (const b of all('#index button')) b.setAttribute('aria-pressed', String(b.dataset.pick === pick));
    for (const g of all('.group')) {
      const jobsOnly = pick === '공고 있음';
      for (const a of all('.company', g)) a.hidden = jobsOnly && !('jobs' in a.dataset);
      g.hidden = !(pick === '전체' || g.dataset.k === pick || (jobsOnly && g.querySelector('[data-jobs]')));
    }
  };
  $('index').innerHTML = ['전체', '공고 있음', ...all('.group').map((g) => g.dataset.k)].map((k) => `<button type="button" data-pick="${k}">${k}</button>`).join('');
  $('index').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) draw(b.dataset.pick); });
  draw('전체');

  $('companies').addEventListener('click', (e) => {
    const a = e.target.closest('a.company');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    openSheet(a.firstChild.textContent.trim(), 'jobs' in a.dataset);
  });
  if (query.has('paste')) paste(query.get('paste'));

  $('posting').addEventListener('input', () => { const n = readPosting($('posting').value).companies[0]; if (n && !$('company').value.trim()) $('company').value = n; });
  $('ask').addEventListener('submit', () => {
    const text = $('posting').value.trim();
    try {
      if (!text) return sessionStorage.removeItem('pasted');
      const { role, sections } = readPosting(text);
      sessionStorage.setItem('pasted', JSON.stringify({ role, ...sections }));
    } catch { /* 저장이 막히면 회사 이력서만 연다 */ }
  });
  if (apps.length) mine(apps);
}

function paste(name) {
  $('other').open = true;
  $('company').value = name;
  $('posting').value = '';
  $('other').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('posting').focus({ preventScroll: true });
}

/** 담아 둔 지원. 마지막으로 본 뒤 달라진 것을 먼저 알린다. */
function mine(apps) {
  apps.sort((a, b) => a.done - b.done || (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  const when = (a) => { if (a.done) return '지원했어요'; if (!a.date) return '지원할 날을 정해 보세요'; const d = daysTo(a.date); return d < 0 ? `${md(a.date)}에 지원하기로 했어요` : d === 0 ? '오늘 지원하는 날이에요' : `${md(a.date)} 지원, ${d}일 남았어요`; };
  $('mine').hidden = false;
  $('mine').querySelector('ul').innerHTML = apps.map((a, i) => `<li><a href="${esc(a.path)}"><b>${esc(a.name)}</b> ${esc(a.title)}</a><span class="note">${a.verdict ? `${VERDICTS[a.verdict].label} 통지서를 보냈어요. ` : ''}${when(a)}. 답변 ${a.filled}/${a.total}</span><span class="news" id="news-${i}"></span></li>`).join('');
  apps.forEach(async (a, i) => {
    try {
      const n = await call(`/api/watch?c=${encodeURIComponent(a.name)}&since=${a.seen ?? a.added}${a.job ? `&job=${a.job}` : ''}`);
      const news = [];
      if (n.jobOpen === false) news.push('이 공고가 마감됐어요');
      if (n.fresh) news.push(`마지막으로 본 뒤 새 공고 ${n.fresh}개`);
      if (n.rank?.before && n.rank.before !== n.rank.now) news.push(`${n.rank.field} ${n.rank.before}위에서 ${n.rank.now}위로 (${md(n.week)} 주)`);
      $(`news-${i}`).textContent = news.length ? news.join(', ') : '새로 바뀐 것이 없어요';
    } catch { /* 목록에 없는 회사는 소식 없이 보여준다 */ }
  });
}

/* ---------- 직무 창 ---------- */

const view = { name: '', jobs: null, tab: 'open' };
async function openSheet(name, hasJobs) {
  Object.assign(view, { name, jobs: null, tab: 'open' });
  drawSheet(hasJobs ? '공고를 불러오고 있어요.' : '');
  $('sheet').showModal();
  if (!hasJobs) return;
  try {
    const jobs = await call(`/api/jobs?c=${encodeURIComponent(name)}`);
    if (view.name !== name) return;
    view.jobs = jobs;
    drawSheet();
  } catch (e) { if (view.name === name) drawSheet(e.message); }
}
function drawSheet(message = '') {
  const { name, jobs, tab } = view;
  const top = `<div class="sheet-top"><h2 id="sheet-name">${esc(name)}</h2><button type="button" data-do="close">닫기</button></div>`;
  const go = `<a class="btn main" href="${companyPath(name)}">${esc(name)} 이력서 심사하기</a>`;
  if (!jobs) {
    $('sheet').innerHTML = `${top}<div class="sheet-in"><p>${lines(message || '이 회사의 공고는 자동으로 받지 못해요. 공식 채용 페이지에서 본 공고를 붙여넣으면 직무에 맞춰 드려요.')}</p><div class="acts">${go}${message ? '' : '<button type="button" data-do="paste">공고 붙여넣기</button>'}</div></div>`;
    return;
  }
  const by = Map.groupBy(jobs[tab], (j) => j.role);
  const note = tab === 'open' ? `${day(jobs.updated)}에 확인했어요. 직무를 누르면 공고가 나와요.` : jobs.closed.length ? '내려간 것을 확인한 공고예요. 확인을 시작하기 전에 끝난 공고는 기록이 없어요.' : '아직 내려간 공고가 없어요. 날마다 확인해서 마감된 공고를 여기에 모아요.';
  $('sheet').innerHTML = `${top}
    <div class="tabs" role="tablist"><button type="button" role="tab" data-tab="open" aria-selected="${tab === 'open'}">진행 중 ${jobs.open.length}</button><button type="button" role="tab" data-tab="closed" aria-selected="${tab === 'closed'}">지난 공고 ${jobs.closed.length}</button></div>
    <div class="sheet-in"><p class="note">${lines(note)}</p>
      <div class="chips">${Object.keys(ROLES).filter((r) => by.has(r)).map((r) => `<button type="button" data-role="${r}" aria-pressed="false">${roleName(r)} ${by.get(r).length}</button>`).join('')}</div>
      <div class="acts">${go}</div></div>`;
}
function sheetClick(e) {
  const sheet = $('sheet');
  if (e.target === sheet) return sheet.close();
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab) { view.tab = b.dataset.tab; return drawSheet(); }
  if (b.dataset.role) {
    // 창을 다시 그리지 않고 눌린 색이 서서히 옮겨 가게 한다.
    for (const x of all('[data-role]', sheet)) x.setAttribute('aria-pressed', String(x === b));
    const next = document.createElement('div');
    next.className = 'jobs';
    next.innerHTML = view.jobs[view.tab].filter((j) => j.role === b.dataset.role).map((j) => `<a href="${jobPath(view.name, j.id)}">${esc(j.title)}<small>${day(j.posted)} 등록${j.lastSeen ? `, ${day(j.lastSeen)}까지 모집 확인` : ''}</small></a>`).join('');
    const old = sheet.querySelector('.jobs');
    if (old) old.replaceWith(next); else sheet.querySelector('.acts').before(next);
    return;
  }
  sheet.close();
  if (b.dataset.do === 'paste') paste(view.name);
}

/* ---------- 회사 이력서 ---------- */

function resume() {
  const todo = $('todo'), { company, id, job, title, url } = todo.dataset;

  // 붙여넣은 공고는 서버로 보내지 않고 여기서 끼워 넣는다.
  let pasted = job ? null : store.get(`pasted:${id}`);
  try {
    const now = sessionStorage.getItem('pasted');
    if (now && !job) { pasted = JSON.parse(now); store.set(`pasted:${id}`, pasted); sessionStorage.removeItem('pasted'); }
  } catch { /* 붙여넣은 공고 없이 보여준다 */ }
  if (pasted) {
    if (pasted.role !== 'general' && !new URLSearchParams(location.search).has('role')) { store.set(`pasted:${id}`, pasted); return location.replace(`${location.pathname}?role=${pasted.role}${location.hash}`); }
    $('pasted').innerHTML = needsBox(pasted);
    const row = $('pasted-row');
    row.hidden = false;
    row.querySelector('dd').textContent = `${roleName(pasted.role)} (붙여넣은 공고)`;
  }

  const key = `${id}:${job}`;
  // 도장을 찍기 전의 칸은 아직 펼쳐지지 않았으니 세지 않는다.
  const every = all('[data-memo]');
  const open = () => every.filter((m) => !m.closest('.claim:not(.marked)'));
  const memoKey = (m) => `memo:${id}:${m.dataset.memo}`;
  for (const m of every) m.value = store.get(memoKey(m), '');
  const filled = () => open().filter((m) => m.value.trim()).length;
  const apps = () => store.get('apps', {});
  const keep = (change = {}) => {
    const list = apps();
    list[key] = { name: company, id, job, title: title || (pasted ? `${roleName(pasted.role)} (붙여넣은 공고)` : '회사 이력서'), path: location.pathname + location.search, added: today(), done: false, date: null, ...list[key], filled: filled(), total: open().length, seen: today(), ...change };
    if (!store.set('apps', list)) toast('이 브라우저에서는 저장할 수 없어요.');
    paint();
  };
  const question = (m) => (m.closest('.claim') ? m.labels[0] : m.closest('.point').querySelector('h3')).textContent.trim();
  const drafts = () => `${company}${title ? ` ${title}` : ''}\n\n${open().map((m) => `[${question(m)}]\n${m.value.trim() || '(아직 쓰지 않음)'}`).join('\n\n')}\n\n참고: ${location.origin}${location.pathname}\n출처: GenRank.com`;
  const next = () => open().find((m) => !m.value.trim());

  /* 심사: 한 줄씩 도장을 찍고, 다 찍으면 결과를 정한다. 아래 막대 하나로 끝까지 간다. */
  const claims = all('.claim');
  const judged = { marks: {}, verdict: null, ...store.get(`judge:${id}`, {}) };
  for (const k of Object.keys(judged.marks)) if (!claims.some((c) => c.dataset.claim === k)) delete judged.marks[k];
  const markOf = (c) => judged.marks[c.dataset.claim];
  const left = () => claims.filter((c) => !markOf(c));
  let now = left()[0] ?? null;
  const show = (el, block = 'center') => el.scrollIntoView({ behavior: 'smooth', block });
  const saveJudge = () => { if (!store.set(`judge:${id}`, judged)) toast('이 브라우저에서는 저장할 수 없어요.'); };

  function drawClaim(c, press = false) {
    const m = markOf(c), b = c.querySelector('.mark');
    c.classList.toggle('marked', Boolean(m));
    b.hidden = !m;
    if (!m) return;
    b.innerHTML = seal(m === 'ok' ? '인정' : '질문', press ? 'press' : '');
    b.setAttribute('aria-label', `${m === 'ok' ? '인정' : '되묻기'} 도장 지우기`);
    c.querySelector('label').textContent = m === 'ok' ? `지원 동기로 쓰기: ${c.dataset.motive}` : `면접에서 되물을 질문: ${c.dataset.ask}`;
    c.querySelector('textarea').placeholder = m === 'ok' ? `${$('judge').dataset.skill}과 이어 써 보세요` : '들은 답이나 내 생각을 적어 두세요';
  }
  function stampIt(m) {
    if (!now) return;
    judged.marks[now.dataset.claim] = m;
    judged.verdict = null;
    saveJudge(); drawClaim(now, true); drawLetter(); keep();
    show(now);
  }
  function drawBar(n, total, unwritten) {
    const bar = $('next'), done = claims.length - left().length;
    for (const c of claims) c.classList.toggle('on', c === now);
    let html;
    if (now && !markOf(now)) html = `<span>${claims.indexOf(now) + 1}/${claims.length}</span><button type="button" data-do="ok">인정</button><button type="button" data-do="ask">되묻기</button>`;
    else if (left().length) html = `<span>도장 ${done}/${claims.length}</span><button type="button" data-do="on" class="main">다음 줄 읽기</button>`;
    else if (claims.length && !judged.verdict) html = `<span>결과</span>${Object.entries(VERDICTS).map(([k, v]) => `<button type="button" data-do="verdict" data-verdict="${k}">${v.label}</button>`).join('')}`;
    else if (judged.verdict === 'fail') html = '<span>통지서를 썼어요</span><a class="btn main" href="/#list">다른 회사 심사하기</a>';
    else html = `<span>${unwritten ? `답변 ${n}/${total}` : '답변을 다 썼어요'}</span><button type="button" data-do="next" class="main">이어서 쓰기</button>`;
    if (bar.dataset.html !== html) { bar.dataset.html = html; bar.innerHTML = html; }
    bar.classList.toggle('writing', Boolean(judged.verdict) || !claims.length);
  }
  function drawLetter(press = false) {
    const el = $('letter');
    if (!el) return;
    const v = judged.verdict, by = (m) => claims.filter((c) => markOf(c) === m);
    el.hidden = $('letter-acts').hidden = !v;
    el.className = `letter ${v ?? ''}${press ? ' press' : ''}`;
    if (v) el.innerHTML = noticeHtml({ name: company, verdict: v, oks: by('ok').map((c) => c.dataset.motive), asks: by('ask').map((c) => c.dataset.ask), date: today() });
    if (!left().length) $('tally').textContent = v === 'fail' ? '다른 회사의 이력서도 읽어 보세요. 마음이 바뀌면 결과를 바꿀 수 있어요.' : v ? '지원 준비로 이어 가세요. 도장을 찍은 줄이 답변의 재료가 돼요.' : `인정 ${by('ok').length}개, 되묻기 ${by('ask').length}개예요. 합격시킬까요?`;
  }

  function paint() {
    const n = filled(), memos = open(), saved = apps()[key], left = next();
    $('count').textContent = memos.length ? `${memos.length}개 가운데 ${n}개를 썼어요.` : '아직 답할 질문이 없어요.';
    const li = all('ol > li', todo);
    li[0].classList.toggle('ok', memos.length > 0 && n === memos.length);
    li[2].classList.toggle('ok', Boolean(saved?.date));
    li[3].classList.toggle('ok', Boolean(saved?.done));
    $('when').value = saved?.date ?? '';
    const done = todo.querySelector('[data-do=done]');
    done.setAttribute('aria-pressed', String(Boolean(saved?.done)));
    const k = document.querySelector('[data-do=keep]');
    k.setAttribute('aria-pressed', String(Boolean(saved)));
    k.textContent = saved ? '담아 뒀어요' : '담아 두기';
    drawBar(n, memos.length, left);
    for (const b of all('[data-do=next]')) b.textContent = !memos.length || !left ? '지원하러 가기' : n ? '이어서 쓰기' : '답변 쓰기';
  }
  const actions = {
    ok: () => stampIt('ok'),
    ask: () => stampIt('ask'),
    on() { now = left()[0] ?? null; paint(); if (now) show(now); },
    undo(b) { const c = b.closest('.claim'); delete judged.marks[c.dataset.claim]; judged.verdict = null; now = c; saveJudge(); drawClaim(c); drawLetter(); paint(); },
    verdict(b) { judged.verdict = b.dataset.verdict; now = null; saveJudge(); drawLetter(true); keep({ verdict: judged.verdict }); show($('letter'), 'start'); },
    again() { judged.verdict = null; saveJudge(); drawLetter(); keep({ verdict: null }); show($('verdict')); },
    async picture() { try { await saveNotice($('letter'), `${company} ${VERDICTS[judged.verdict].title}.png`); toast('통지서 그림을 저장했어요.'); } catch { toast('그림을 만들지 못했어요. 링크로 보내 주세요.'); } },
    async share() {
      const path = noticePath(company, judged.verdict, judged.marks).replace(companyPath(company), location.pathname.split('/').slice(0, 3).join('/'));
      const link = { title: `${company} ${VERDICTS[judged.verdict].title}`, url: location.origin + path };
      if (navigator.share) return navigator.share(link).catch(() => {});
      try { await navigator.clipboard.writeText(link.url); toast('통지서 링크를 복사했어요.'); } catch { window.open(link.url, '_blank', 'noopener'); }
    },
    next() {
      const m = next();
      if (!m) return window.open(url, '_blank', 'noopener');
      m.scrollIntoView({ behavior: 'smooth', block: 'center' });
      m.focus({ preventScroll: true });
    },
    keep() { if (apps()[key]) { const list = apps(); delete list[key]; store.set('apps', list); paint(); toast('담아 둔 목록에서 뺐어요.'); } else { keep(); toast('담았어요. 첫 화면에서 새 소식을 알려 드려요.'); } },
    async copy() { try { await navigator.clipboard.writeText(drafts()); toast('질문과 답변을 복사했어요.'); } catch { toast('복사하지 못했어요. 파일로 저장해 주세요.'); } },
    save() { download(`${company} 지원 답변.txt`, drafts(), 'text/plain'); },
    ics() {
      const d = $('when').value;
      if (!d) { $('when').focus(); return toast('지원할 날을 먼저 골라 주세요.'); }
      const plain = (x) => x.replaceAll('-', ''), text = (x) => x.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
      const end = new Date(Date.parse(d) + 86400_000).toISOString().slice(0, 10);
      download(`${company} 지원.ics`, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//reverse-resume//KO', 'BEGIN:VEVENT', `UID:${id}-${job || 'company'}@reverse-resume`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${plain(d)}`, `DTEND;VALUE=DATE:${plain(end)}`, `SUMMARY:${text(`${company} 지원하기`)}`, `DESCRIPTION:${text(`${title}\n공식 공고: ${url}\n내 답변: ${location.href}`)}`, 'BEGIN:VALARM', 'TRIGGER:-PT15H', 'ACTION:DISPLAY', `DESCRIPTION:${text(`내일 ${company} 지원하는 날`)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), 'text/calendar');
      keep({ date: d });
      toast('달력 파일을 저장했어요. 열면 달력에 들어가요.');
    },
    apply() { keep(); },
    done() { const on = !apps()[key]?.done; keep({ done: on }); toast(on ? '지원한 곳으로 표시했어요.' : '표시를 지웠어요.'); },
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) actions[b.dataset.do]?.(b); });
  $('when').addEventListener('change', (e) => keep({ date: e.target.value || null }));
  for (const m of every) m.addEventListener('input', () => { store.set(memoKey(m), m.value); keep(); });
  // 첫 화면에서 이미 찍고 온 도장
  const [first, m] = (new URLSearchParams(location.search).get('mark') ?? '').split('.');
  const from = claims.find((c) => c.dataset.claim === first && ['ok', 'ask'].includes(m));
  if (from) { history.replaceState(null, '', location.pathname + location.hash); now = from; }
  for (const c of claims) drawClaim(c);
  drawLetter();
  if (from) stampIt(m); else if (apps()[key]) keep(); else paint();
  $('next').hidden = !every.length;
  new IntersectionObserver(([x]) => $('next').classList.toggle('on', !x.isIntersecting)).observe(todo);
}
/** 통지서를 1080x1350 그림으로 그린다. 글자는 화면에 있는 것을 그대로 읽는다. */
async function saveNotice(letter, name) {
  await document.fonts.ready;
  const W = 1080, H = 1350, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
  const serif = '"Song Myung",serif', sans = '"IBM Plex Sans KR",sans-serif', L = 130, R = W - 130;
  await Promise.all([document.fonts.load(`40px ${serif}`, letter.textContent), document.fonts.load(`400 40px ${sans}`, letter.textContent), document.fonts.load(`700 40px ${sans}`, letter.textContent)]);
  g.fillStyle = '#f6c90e'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.fillRect(60, 60, W - 120, H - 120);
  g.strokeStyle = '#17160f'; g.lineWidth = 3; g.strokeRect(84, 84, W - 168, H - 168);
  g.fillStyle = '#17160f'; g.textBaseline = 'top';
  let y = 0;
  const write = (text, font, height, x = L) => {
    g.font = font;
    let line = '';
    for (const word of text.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && g.measureText(next).width > R - x) { g.fillText(line, x, y); y += height; line = word; } else line = next; }
    g.fillText(line, x, y); y += height;
  };
  const paint = (k) => {
    y = 150;
    for (const el of letter.children) {
      if (el.matches('h2')) { g.textAlign = 'center'; g.font = `72px ${serif}`; g.fillText(el.textContent, W / 2, y); g.textAlign = 'left'; y += 150; }
      else if (el.matches('.to')) { write(el.textContent, `700 ${36 * k}px ${sans}`, 52 * k); y += 22 * k; }
      else if (el.matches('h3')) { y += 26 * k; write(el.textContent, `700 ${32 * k}px ${sans}`, 50 * k); }
      else if (el.matches('ol')) [...el.children].forEach((li, i) => { const at = y; write(li.textContent, `400 ${31 * k}px ${sans}`, 46 * k, L + 46); const end = y; y = at; g.fillText(`${i + 1}.`, L, y); y = end + 6 * k; });
      else if (el.matches('p:not(.sign)')) write(el.textContent, `400 ${34 * k}px ${sans}`, 52 * k);
    }
    return y;
  };
  // 글이 길면 종이에 맞을 때까지 글자를 줄인다.
  let k = 1.24;
  while (paint(k) > H - 380 && k > .6) { k -= .06; g.fillStyle = '#fff'; g.fillRect(90, 90, W - 180, H - 180); g.fillStyle = '#17160f'; }
  const v = letter.querySelector('.seal').textContent.trim();
  g.font = `400 30px ${sans}`; g.fillText(day(today()), L, H - 250); g.fillText('지원자 드림', L, H - 204); g.fillStyle = '#5d5a4b'; g.font = `400 24px ${sans}`; g.fillText(`${SITE_NAME} ${location.host}, 출처: GenRank.com`, L, H - 146);
  g.save(); g.translate(R - 110, H - 260); g.rotate(-.16); g.strokeStyle = g.fillStyle = '#c9231a'; g.lineWidth = 9;
  g.beginPath(); g.arc(0, 0, 118, 0, 7); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 103, 0, 7); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${v.length > 2 ? 60 : 82}px ${serif}`; g.fillText(v, 0, 4); g.restore();
  const blob = await new Promise((ok) => { c.toBlob(ok, 'image/png'); });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

if ($('cover')) { front(); $('sheet').addEventListener('click', sheetClick); }
if ($('todo')) resume();
