// 회사가 이력서에 적을 말과, 다른 기록에서 확인한 사실을 짝짓는다.
// 회사의 말(say)은 기록 하나로 쓰고, 확인한 사실(check)은 다른 질문, 다른 회사, 다른 주의 기록에서 찾는다.
// 지원자는 둘을 견주어 도장을 찍는다. 인정한 말은 지원 동기(motive)가, 되물은 말은 면접 질문(ask)이 된다.
import { josa, trend } from '../public/lib/brief.js';
import { hiringGap, overtake } from './finds.js';

const short = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
const link = (text, url) => ({ text, url });

function strong(b) {
  const best = b.questions.find((q) => q.mentions > 0);
  if (!best) return null;
  // 가장 드문 질문은 회사와 상관없는 경우가 많다. 절반에 못 미치지만 가끔은 떠오르는 질문을 고른다.
  const weak = b.questions.find((q) => q.mentions > 1 && q.rate < best.rate / 2);
  const named = b.questions.filter((q) => q.mentions > 0).length;
  return {
    id: 'strong', say: `“${best.text}”라고 물으면 AI가 저를 ${best.trials}번 중 ${best.mentions}번 떠올립니다.`, proof: link(best.text, best.url),
    check: weak ? `“${weak.text}”라고 물으면 ${weak.trials}번 중 ${weak.mentions}번으로 줄어요.` : named > 1 ? `이름이 나온 질문은 모두 ${named}개예요. 크게 뒤처지는 질문은 찾지 못했어요.` : '이름이 나온 질문은 이 하나뿐이에요. 다른 질문에서는 아직 떠오르지 않아요.',
    links: [link(weak ? weak.text : `${b.name} 기록`, weak ? weak.url : b.url)],
    ask: weak ? `“${weak.text}”라는 질문에서는 왜 덜 떠오른다고 보시나요?` : `“${best.text}”라는 질문에 이름이 오르는 이유는 무엇이라고 보시나요?`,
    motive: `“${best.text}”라는 질문에 이름이 떠오르는 회사라는 점`,
  };
}

function rival(b, byId) {
  const r = b.rivals[0];
  if (!r) return null;
  const other = byId.get(r.id), at = other ? other.rivals.findIndex((x) => x.id === b.id) : -1, top = other?.rivals[0];
  const near = `${josa(r.name, '과', '와')}`;
  return {
    id: 'rival', say: `저와 가장 자주 나란히 불리는 이름은 ${r.name}입니다. 같은 AI 답변 ${r.answers}개에 함께 나왔습니다.`, proof: link(`${b.name} 기록`, b.url),
    check: !other ? `${r.name}의 이력서는 목록에 없어서 한쪽 기록만 확인했어요. 두 곳이 꼭 경쟁하는 사이는 아닐 수 있어요.`
      : at === 0 ? `${r.name}의 기록에서도 ${josa(b.name, '이', '가')} 첫 번째예요. 서로 가장 가까운 사이예요.`
      : at > 0 ? `${r.name}의 기록에서는 ${josa(top.name, '이', '가')} 첫 번째이고, ${josa(b.name, '은', '는')} ${at + 1}번째예요.`
      : `정작 ${r.name}의 기록에서는 ${josa(top?.name ?? '다른 회사', '이', '가')} 첫 번째이고, ${josa(b.name, '은', '는')} 상위 ${other.rivals.length}곳에 없어요.`,
    links: [link(`${r.name} 기록`, other?.url ?? r.url)],
    ask: `${near} 다른 점을 한 가지만 꼽는다면 무엇인가요?`,
    motive: `${near} 같은 답변에 나란히 이름이 오른다는 점`,
  };
}

function hiring(b, jobs) {
  const g = hiringGap(b, jobs);
  if (!g) return null;
  return {
    id: 'hiring', say: `저는 지금 ${g.theme} 일을 할 사람을 찾습니다. 열린 공고 ${g.open}개 가운데 ${g.hits}개에 ${josa(g.theme, '이', '가')} 나옵니다.`, proof: null, jobs: g.jobs,
    check: `그런데 ${josa(b.name, '이', '가')} 나온 AI 질문 ${g.asked}개 가운데 ${g.theme} 질문은 ${g.known}개예요. 뽑는 만큼 알려지지는 않았어요.`,
    links: g.links, ask: `${josa(g.theme, '을', '를')} 지금 키우는 이유는 무엇인가요?`, motive: `${g.theme} 일을 맡을 사람을 많이 찾고 있다는 점`,
  };
}

function record(b, byId) {
  const o = overtake(b, byId);
  if (o) return {
    id: 'record', say: `저는 ${o.field} 분야 추천에서 ${josa(o.other, '을', '를')} 앞질렀습니다.`, proof: o.links[0],
    check: `${o.fact} 왜 바뀌었는지는 이 기록만으로 알 수 없어요.`, links: o.links.slice(1), ask: `최근 ${o.field} 분야에서 무엇이 달라졌나요?`, motive: `${o.field} 분야에서 ${josa(o.other, '을', '를')} 앞지른 점`,
  };
  const rows = b.career.map((c) => ({ c, t: trend(c) })).filter((x) => x.t);
  if (!rows.length) return null;
  const up = rows.toSorted((x, y) => y.t.moved - x.t.moved)[0], down = rows.toSorted((x, y) => x.t.moved - y.t.moved)[0];
  const { c, t } = up;
  const fell = down.c !== c && down.t.moved < 0 ? down : null;
  const how = t.moved > 0 ? '올랐습니다' : t.moved < 0 ? '내려왔습니다' : '그대로입니다';
  return {
    id: 'record', say: t.moved ? `${c.name} 분야 추천에서 ${short(t.from.week)} ${t.from.rank}위였는데, 지금은 ${t.to.rank}위로 ${how}.` : `${c.name} 분야 추천에서 ${short(t.from.week)}부터 지금까지 ${t.to.rank}위 ${how}.`, proof: link(`${c.name} 분야`, c.url),
    check: fell ? `같은 기간 ${fell.c.name} 분야에서는 ${fell.t.from.rank}위에서 ${fell.t.to.rank}위로 내려갔어요.` : `이 분야에서 셈한 이름은 모두 ${t.to.total}곳이에요.${t.moved < 0 ? '' : ' 다른 분야에서 내려간 기록은 찾지 못했어요.'}`,
    links: [fell ? link(`${fell.c.name} 분야`, fell.c.url) : link(`${b.name} 기록`, b.url)],
    ask: `최근 ${(fell ?? up).c.name} 분야에서 무엇이 달라졌나요?`, motive: `${c.name} 분야에서 ${t.moved > 0 ? '두 달 사이 순위가 오른' : '이름이 꾸준히 불린다는'} 점`,
  };
}

function words(b) {
  const w = b.words.toSorted((x, y) => x.text.length - y.text.length)[0];
  if (!w || !b.wordsFrom) return null;
  const sites = [...new Set(b.pages.map((p) => p.domain.replace(/^www\./, '')))].slice(0, 3);
  return {
    id: 'words', say: `AI는 저를 이렇게 소개합니다. “${w.text}”`, proof: link(b.wordsFrom.text, b.wordsFrom.url),
    check: `${josa(w.model, '이', '가')} 쓴 문장이에요. ${sites.length ? `같은 질문의 답변들이 인용한 글은 ${sites.join(', ')}에 있어요. ` : ''}틀린 내용일 수 있으니 원문을 확인하세요.`,
    links: b.pages.slice(0, 2).map((p) => link(p.title, p.url)), ask: 'AI가 소개하는 모습과 안에서 보는 모습은 어떻게 다른가요?', motive: 'AI가 소개한 모습이 제가 찾던 회사와 가깝다는 점',
  };
}

export const claimsOf = (b, byId, jobs) => [hiring(b, jobs), strong(b), rival(b, byId), record(b, byId), words(b)].filter(Boolean);
