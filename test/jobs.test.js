import test from 'node:test';
import assert from 'node:assert/strict';
import { findSteps, toText } from '../scripts/posting-html.js';
import { grouped, initial } from '../public/lib/companies.js';

test('두 번 이스케이프된 공고를 줄 단위 글로 바꾼다', () => {
  assert.equal(toText('&lt;p&gt;하는 일&lt;/p&gt;&lt;li&gt;R&amp;amp;D  기획&lt;/li&gt;'), '하는 일\nR&D 기획');
});

test('전형 순서를 단계로 나누고, 없으면 비워 둔다', () => {
  assert.deepEqual(findSteps('안내\n서류전형 - 직무 인터뷰 – 최종 합격'), ['서류전형', '직무 인터뷰', '최종 합격']);
  assert.deepEqual(findSteps('서류를 내면 면접 일정을 알려 드려요.'), []);
});

test('회사를 ㄱ-ㅎ, A-Z, 0-9 순서로 묶는다', () => {
  assert.equal(initial('쿠팡'), 'ㅋ');
  assert.equal(initial('KT'), 'A-Z');
  assert.equal(initial('11번가'), '0-9');
  const keys = [...grouped()].map(([k]) => k);
  assert.deepEqual(keys, [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ', 'A-Z', '0-9'].filter((k) => keys.includes(k)));
});
