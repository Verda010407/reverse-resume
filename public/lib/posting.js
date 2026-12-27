// 채용공고 글에서 회사 이름, 직무, 요건을 뽑는다. 브라우저 안에서만 실행되고 공고 원문은 서버로 보내지 않는다.

export const ROLES = {
  dev: { label: '개발', words: ['개발자', '백엔드', '프론트엔드', '엔지니어', 'engineer', 'developer', 'backend', 'frontend', 'software', 'sre', 'architect', 'java', 'kotlin', 'spring', 'react', 'typescript', 'python', 'ios', 'android', 'aws', 'api', '보안', 'security'] },
  data: { label: '데이터', words: ['데이터', '분석가', 'data', 'analyst', 'analytics', 'scientist', 'machine learning', 'sql', '머신러닝', 'a/b', '통계', '대시보드', '지표'] },
  product: { label: '기획·PM', words: ['서비스 기획', '기획자', '기획', 'pm', 'po', '프로덕트 매니저', '프로덕트 오너', 'product manager', 'product owner', 'program manager', 'tpm', 'md', 'product management', 'program management', 'brand management', '로드맵', '백로그'] },
  design: { label: '디자인', words: ['디자이너', '디자인', 'designer', 'design', 'ux', 'ui', 'figma', '피그마', '프로토타입', '사용성', 'illustrator', '스타일리스트'] },
  sales: { label: '영업·제휴', words: ['영업', '세일즈', 'sales', '제휴', '입점', '거래처', '매출', '고객사', 'b2b', 'account management', 'account manager', 'business development', '사업개발', '파트너십', '파트너사'] },
  marketing: { label: '마케팅', words: ['마케팅', '마케터', 'marketing', 'marketer', '브랜딩', '퍼포먼스', '콘텐츠', '에디터', 'crm', '캠페인', '광고', 'sns', '홍보', 'pr', '미디어 플래너', 'growth'] },
  logistics: { label: '물류·현장', words: ['물류센터', '물류', '설비', '배송캠프', '캠프', '운송', '차량', '안전관리자', '보건관리자', '안전보건', 'fulfillment', 'logistics'] },
  ops: { label: '운영·고객', words: ['운영', '상담', '고객 서비스', '고객센터', '카탈로그', '품질', 'operations', 'operation', '오퍼레이션', 'cs', 'cx', '검수'] },
  corp: { label: '경영지원', words: ['재무', '회계', '인사', '채용 담당', '리크루팅', 'recruiting', 'recruiter', 'hr', 'hrbp', '법무', '변호사', 'legal', 'counsel', '컴플라이언스', 'compliance', '세무', 'tax', 'finance', 'financial', 'accounting', 'fp&a', '비서', '통번역사', '구매', '총무', 'audit', 'privacy'] },
  finance: { label: '금융', words: ['여신', '수신', '보험설계', '자산운용', '금융상품'] },
  general: { label: '기타', words: [] },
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
      const re = /^[a-z0-9/& ]+$/.test(word) ? new RegExp(`(?<![a-z0-9])${word}(?![a-z0-9])`, 'g') : new RegExp(word, 'g');
      score += Math.min(3, (lower.match(re) ?? []).length) + (head.match(re) ? 3 : 0);
    }
    if (score > best[1]) best = [key, score];
  }
  return best[0];
}

const SECTIONS = [
  ['skip', /합류\s*여정|이력서는|동료를 위한|확인해\s*주세요|합류하게 될 팀|영입\s*(절차|프로세스)|복리\s*후생|혜택|전형\s*(절차|방법|안내)|채용\s*절차|근무\s*(조건|지|환경)|접수|회사\s*소개|팀\s*소개|소개해요|소개합니다|기타|유의\s*사항|참고|합류해요|성장을|개인정보|서류\s*반환|Recruitment|Hiring Process|Details|Privacy|About|Equal|Overview/i],
  ['plus', /우대\s*(사항|조건|요건)|이런\s*경험이?\s*있으면|있으면\s*(더\s*)?좋|이면\s*더\s*좋|있다면\s*(더\s*)?좋|Preferred|Nice to have/i],
  ['needs', /자격\s*요건|지원\s*자격|필수\s*(요건|사항)|이런\s*(분을?|분과|경험)|Basic Qualification|Requirements|^Qualifications/i],
  ['duties', /주요\s*업무|담당\s*업무|하는\s*일|일을\s*(해요|합니다)|합류하면|업무\s*내용|미션을|What You.?ll Do|What You Will Do|Responsibilities/i],
];
function sectionOf(line) {
  const bare = line.replace(/[[\]【】#*■▶●:：\s]+/g, ' ').trim();
  if (bare.length > 36) return null;
  return SECTIONS.find(([, re]) => re.test(bare))?.[0] ?? null;
}

export function findSections(text) {
  const out = { duties: [], needs: [], plus: [] };
  let now = null;
  for (const raw of text.split(/\r?\n/)) {
    const section = sectionOf(raw);
    if (section) { now = section; continue; }
    const line = raw.replace(/^[\s\-–•·*▪◦✓○●\d.)]+/, '').trim();
    if (now && now !== 'skip' && line.length > 3 && out[now].length < 5) out[now].push(line);
  }
  return out;
}

export function readPosting(text) {
  return { companies: findCompanies(text), role: findRole(text), sections: findSections(text) };
}
