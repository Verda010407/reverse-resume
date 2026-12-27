// 자료 하나만 봐서는 보이지 않는 사실을 찾는다.
// 채용공고와 GenRank 기록을 겹치거나, 여러 회사의 기록을 서로 견주어 규칙으로만 찾고 근거를 함께 돌려준다.
import { josa } from '../public/lib/brief.js';

const THEMES = [
  ['광고', /광고|\bads?\b/i], ['보험', /보험/], ['대출', /대출|여신/], ['카드', /카드/], ['투자', /투자|증권|주식/],
  ['결제', /결제|페이먼츠|payment/i], ['물류', /물류|배송|풀필|fulfil|logistic/i], ['배달', /배달|이츠|\beats\b/i],
  ['패션', /패션|의류|fashion/i], ['뷰티', /뷰티|화장품|beauty/i], ['해외 사업', /글로벌|해외|대만|global|taiwan/i],
  ['영상', /영상|스트리밍|쿠팡플레이|coupang play/i], ['부동산', /부동산/], ['중고차', /중고차|자동차/],
  ['구인', /알바|구인|일자리/], ['신선식품', /신선|식품|장보기|fresh/i], ['사업자', /사업자|소상공인|사장님|가맹/],
];
const text = (j) => `${j.title} ${j.duties.join(' ')}`;
const named = (b) => b.questions.filter((q) => q.mentions > 0);

/** 회사는 뽑는데 AI는 아직 그 일로 부르지 않는 분야. */
export function hiringGap(b, jobs) {
  if (!jobs?.open.length || !named(b).length) return null;
  const asked = named(b);
  const best = THEMES.map(([name, re]) => {
    const hits = jobs.open.filter((j) => re.test(text(j)));
    const known = asked.filter((q) => re.test(q.text));
    return { name, hits: hits.sort((x, y) => re.test(y.title) - re.test(x.title)), known, score: hits.length / jobs.open.length - 4 * (known.length / asked.length) };
  }).filter((t) => t.hits.length >= 5 && t.hits.length / jobs.open.length > 0.05 && t.known.length / asked.length < 0.03).sort((x, y) => y.score - x.score)[0];
  if (!best || best.score <= 0) return null;
  const { name, hits, known } = best;
  return {
    kind: 'gap', theme: name,
title: `${b.name} 공고의 ${Math.round(hits.length / jobs.open.length * 100)}%에 ${josa(name, '이', '가')} 나오는데, AI는 ${name} 질문에 ${josa(b.name, '을', '를')} ${known.length ? '거의 ' : ''}떠올리지 않아요.`,
    fact: `진행 중인 공고 ${jobs.open.length}개 가운데 ${hits.length}개에 ${josa(name, '이', '가')} 나와요. ${josa(b.name, '이', '가')} 나온 AI 질문 ${asked.length}개 가운데 ${name} 질문은 ${known.length}개예요.`,
    use: `“${josa(name, '을', '를')} 지금 키우는 이유가 무엇인가요?”라고 되물어 보세요. 아직 밖에 덜 알려진 일일 수 있어요.`,
    jobs: hits.slice(0, 2).map((j) => ({ id: j.id, title: j.title })),
    links: [{ text: `${b.name} 기록`, url: b.url }, ...known.slice(0, 1).map((q) => ({ text: q.text, url: q.url }))],
    size: hits.length / jobs.open.length + 1,
  };
}

/** A 옆에는 B가 가장 자주 나오지만, B 옆에서 A는 한참 뒤인 관계. */
export function oneWay(b, byId) {
  const first = b.rivals[0];
  const other = first && byId.get(first.id);
  if (!other || first.answers < 8 || other.rivals.length < 5) return null;
  const at = other.rivals.findIndex((r) => r.id === b.id);
  if (at >= 0 && at < 4) return null;
  const top = other.rivals[0];
  return {
    kind: 'oneway',
    title: `${b.name} 옆에는 ${josa(first.name, '이', '가')} 가장 자주 나오지만, ${first.name} 옆자리는 ${top.name}의 것이에요.`,
    fact: `${josa(b.name, '과', '와')} ${josa(first.name, '은', '는')} 같은 AI 답변 ${first.answers}개에 함께 나왔어요. 그런데 ${josa(first.name, '과', '와')} 함께 나온 회사를 세면 ${josa(b.name, '은', '는')} ${at < 0 ? `상위 ${other.rivals.length}곳에 없어요` : `${at + 1}번째예요`}.`,
    use: `경쟁사를 묻는 질문에 ${first.name}만 답하면 부족해요. ${josa(b.name, '이', '가')} ${josa(first.name, '과', '와')} 다른 점을 먼저 말해 보세요.`,
    jobs: [], links: [{ text: `${b.name} 기록`, url: b.url }, { text: `${first.name} 기록`, url: other.url }],
    size: (at < 0 ? 0.7 : 0.4) + Math.min(first.answers, 60) / 200,
  };
}

const short = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;

/** 같은 분야에서 뒤에 있던 회사가 앞선 순간. 두 회사의 순위 기록을 겹쳐야 보인다. */
export function overtake(b, byId) {
  let best = null;
  for (const mine of b.career.filter((c) => !c.key.startsWith('orgs-'))) for (const other of byId.values()) {
    // 답변에 함께 나온 적이 있는 회사끼리만 견준다.
    if (other.id === b.id || !(b.rivals.some((r) => r.id === other.id) || other.rivals.some((r) => r.id === b.id))) continue;
    const theirs = other.career.find((c) => c.key === mine.key);
    if (!theirs) continue;
    const rank = new Map(theirs.points.map((p) => [p.week, p.rank]));
    const both = mine.points.filter((p) => rank.has(p.week)).map((p) => ({ week: p.week, a: p.rank, b: rank.get(p.week) }));
    const now = both.at(-1);
    if (both.length < 4 || now.week !== b.week || now.a >= now.b || now.a > 30) continue;
    // 지금까지 이어진 앞선 기간의 시작을 찾는다.
    let i = both.length - 1;
    while (i > 0 && both[i - 1].a < both[i - 1].b) i--;
    if (i === 0) continue;
    const was = both.slice(0, i).reduce((x, y) => (y.a - y.b > x.a - x.b ? y : x));
    const size = (was.a - was.b) + (now.b - now.a);
    if (was.a - was.b < 2 || now.b - now.a < 2) continue;
    const score = size / Math.sqrt(now.a + 2);
    if (!best || score > best.score) best = { score, mine, other, was, now, since: both[i].week };
  }
  if (!best) return null;
  const { mine, other, was, now, since, score } = best;
  return {
    kind: 'overtake',
    title: `${josa(b.name, '이', '가')} ${mine.name} 분야에서 ${josa(other.name, '을', '를')} 앞질렀어요.`,
    fact: `${short(was.week)} 주에는 ${b.name} ${was.a}위, ${other.name} ${was.b}위였어요. ${short(since)} 주에 순서가 바뀌었고, 지금은 ${b.name} ${now.a}위, ${other.name} ${now.b}위예요.`,
    use: `“최근 ${mine.name} 분야에서 무엇이 달라졌나요?”라고 물어보세요. 순위가 바뀐 이유는 이 기록만으로 알 수 없어요.`,
    jobs: [], links: [{ text: `${mine.name} 순위`, url: mine.url }, { text: `${b.name} 기록`, url: b.url }, { text: `${other.name} 기록`, url: other.url }],
    size: Math.min(score / 10, 0.95), pair: [b.id, other.id].sort().join(),
  };
}

export function findsOf(b, byId, jobs) {
  return [hiringGap(b, jobs), overtake(b, byId), oneWay(b, byId)].filter(Boolean).map((f) => ({ ...f, company: b.name, id: b.id, week: b.week }));
}

/** 첫 화면에 둘 발견. 종류와 회사가 겹치지 않게 고른다. */
export function topFinds(briefs, jobsById, limit = 6) {
  const byId = new Map(briefs.map((b) => [b.id, b]));
  const all = briefs.flatMap((b) => findsOf(b, byId, jobsById.get(b.id))).sort((x, y) => y.size - x.size);
  const out = [], companies = new Set(), kinds = {}, rivals = new Set();
  for (const f of all) {
    const rival = f.links.at(-1).url;
    if (companies.has(f.id) || rivals.has(rival) || (kinds[f.kind] ?? 0) >= Math.ceil(limit / 3)) continue;
    out.push(f); companies.add(f.id); rivals.add(rival); kinds[f.kind] = (kinds[f.kind] ?? 0) + 1;
    if (out.length === limit) break;
  }
  return out;
}

/** 지난주와 견주어 순위가 크게 바뀐 회사. */
export function weeklyMoves(briefs, limit = 5) {
  return briefs.flatMap((b) => b.career.filter((c) => !c.key.startsWith('orgs-')).map((c) => {
    const [before, now] = c.points.slice(-2);
    if (!now || now.week !== b.week || now.rank > 40) return null;
    return { company: b.name, category: c.name, url: c.url, from: before.rank, to: now.rank, week: now.week, before: before.week, score: Math.abs(before.rank - now.rank) / Math.sqrt(Math.min(before.rank, now.rank) + 2) };
  }).filter((m) => m && m.from !== m.to).sort((x, y) => y.score - x.score).slice(0, 1)).sort((x, y) => y.score - x.score).slice(0, limit);
}
