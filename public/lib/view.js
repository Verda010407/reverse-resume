// 서버가 첫 HTML을 만들 때와 브라우저가 붙여넣은 공고를 보여 줄 때 함께 쓰는 조각들.
import { ROLES } from './posting.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** 문장이 줄 중간에서 갈라지지 않도록 문장마다 줄을 바꾼다. */
export const lines = (text) => String(text).split(/(?<=[.!?”])\s+(?=\S)/).map((s) => `<span class="s">${esc(s)}</span>`).join(' ');
export const day = (d) => (d ? `${d.slice(0, 4)}년 ${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일` : '');
export const md = (d) => (d ? `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일` : '');
export const out = (url, text, cls = '') => (url ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text));
export const companyPath = (name) => `/company/${encodeURIComponent(name)}`;
export const jobPath = (name, id) => `${companyPath(name)}/job/${id}`;
export const box = (title, sub, body, attrs = '') => `<section class="box"${attrs}><h2>${title}${sub ? ` <small>${sub}</small>` : ''}</h2>${body}</section>`;
export const roleName = (role) => (ROLES[role] ?? ROLES.general).label;

/** 답을 적는 칸. 적은 글은 브라우저에만 저장된다. */
export const memo = (id, label, hint) => `<label for="memo-${id}">${esc(label)}</label><textarea id="memo-${id}" data-memo="${id}" rows="3" placeholder="${esc(hint)}"></textarea>`;

/** 공고의 자격요건. 앞의 두 줄은 바로 답을 적게 한다. */
export function needsBox(job) {
  if (!job) return '';
  const needs = job.needs ?? [];
  const list = (title, items) => (items?.length ? `<div class="in"><h3>${title}</h3><ul>${items.map((x) => `<li>${lines(x)}</li>`).join('')}</ul></div>` : '');
  // 학력처럼 사실만 확인하는 요건은 빼고, 경험으로 답할 요건 두 개를 고른다
  const pick = needs.map((x, i) => [x, i]).filter(([x]) => !/학사|석사|학위|학력|졸업/.test(x)).slice(0, 2);
  const picked = new Set(pick.map(([, i]) => i));
  const ask = pick.map(([x, i]) => `<div class="point"><h3>${lines(x)}</h3>${memo(`need-${job.id ?? 'pasted'}-${i}`, '이 요건에 맞는 내 경험', '언제, 무엇을 했고, 결과가 어땠는지')}</div>`).join('');
  const body = list('하는 일', job.duties) + (ask ? `<div class="in tight"><h3>자격요건마다 내 경험 짝짓기</h3></div>${ask}` : '') + list('그 밖의 자격요건', needs.filter((_, i) => !picked.has(i))) + list('우대사항', job.plus);
  return body ? box('공고에 답하기', '공고의 앞부분만 옮겼어요', body, ' id="needs"') : '';
}

export const TIPS = [
  [/서류|application|resume/i, '아래 자격요건마다 내 경험을 한 줄씩 짝지어 이력서 앞쪽에 쓰세요.'],
  [/과제|테스트|코딩|실기|test/i, '마감 시간과 제출 형식을 먼저 확인하고, 풀이 과정을 설명할 수 있게 남겨 두세요.'],
  [/전화|화상|스크리닝|phone|screen/i, '1분 자기소개와 지원 이유를 소리 내어 연습하세요.'],
  [/역량|컬[처쳐]|문화|focus|leadership|임원/i, '협업, 갈등, 실패 경험을 하나씩 상황과 결과로 정리하세요.'],
  [/레퍼런스|평판|reference/i, '함께 일한 사람에게 미리 연락해 동의를 받아 두세요.'],
  [/처우|offer/i, '희망 연봉과 입사할 수 있는 날짜를 정해 두세요.'],
  [/직무|job fit|면접|인터뷰|interview/i, '도장을 찍은 줄마다 내 답변을 적고, 대표 경험을 깊게 설명할 준비를 하세요.'],
];

/* ---------- 회사에 보내는 통지서 ---------- */

export const VERDICTS = {
  pass: { label: '합격', title: '서류 합격 통지서', body: ['귀사의 이력서를 심사한 결과, 저의 서류 전형에 합격하셨음을 알려 드립니다.', '면접에서 뵙겠습니다.'] },
  hold: { label: '보류', title: '서류 보류 통지서', body: ['귀사의 이력서를 심사한 결과, 결정을 잠시 미루게 되었음을 알려 드립니다.', '아래 질문의 답을 듣고 다시 정하겠습니다.'] },
  fail: { label: '불합격', title: '서류 불합격 통지서', body: ['귀사의 이력서를 신중히 검토하였으나, 아쉽게도 이번에는 함께하지 못하게 되었습니다.', '귀한 시간을 내어 지원해 주셔서 감사합니다.'] },
};
export const noticePath = (name, verdict, marks = {}) => {
  const ids = (m) => Object.keys(marks).filter((k) => marks[k] === m).join('.');
  const q = [['ok', ids('ok')], ['ask', ids('ask')]].filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('&');
  return `${companyPath(name)}/notice/${verdict}${q ? `?${q}` : ''}`;
};
/** 도장. 테두리와 글자의 번짐은 화면마다 하나 있는 #ink 필터가 만든다. */
export const seal = (text, cls = '') => `<span class="seal ${cls}" aria-hidden="true"><span>${text}</span></span>`;
/** 통지서 한 장. 첫 HTML과 브라우저가 같은 틀을 쓴다. oks, asks: 도장 찍은 줄의 글. */
export function noticeHtml({ name, verdict, oks, asks, date }) {
  const v = VERDICTS[verdict];
  const list = (title, items) => (items.length ? `<h3>${title}</h3><ol>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : '');
  return `<h2>${v.title}</h2><p class="to">${esc(name)} 채용 담당자 귀하</p>${v.body.map((x) => `<p>${x}</p>`).join('')}${list('인정한 점', oks)}${list('답을 듣고 싶은 질문', asks)}<p class="sign">${date ? `${day(date)}<br>` : ''}지원자 드림</p>${seal(v.label, `big ${verdict}`)}`;
}
