// GenRank API v2 응답을 "회사 이력서"로 바꾼다. 서버(실제 데이터)와 브라우저(예시)가 같이 쓴다.
// 모든 비율은 API가 준 횟수(mentions / trials)로 직접 계산한다.

export const GENRANK = 'https://www.genrank.com/ko-kr';
export const categoryUrl = (key) => `${GENRANK}/c/${encodeURIComponent(key)}`;
export const questionUrl = (slug) => `${GENRANK}/q/${encodeURIComponent(slug)}`;

export const entityUrl = (slug) => `${GENRANK}/e/${encodeURIComponent(slug)}`;

/** 받침에 맞는 조사를 붙인다. josa('토스', '은', '는') → '토스는' */
export function josa(word, withFinal, withoutFinal) {
  const last = word.trim().replace(/[)\]"'’”]+$/, '').at(-1) ?? '';
  const code = last.charCodeAt(0) - 0xac00;
  const final = code >= 0 && code < 11172 ? code % 28 !== 0 : !/\dcm$/i.test(word) && /[lmnr013678]/i.test(last);
  return word + (final ? withFinal : withoutFinal);
}

const short = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
const sum = (list, f) => list.reduce((n, x) => n + (f(x) ?? 0), 0);

function readQuestions(detail) {
  return (detail.questions ?? [])
    .filter((q) => q.status !== 'retired')
    .map((q) => {
      const models = q.models ?? [];
      const trials = sum(models, (m) => m.trials);
      const mentions = sum(models, (m) => m.mentions);
      return { slug: q.slug, text: q.text, url: questionUrl(q.slug), trials, mentions, rate: trials ? mentions / trials : 0, meanRank: q.mean_rank ?? null };
    })
    .filter((q) => q.trials > 0)
    .sort((a, b) => b.rate - a.rate || b.mentions - a.mentions || (a.meanRank ?? 99) - (b.meanRank ?? 99));
}

function readModels(detail, names) {
  const by = new Map();
  for (const q of detail.questions ?? []) {
    if (q.status === 'retired') continue;
    for (const m of q.models ?? []) {
      const row = by.get(m.model_id) ?? { name: names.get(m.model_id) ?? m.model_id.split('/').at(-1), trials: 0, mentions: 0 };
      row.trials += m.trials ?? 0;
      row.mentions += m.mentions ?? 0;
      by.set(m.model_id, row);
    }
  }
  return [...by.values()].filter((m) => m.trials).map((m) => ({ ...m, rate: m.mentions / m.trials })).sort((a, b) => b.rate - a.rate);
}

// 산정 방식의 주 버전이 다르면 순위를 비교할 수 없다. 단 4.x~7.x는 이어지는 것으로 본다 (API 문서).
function era(version) {
  const major = Number.parseInt(String(version ?? '').replace(/^v/i, ''), 10);
  return major >= 4 && major <= 7 ? 4 : major;
}

function readCareer(history) {
  return (history?.categories ?? []).map(({ category, points }) => {
    const sorted = [...(points ?? [])].sort((a, b) => a.week_start.localeCompare(b.week_start));
    const latest = era(sorted.at(-1)?.methodology_version);
    const usable = sorted
      .filter((p) => Number.isInteger(p.rank) && Object.is(era(p.methodology_version), latest))
      .map((p) => ({ week: p.week_start, rank: p.rank, total: p.total }));
    return { key: category.key, name: category.name_ko, url: categoryUrl(category.key), points: usable };
  }).filter((c) => c.points.length).slice(0, 3);
}

const plain = (s) => s.replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[\d+\]/g, '').replace(/[*_`#>|]+/g, '').replace(/^\s*(?:[-•·]|\d+[.)])\s*/, '').replace(/\s+/g, ' ').trim();

function readWords(answers, entity, names) {
  if (!answers) return [];
  const calls = [entity.name, ...(entity.aliases ?? [])].filter((n) => n.length > 1).map((n) => n.toLowerCase());
  const out = [];
  for (const r of answers.responses ?? []) {
    if (r.status !== 'ok' || !r.response_text || !(r.entities ?? []).some((e) => e.id === entity.id)) continue;
    const lines = r.response_text.split(/\n+|(?<=[.!?])\s+/).map(plain)
      .filter((s) => s.length >= entity.name.length + 12 && s.length <= 200 && calls.some((n) => s.toLowerCase().includes(n)));
    // 소제목이나 잘린 조각은 쓰지 않고, 끝맺은 문장만 쓴다.
    const line = lines.find((s) => /[다요죠][.!]?$/.test(s));
    const model = names.get(r.model_id) ?? r.model_id.split('/').at(-1);
    if (line && !out.some((w) => w.model === model)) out.push({ model, text: line });
  }
  return out.slice(0, 3);
}

function readPages(answers, entityId) {
  const pages = new Map();
  for (const r of answers?.responses ?? []) {
    if (!(r.entities ?? []).some((e) => e.id === entityId)) continue;
    const seen = new Set();
    for (const c of r.citations ?? []) {
      if (!/^https?:\/\//i.test(c.url ?? '') || seen.has(c.url)) continue;
      seen.add(c.url);
      const page = pages.get(c.url) ?? { url: c.url, domain: c.domain, title: c.title || c.domain, answers: 0 };
      page.answers += 1;
      pages.set(c.url, page);
    }
  }
  // 제목이 도메인뿐인 글은 뒤로 보낸다.
  const named = (p) => Number(!p.domain.endsWith(p.title));
  return [...pages.values()].sort((a, b) => named(b) - named(a) || b.answers - a.answers).slice(0, 5);
}

export function buildBrief({ detail, history, graph, answers }) {
  const { entity } = detail;
  const career = readCareer(history);
  const names = new Map((answers?.models ?? []).map((m) => [m.model_id, m.name]));
  return {
    id: entity.id,
    name: entity.name,
    url: entityUrl(entity.slug),
    website: /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(entity.site?.host ?? '') ? `https://${entity.site.host}` : null,
    description: entity.description ?? null,
    // API의 분야 목록은 중요한 순서가 아니어서, 순위가 높은 분야를 먼저 쓴다.
    categories: career.length ? career.map(({ key, name, url }) => ({ key, name, url })) : (entity.categories ?? []).slice(0, 3).map((c) => ({ key: c.key, name: c.name_ko, url: categoryUrl(c.key) })),
    week: detail.meta?.week_start ?? graph?.window?.to_week ?? null,
    window: graph?.window ?? null,
    questions: readQuestions(detail),
    models: readModels(detail, names),
    career,
    rivals: (graph?.co_mentions ?? []).slice(0, 10).map(({ id, slug, name, answers: a, questions: q }) => ({ id, name, url: slug ? entityUrl(slug) : null, answers: a, questions: q })),
    peers: (detail.peers ?? []).slice(0, 10).map(({ id, slug, name, category_key: key, rank }) => ({ id, name, url: entityUrl(slug), key, rank })),
    domains: (graph?.sources ?? []).slice(0, 10).map(({ domain, type, answers: a, questions: q }) => ({ domain, type, answers: a, questions: q })),
    words: readWords(answers, entity, names),
    wordsFrom: answers?.question ? { text: answers.question.text, url: questionUrl(answers.question.slug) } : null,
    pages: readPages(answers, entity.id),
  };
}

export function headline(b) {
  const q = b.questions[0];
  if (!q || !q.mentions) return `${josa(b.name, '은', '는')} 최근 4주 AI 답변에 거의 나오지 않았어요.`;
  return `${josa(b.name, '은', '는')} “${q.text}”라는 질문에서 가장 자주 불려요.`;
}

export function trend(career) {
  const p = career?.points ?? [];
  if (p.length < 2) return null;
  const from = p[0], to = p.at(-1);
  return { from, to, moved: from.rank - to.rank };
}

const LENS = {
  marketing: { strong: '이 장면을 더 많은 사람에게 알릴 캠페인', gap: '이 질문을 하는 사람에게 닿을 콘텐츠', skill: '메시지를 정하고 반응을 확인한 경험' },
  product: { strong: '이 장면에서 사용자가 느끼는 가치', gap: '이 상황의 사용자가 막히는 지점', skill: '문제를 정의하고 우선순위를 정한 경험' },
  dev: { strong: '이 장면을 안정적으로 받쳐 주는 기능', gap: '이 상황에서 필요한 기능이나 속도', skill: '사용자 문제를 기술로 푼 경험' },
  data: { strong: '이 장면이 실제 사용으로 이어지는지 확인할 지표', gap: '이 상황의 사용자를 이해할 데이터', skill: '가설을 세우고 숫자로 확인한 경험' },
  design: { strong: '이 장면의 첫 화면에서 보여줄 것', gap: '이 상황의 사용자가 헷갈릴 화면', skill: '사용성을 관찰하고 고친 경험' },
  sales: { strong: '고객에게 먼저 꺼낼 강점', gap: '고객이 경쟁사를 고를 이유', skill: '상대의 필요를 듣고 제안을 바꾼 경험' },
  logistics: { strong: '이 장면을 현장에서 지키게 해 주는 기준', gap: '이 상황에서 현장이 놓치기 쉬운 부분', skill: '현장의 위험이나 지연을 줄인 경험' },
  ops: { strong: '이 장면에서 고객이 기대하는 운영 수준', gap: '이 상황의 고객이 불편을 겪는 지점', skill: '반복되는 문제를 찾아 줄인 경험' },
  corp: { strong: '이 강점을 뒷받침하는 조직과 기준', gap: '이 분야를 키울 때 살펴야 할 비용과 위험', skill: '원칙을 지키며 여러 부서와 조율한 경험' },
  finance: { strong: '고객이 이 장면에서 믿고 맡길 이유', gap: '이 상황의 고객에게 필요한 금융 상품', skill: '규정을 지키며 고객 문제를 푼 경험' },
  general: { strong: '이 회사가 지켜야 할 강점', gap: '이 회사가 더 잘할 수 있는 부분', skill: '비슷한 문제를 풀어 본 경험' },
};

/** 면접 소재. 각 항목은 데이터에서 나온 사실(fact)이 있을 때만 만든다. */
export function talkingPoints(b, role = 'general') {
  const lens = LENS[role] ?? LENS.general;
  const out = [];
  const best = b.questions.find((q) => q.mentions > 0);
  if (best) out.push({
    id: 'strong', title: '왜 이 회사인가요?', fact: `“${best.text}” 질문의 AI 답변 ${best.trials}개 중 ${best.mentions}개에 이름이 나왔어요.`, url: best.url,
    say: `${josa(lens.strong, '을', '를')} 한 가지 정하고, ${josa(lens.skill, '과', '와')} 이어 말해 보세요.`,
  });
  const rival = b.rivals[0];
  if (rival) out.push({
    id: 'rival', title: `${josa(rival.name, '과', '와')} 무엇이 다른가요?`, fact: `${josa(rival.name, '은', '는')} 최근 4주 동안 같은 AI 답변 ${rival.answers}개에 함께 나왔어요.`, url: null,
    say: `두 서비스를 직접 써 보고, 지원 직무의 눈으로 다른 점 하나를 준비하세요. 함께 나왔다고 해서 꼭 직접 경쟁하는 회사는 아니에요.`,
  });
  // 가장 드문 질문은 회사와 상관없는 경우가 많다. 가끔은 떠오르는, 절반에 못 미치는 질문을 고른다.
  const weak = b.questions.find((q) => best && q.mentions > 1 && q.rate < best.rate / 2);
  if (weak) out.push({
    id: 'gap', title: '입사하면 무엇을 해 보고 싶나요?', fact: `“${weak.text}” 질문에서는 답변 ${weak.trials}개 중 ${weak.mentions}개에만 나왔어요.`, url: weak.url,
    say: `${josa(lens.gap, '을', '를')} 제안으로 준비해 보세요. 회사가 일부러 힘을 덜 준 분야일 수도 있으니 단정하지는 마세요.`,
  });
  const moving = b.career.map((c) => ({ c, t: trend(c) })).filter((x) => x.t && x.t.moved !== 0).sort((x, y) => Math.abs(y.t.moved) - Math.abs(x.t.moved))[0];
  if (moving) {
    const { c, t } = moving;
    out.push({
      id: 'move', title: '면접관에게 되물을 질문', fact: `${c.name} 분야 AI 추천 순위가 ${t.from.rank}위에서 ${t.to.rank}위로 ${t.moved > 0 ? '올랐어요' : '내려갔어요'} (${short(t.from.week)}~${short(t.to.week)}).`, url: c.url,
      say: `“최근 ${c.name} 분야에서 ${t.moved > 0 ? '더 힘을 준 부분이' : '달라진 경쟁 상황이'} 있었나요?”라고 물어볼 수 있어요. 순위가 바뀐 이유는 이 데이터만으로 알 수 없어요.`,
    });
  }
  return out;
}
