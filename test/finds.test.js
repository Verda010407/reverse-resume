import test from 'node:test';
import assert from 'node:assert/strict';
import { hiringGap, oneWay, overtake } from '../server/finds.js';

const q = (text, mentions = 5) => ({ text, mentions, trials: 24, url: 'u' });
const base = (id, over = {}) => ({ id, name: id, url: `u/${id}`, week: '2026-12-27', questions: [], rivals: [], career: [], ...over });

test('공고에는 많은데 AI 질문에는 없는 일을 찾고, 숫자는 센 그대로 적는다', () => {
  const open = Array.from({ length: 10 }, (_, i) => ({ id: i, title: i < 6 ? '결제 개발자' : '디자이너', duties: [] }));
  const f = hiringGap(base('가나', { questions: [q('쇼핑 앱 추천'), q('싼 곳 어디'), q('결제 앱 추천', 0)] }), { open });
  assert.equal(f.theme, '결제'); assert.match(f.fact, /10개 가운데 6개/); assert.match(f.fact, /질문 2개 가운데 결제 질문은 0개/);
  assert.equal(hiringGap(base('가나', { questions: [q('결제 앱 추천')] }), { open }), null);
});
test('한쪽만 가까운 관계를 찾는다', () => {
  const rivals = ['다', '라', '마', '바', '사'].map((id) => ({ id, name: id, answers: 50 }));
  const a = base('가', { rivals: [{ id: '나', name: '나', answers: 20 }] });
  assert.match(oneWay(a, new Map([['나', base('나', { rivals })]])).fact, /상위 5곳에 없어요/);
  assert.equal(oneWay(a, new Map([['나', base('나', { rivals: [{ id: '가', name: '가', answers: 20 }, ...rivals] })]])), null);
});
test('순위가 뒤바뀐 주를 두 회사의 기록에서 찾는다', () => {
  const weeks = ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27'];
  const career = (ranks) => [{ key: 'k', name: '분야', url: 'c', points: weeks.map((week, i) => ({ week, rank: ranks[i] })) }];
  const b = base('나', { career: career([3, 4, 6, 7]) }), a = base('가', { career: career([9, 8, 4, 2]), rivals: [{ id: '나', name: '나' }] });
  const f = overtake(a, new Map([['나', b]]));
  assert.match(f.fact, /12월 20일 주에 순서가 바뀌었고, 지금은 가 2위, 나 7위/);
  assert.equal(overtake(b, new Map([['가', a]])), null);
});
