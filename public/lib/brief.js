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

/** 답변에 이어 쓰면 좋은 경험. 지원 직무마다 다르다. */
export const SKILL = {
  marketing: '메시지를 정하고 반응을 확인한 경험',
  product: '문제를 정의하고 우선순위를 정한 경험',
  dev: '사용자 문제를 기술로 푼 경험',
  data: '가설을 세우고 숫자로 확인한 경험',
  design: '사용성을 관찰하고 고친 경험',
  sales: '상대의 필요를 듣고 제안을 바꾼 경험',
  logistics: '현장의 위험이나 지연을 줄인 경험',
  ops: '반복되는 문제를 찾아 줄인 경험',
  corp: '원칙을 지키며 여러 부서와 조율한 경험',
  finance: '규정을 지키며 고객 문제를 푼 경험',
  general: '비슷한 문제를 풀어 본 경험',
};
