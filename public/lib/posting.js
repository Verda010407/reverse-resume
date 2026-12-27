// 채용공고 글에서 회사 이름, 직무, 요건을 뽑는다. 브라우저 안에서만 실행되고 공고 원문은 서버로 보내지 않는다.

export const ROLES = {
  marketing: { label: '마케팅', words: ['마케팅', '마케터', '브랜딩', '퍼포먼스', '콘텐츠', 'CRM', '캠페인', '광고', 'SNS', '홍보', 'PR'] },
  product: { label: '기획·PM', words: ['서비스 기획', '기획자', 'PM', 'PO', '프로덕트 매니저', '프로덕트 오너', '로드맵', '요구사항', '백로그'] },
  dev: { label: '개발', words: ['개발자', '백엔드', '프론트엔드', '엔지니어', 'Java', 'Kotlin', 'Spring', 'React', 'TypeScript', 'Python', 'iOS', 'Android', 'AWS', 'API'] },
  data: { label: '데이터', words: ['데이터 분석', '데이터 엔지니어', '데이터 사이언', '분석가', 'SQL', '머신러닝', 'A/B', '통계', '대시보드', '지표'] },
  design: { label: '디자인', words: ['디자이너', '디자인', 'UX', 'UI', 'Figma', '피그마', '프로토타입', '사용성'] },
  sales: { label: '영업', words: ['영업', '세일즈', '제휴', '거래처', '매출', '고객사', 'B2B', '계약'] },
  general: { label: '공통', words: [] },
};

const clean = (s) => s.replace(/\(주\)|㈜|주식회사|\(유\)|유한회사/g, ' ').replace(/^[\s"'“”‘’[\]【】<>:|·\-–]+|[\s"'“”‘’[\]【】<>:|·,.\-–]+$/g, '').replace(/\s+/g, ' ');
const NOT_NAME = /^(우리|저희|회사|당사|본사|상시|신입|경력|정규직|계약직|인턴|수시|공개|긴급|대규모|채용|모집|서류|공고|전형|직원|지원자|\d+년?.*|20\d\d.*|상반기|하반기)$/;

const JOB = /(마케터|개발자|기획자|디자이너|엔지니어|매니저|분석가|담당자|영업|인턴|직무|부문)$/;

export function findCompanies(text) {
  const found = new Map();
  const add = (raw, score) => {
    const name = clean(raw ?? '');
    if (name.length < 2 || name.length > 30 || NOT_NAME.test(name)) return;
    found.set(name, (found.get(name) ?? 0) + score);
  };
  const name = '[가-힣A-Za-z0-9&.\\-]{2,20}';
  const rules = [
    [/^\s*(?:회사명|기업명|회사|기업)\s*[:：|]\s*(.+)$/gm, 10],
    [new RegExp(`(?:\\(주\\)|㈜|주식회사)\\s*(${name})`, 'g'), 6],
    [new RegExp(`(${name})\\s*(?:\\(주\\)|㈜|주식회사)`, 'g'), 6],
    [/^\s*[[【]\s*([^\]】\n]{2,25})\s*[\]】]/gm, 4],
    [new RegExp(`(${name})(?:에서|와|과)\\s*함께\\s*(?:할|성장|일)`, 'g'), 3],
    [new RegExp(`^\\s*(${name})(?:은|는)\\s`, 'gm'), 2],
[new RegExp(`(${name})(?:[ \\t]+(?:20\\d\\d년?|상반기|하반기|신입|경력|공개|수시|정규직|인턴)){0,4}[ \\t]+(?:채용|모집)`, 'g'), 2],
  ];
  for (const [re, score] of rules) for (const m of text.matchAll(re)) add(m[1], score);
  // 공고 섹션 제목이 회사 이름으로 잡히는 경우를 뺀다.
  for (const key of found.keys()) if (sectionOf(key) || JOB.test(key)) found.delete(key);
  return [...found].sort((a, b) => b[1] - a[1]).map(([n]) => n).slice(0, 3);
}

export function findRole(text) {
  const lower = text.toLowerCase();
  const head = lower.slice(0, 120);
  let best = ['general', 0];
  for (const [key, { words }] of Object.entries(ROLES)) {
    let score = 0;
    for (const w of words) {
      const word = w.toLowerCase();
      // 영문 약어는 다른 단어의 일부로 잡히지 않게 한다 (PR ⊂ Spring).
      const re = /^[a-z/]+$/.test(word) ? new RegExp(`(?<![a-z])${word}(?![a-z])`, 'g') : new RegExp(word, 'g');
      score += Math.min(3, (lower.match(re) ?? []).length) + (head.match(re) ? 3 : 0);
    }
    if (score > best[1]) best = [key, score];
  }
  return best[0];
}

const SECTIONS = [
  ['duties', /주요\s*업무|담당\s*업무|하는\s*일|합류하면|업무\s*내용/],
  ['needs', /자격\s*요건|지원\s*자격|필수\s*(요건|사항)|이런\s*분을?/],
  ['plus', /우대\s*(사항|조건)|이런\s*경험|있으면\s*좋/],
  ['skip', /복리\s*후생|혜택|전형\s*(절차|방법)|채용\s*절차|근무\s*(조건|지|환경)|접수|회사\s*소개|기타|유의\s*사항/],
];
function sectionOf(line) {
  const bare = line.replace(/[[\]【】#*■▶●:：\s]+/g, ' ').trim();
  if (bare.length > 24) return null;
  return SECTIONS.find(([, re]) => re.test(bare))?.[0] ?? null;
}

export function findSections(text) {
  const out = { duties: [], needs: [], plus: [] };
  let now = null;
  for (const raw of text.split(/\r?\n/)) {
    const section = sectionOf(raw);
    if (section) { now = section; continue; }
    const line = raw.replace(/^[\s\-–•·*▪◦✓○●\d.)]+/, '').trim();
    if (now && now !== 'skip' && line.length > 3 && out[now].length < 5) out[now].push(line.slice(0, 140));
  }
  return out;
}

export function readPosting(text) {
  return { companies: findCompanies(text), role: findRole(text), sections: findSections(text) };
}
