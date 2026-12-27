import test from 'node:test';
import assert from 'node:assert/strict';
import { findCompanies, findRole, readPosting } from '../public/lib/posting.js';
import { samplePosting } from '../public/lib/sample.js';

test('예시 공고에서 회사, 직무, 요건을 읽는다', () => {
  const r = readPosting(samplePosting);
  assert.deepEqual(r.companies, ['샘플페이']);
  assert.equal(r.role, 'marketing');
  assert.equal(r.sections.duties.length, 3);
  assert.equal(r.sections.needs.length, 2);
  assert.equal(r.sections.plus.length, 1);
});
test('여러 표기에서 회사 이름을 찾는다', () => {
  assert.equal(findCompanies('회사명: (주)가나다랩\n백엔드 개발자')[0], '가나다랩');
  assert.equal(findCompanies('주식회사 라마바 에서 사람을 찾습니다')[0], '라마바');
  assert.equal(findCompanies('가나마켓에서 함께할 디자이너를 찾아요')[0], '가나마켓');
  assert.equal(findCompanies('가나은행 2027년 상반기 신입 채용')[0], '가나은행');
});
test('섹션 제목과 일반 단어는 회사 이름이 아니다', () => {
  assert.deepEqual(findCompanies('[주요업무]\n- 운영\n[자격요건]\n- 성실\n2027 상반기 채용'), []);
});
test('영문 약어가 다른 단어 안에 있으면 세지 않는다', () => {
  assert.equal(findRole('Spring 기반 서버 엔지니어'), 'dev');
  assert.equal(findRole('안녕하세요'), 'general');
});
