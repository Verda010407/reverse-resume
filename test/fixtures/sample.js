// 화면을 보여주기 위해 지어낸 예시. 실제 회사도, 실제 GenRank 측정값도 아니다. 모양만 API v2와 같다.
const AIS = ['가', '나', '다', '라'].map((n, i) => ({ model_id: `sample/ai-${i + 1}`, name: `예시 AI ${n}` }));
const question = (slug, text, counts) => ({ slug, text, status: 'active', models: AIS.map((m, i) => ({ model_id: m.model_id, trials: 4, mentions: counts[i] })) });
const cat = (key, name_ko) => ({ key, name_ko });
const week = (i) => new Date(Date.UTC(2026, 8, 27 + i * 7)).toISOString().slice(0, 10);
const points = (ranks, total) => ranks.map((rank, i) => ({ week_start: week(i), methodology_version: '7.0', rank, total }));
const ID = 'sample-pay';

export const samplePosting = `[샘플페이] 2027 상반기 브랜드 마케터 채용

샘플페이는 누구나 쉽게 쓰는 간편결제 서비스를 만듭니다.

주요업무
- 신규 고객 대상 캠페인 기획과 운영
- SNS 콘텐츠 제작 및 성과 분석
- 제휴 브랜드와 공동 프로모션 진행

자격요건
- 마케팅 프로젝트 경험이 있는 분
- 숫자로 결과를 설명할 수 있는 분

우대사항
- 금융 또는 커머스 서비스에 관심이 많은 분`;

export const sampleRaw = {
  detail: {
    entity: { id: ID, slug: ID, name: '샘플페이', aliases: ['SamplePay'], website: null, description: null, categories: [cat('services-financial-payments', '결제 서비스'), cat('software-ecommerce', '이커머스 및 쇼핑')] },
    questions: [
      question('s1', '대학생이 쓰기 좋은 간편결제 추천', [4, 3, 4, 2]),
      question('s2', '친구끼리 정산하기 편한 앱', [3, 3, 2, 2]),
      question('s3', '온라인 쇼핑 적립이 많은 결제 서비스', [2, 1, 2, 1]),
      question('s4', '해외여행 갈 때 쓸 결제 앱', [0, 1, 1, 0]),
    ],
  },
  history: { categories: [
    { category: cat('services-financial-payments', '결제 서비스'), points: points([14, 13, 13, 11, 12, 9, 9, 8, 6, 7, 6, 5, 5], 86) },
    { category: cat('software-ecommerce', '이커머스 및 쇼핑'), points: points([31, 30, 33, 32, 34, 35, 34, 36, 36, 38, 37, 37, 39], 142) },
  ] },
  graph: {
    window: { to_week: week(12), weeks: 4 },
    co_mentions: [['예시뱅크', 27, 4], ['가나페이', 22, 3], ['보기카드', 15, 3], ['다라머니', 9, 2]].map(([name, answers, questions], i) => ({ id: `sample-${i}`, slug: `sample-${i}`, name, answers, questions })),
    sources: [['news.example', 12], ['blog.example', 9], ['community.example', 5]].map(([domain, answers]) => ({ domain, answers })),
  },
  answers: {
    question: { slug: 's1', text: '대학생이 쓰기 좋은 간편결제 추천' },
    models: AIS,
    responses: [
      '샘플페이는 가입 절차가 짧고 소액 결제 혜택이 많아 대학생이 시작하기 좋습니다.',
      '친구와 돈을 나눠 낼 일이 많다면 샘플페이의 정산 기능이 편리합니다.',
      '샘플페이는 학교 주변 가맹점 할인이 강점이지만, 해외 결제 지원은 아쉽습니다.',
    ].map((response_text, i) => ({
      model_id: AIS[i].model_id, status: 'ok', response_text, entities: [{ id: ID }],
      citations: [{ url: 'https://news.example/pay', domain: 'news.example', title: '간편결제 5곳 혜택 비교 (예시 기사)' }, ...(i ? [{ url: 'https://blog.example/student', domain: 'blog.example', title: '대학생 결제 앱 한 달 사용기 (예시 글)' }] : [])],
    })),
  },
};
