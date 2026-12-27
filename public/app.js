import { buildBrief, headline, talkingPoints, trend } from './lib/brief.js';
import { ROLES, readPosting } from './lib/posting.js';
import { samplePosting, sampleRaw } from './lib/sample.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = {
  get(k) { try { return localStorage.getItem(`resume:${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`resume:${k}`, v); } catch { /* 저장이 막힌 브라우저에서도 화면은 동작한다 */ } },
};
const state = { brief: null, sample: false, live: false, run: 0 };

$('role').innerHTML = Object.entries(ROLES).map(([k, r]) => `<option value="${k}">${r.label}</option>`).join('');

/* ---------- 이력서 그리기 ---------- */

const link = (url, text) => (url && !state.sample ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text));
const box = (title, sub, body) => `<section><h3>${title}${sub ? `<small>${esc(sub)}</small>` : ''}</h3>${body}</section>`;
const empty = (text) => `<p class="in note">${text}</p>`;
const lost = (part, text) => (state.brief.missing?.includes(part) ? '이 칸은 지금 불러오지 못했어요. 잠시 뒤 다시 조회해 주세요.' : text);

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

function postingBox() {
  if (!state.sample && $('posting').value === samplePosting) return '';
  const { duties, needs, plus } = readPosting($('posting').value).sections;
  const list = [['주요업무', duties], ['자격요건', needs], ['우대사항', plus]].filter(([, l]) => l.length);
  return list.length ? box('공고에서 챙길 것', '', list.map(([t, l]) => `<div class="in"><b>${t}</b><ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')) : '';
}

function render() {
  const b = state.brief;
  if (!b) return;
  const role = $('role').value;
  const points = talkingPoints(b, role);
  const top = b.models[0], low = b.models.at(-1);
  const gap = b.models.length > 1 && top.rate > low.rate ? `<p class="in note">${esc(top.name)}에서 가장 자주(${top.trials}개 중 ${top.mentions}개), ${esc(low.name)}에서 가장 드물게(${low.trials}개 중 ${low.mentions}개) 나왔어요.</p>` : '';
  $('paper').hidden = false;
  $('paper').innerHTML = `
    <div class="top"><h2>이력서</h2>${state.sample ? '<div class="mark">가상<br>예시</div>' : ''}</div>
    <div class="who"><div class="photo" aria-hidden="true">${esc([...b.name].slice(0, 2).join(''))}</div><dl>
      <div><dt>회사</dt><dd class="big">${link(b.url, b.name)}</dd></div>
      <div><dt>분야</dt><dd>${b.categories.map((c) => link(c.url, c.name)).join(', ') || '없음'}</dd></div>
      <div><dt>모집 직무</dt><dd>${ROLES[role].label}</dd></div>
      ${b.website ? `<div><dt>홈페이지</dt><dd>${link(b.website, new URL(b.website).host)}</dd></div>` : ''}
    </dl></div>
    <p class="intro">${esc(headline(b))}</p>
    ${box('경력', '분야별 AI 추천 순위', b.career.map(careerRow).join('') || empty(lost('history', '아직 순위에 오른 기록이 없어요.')))}
    ${box('특기', '최근 4주, 이름이 나온 AI 답변 수', b.questions.slice(0, 6).map((q) => `<div class="row"><span>${link(q.url, q.text)}</span><b>${q.trials}개 중 ${q.mentions}개</b><div class="bar"><i style="width:${Math.min(100, q.rate * 100)}%"></i></div></div>`).join('') + gap || empty('이름이 나온 질문이 아직 없어요.'))}
    ${box('AI가 쓴 추천사', '', b.words.map((w) => `<blockquote>${esc(w.text)}<cite>${esc(w.model)}</cite></blockquote>`).join('') + (b.words.length ? `<p class="in note">“${link(b.wordsFrom?.url, b.wordsFrom?.text)}”에 대한 답변이에요. 틀린 내용일 수 있으니 면접에서 말하기 전에 확인하세요.</p>` : empty(lost('answers', '회사를 설명한 문장을 찾지 못했어요.'))))}
    <div class="cols">
      ${box('함께 불린 회사', '다음 지원 후보', b.rivals.map((r) => `<div class="row rival"><span><b>${esc(r.name)}</b><br><span class="note">같은 답변 ${r.answers}개</span></span>${state.sample ? '' : `<button type="button" data-id="${esc(r.id)}">이력서 보기</button>`}</div>`).join('') || empty(lost('graph', '함께 언급된 회사가 아직 없어요.')))}
      ${box('면접 전에 읽을 글', 'AI가 인용한 출처', (b.pages.length ? b.pages.map((p) => `<div class="row"><span>${link(p.url, p.title)}<br><span class="note">${esc(p.domain)}</span></span></div>`) : b.domains.map((d) => `<div class="row"><span>${esc(d.domain)}</span><span class="note">답변 ${d.answers}개</span></div>`)).join('') || empty('인용된 글이 아직 없어요.'))}
    </div>
    ${postingBox()}
    ${box('면접 소재', `${ROLES[role].label} 직무 기준`, points.map((p) => `<div class="point"><h4>${esc(p.title)}</h4><p>${esc(p.fact)}${p.url && !state.sample ? ` <a href="${esc(p.url)}" target="_blank" rel="noopener">데이터 보기</a>` : ''}</p><p class="note">${esc(p.say)}</p><label for="memo-${p.id}">내 답변 메모</label><textarea id="memo-${p.id}" data-memo="${p.id}" rows="2">${esc(store.get(`memo:${b.id}:${p.id}`))}</textarea></div>`).join('') + (points.length ? '<div class="end"><span class="note">메모는 이 브라우저에만 저장돼요.</span><button type="button" id="copy">면접 소재 복사</button></div>' : empty('소재로 쓸 데이터가 부족해요.')))}
    <p class="note" style="margin-top:16px">출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>${state.sample ? '의 데이터 모양만 본뜬 가상 예시. 숫자와 문장은 모두 지어냈어요.' : b.window?.to_week ? `, ${esc(b.window.to_week)} 주까지 최근 ${b.window.weeks}주` : ''}</p>`;
  drawCharts();
}

/* ---------- 조회 ---------- */

const say = (html) => { $('status').innerHTML = html; };
const busy = (on) => { $('go').disabled = on; };

async function call(path) {
  let res;
  try { res = await fetch(path); } catch { throw new Error('인터넷 연결을 확인하고 다시 해 주세요.'); }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.message ?? '문제가 생겼어요. 잠시 뒤 다시 해 주세요.');
  return body;
}

function showSample(note) {
  state.sample = true;
  state.brief = buildBrief(sampleRaw);
  say(`<p>${note}</p>`);
  render();
}

async function openCompany(id) {
  const run = ++state.run;
  busy(true);
  say('<p>이력서를 쓰고 있어요.</p>');
  try {
    const brief = await call(`/api/brief?id=${encodeURIComponent(id)}`);
    if (run !== state.run) return;
    Object.assign(state, { brief, sample: false });
    try { history.replaceState(null, '', `?c=${encodeURIComponent(id)}`); } catch { /* 주소를 바꿀 수 없는 곳에서도 결과는 보여준다 */ }
    say('');
    render();
    $('paper').scrollIntoView({ block: 'start' });
  } catch (e) { if (run === state.run) say(`<p>${esc(e.message)}</p>`); } finally { if (run === state.run) busy(false); }
}

async function find(name) {
  const run = ++state.run;
  busy(true);
  $('paper').hidden = true;
  say('<p>회사를 찾고 있어요.</p>');
  try {
    const { companies } = await call(`/api/search?q=${encodeURIComponent(name)}`);
    if (run !== state.run) return;
    busy(false);
    const sure = companies.filter((c) => c.sure);
    if (sure.length === 1) return openCompany(sure[0].id);
    if (!companies.length) return say(`<p>GenRank에 “${esc(name)}” 기록이 없어요. 앱이나 브랜드 이름, 또는 홈페이지 주소(예: samsung.com)로 찾아보세요. 기업 간 거래만 하는 회사나 작은 회사는 기록이 없을 수 있어요.</p>`);
    say(`<p>${sure.length ? '어느 곳인가요?' : '이름이 꼭 맞는 곳은 없어요. 혹시 이 중에 있나요?'} 없으면 홈페이지 주소로 찾아보세요.</p><div class="chips">${companies.map((c) => `<button type="button" data-id="${esc(c.id)}">${esc(c.name)}<small>${esc(c.categories.join(', '))}</small><small>AI 답변 ${c.answers}개</small></button>`).join('')}</div>`);
  } catch (e) { if (run === state.run) { busy(false); say(`<p>${esc(e.message)}</p>`); } }
}

/* ---------- 입력 ---------- */

function readInput() {
  const found = readPosting($('posting').value);
  if (found.companies[0]) $('company').value = found.companies[0];
  $('role').value = found.role;
  $('names').hidden = found.companies.length < 2;
  $('names').innerHTML = `<span>공고에서 찾은 이름</span>${found.companies.map((n) => `<button type="button" data-name="${esc(n)}">${esc(n)}</button>`).join('')}`;
}

$('posting').addEventListener('input', () => { store.set('posting', $('posting').value); readInput(); });
$('role').addEventListener('change', render);
$('names').addEventListener('click', (e) => { const n = e.target.closest('[data-name]')?.dataset.name; if (n) $('company').value = n; });
$('ask').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('company').value.trim();
  if (name.length < 2) { say('<p>회사 이름을 두 글자 이상 적어 주세요.</p>'); return $('company').focus(); }
  if (name === '샘플페이') { showSample('가상 회사로 만든 예시예요.'); return $('paper').scrollIntoView({ block: 'start' }); }
  if (state.live) return find(name);
  $('paper').hidden = true;
  say(`<p>“${esc(name)}”의 실제 기록은 아직 볼 수 없어요. 지금은 예시 화면이라 가상 회사 “샘플페이”만 열려요.</p><button type="button" id="sample">예시 보기</button>`);
});
document.addEventListener('click', async (e) => {
  const company = e.target.closest('[data-id]');
  if (company) return openCompany(company.dataset.id);
  if (e.target.id === 'sample') { $('posting').value = samplePosting; readInput(); return showSample('가상 회사로 만든 예시예요.'); }
  if (e.target.id === 'copy') {
    const text = talkingPoints(state.brief, $('role').value).map((p) => `${p.title}\n- 사실: ${p.fact}\n- 준비: ${p.say}\n- 내 답변: ${$(`memo-${p.id}`).value}`).join('\n\n');
    try { await navigator.clipboard.writeText(`${state.brief.name} 면접 소재${state.sample ? ' (가상 예시)' : ''}\n\n${text}\n\n출처: GenRank.com`); e.target.textContent = '복사했어요'; } catch { e.target.textContent = '복사하지 못했어요'; }
  }
});
$('paper').addEventListener('input', (e) => { const id = e.target.dataset.memo; if (id) store.set(`memo:${state.brief.id}:${id}`, e.target.value); });
const ro = new ResizeObserver(() => state.brief && !$('paper').hidden && drawCharts());
ro.observe($('paper'));

$('posting').value = store.get('posting') || samplePosting;
readInput();
showSample('아래는 가상 회사로 만든 예시예요.');
busy(true);
call('/api/status').then((s) => {
  state.live = s.live;
  busy(false);
  const shared = new URLSearchParams(location.search).get('c');
  if (s.live && shared) return openCompany(shared);
  if (s.live) say('<p>아래는 가상 회사로 만든 예시예요. 공고를 붙여넣거나 회사 이름을 바꾸면 실제 데이터로 써 드려요.</p>');
}).catch((e) => { busy(false); say(`<p>${esc(e.message)}</p>`); });
