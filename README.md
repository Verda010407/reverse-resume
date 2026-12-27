# 거꾸로 이력서

채용공고를 붙여넣으면 지원할 회사의 이력서를 [GenRank.com](https://www.genrank.com/ko-kr) 데이터로 써 주는 웹 서비스입니다. 면접을 앞둔 지원자가 회사를 빠르게 파악하고 답변 소재를 준비할 때 씁니다.

| 이력서 칸 | 내용 | GenRank API v2 |
|---|---|---|
| 경력 | 분야별 AI 추천 순위 변화 | `/entities/{id}/history` |
| 특기 | 이름이 자주 나온 질문 | `/entities/{id}` |
| AI가 쓴 추천사, 읽을 글 | 답변 문장과 인용 출처 | `/questions/{slug}/results` |
| 함께 불린 회사 | 같은 답변에 나온 회사 | `/entities/{id}/graph` |
| 회사 찾기 | 이름 또는 홈페이지 주소 | `/entities/{id}`, `/entities/search` |
| 면접 소재 | 위 사실과 직무를 묶은 질문과 메모 | 규칙으로 작성, 생성형 AI 미사용 |

## 실행

Node.js 22 이상이 필요하고 설치할 패키지는 없습니다.

```sh
cp .env.example .env   # GENRANK_API_KEY에 https://www.genrank.com/api-key 에서 받은 키 입력
npm start              # http://localhost:3000
npm test
```

키가 없으면 가상 회사 예시만 열립니다.

## 배포 (Vercel)

1. 이 저장소를 Vercel에서 불러옵니다. 빌드 설정은 바꾸지 않습니다.
2. Environment Variables에 `GENRANK_API_KEY`를 넣고 배포합니다.

## 알아둘 점

- API 키는 서버에서만 씁니다. 공고 글은 브라우저 안에서만 읽고 서버로 보내지 않습니다.
- 회사 하나를 처음 볼 때 API를 보통 4번, 이름이 모호하면 6번 호출합니다.
- 순위가 매주 일요일에 바뀌므로 응답은 다음 월요일 0시(KST)까지 저장해 두고 씁니다. 배포하면 CDN도 결과를 저장합니다.
- 남은 분·일·월 횟수를 응답 헤더로 따라가며, 분당 한도에 닿으면 잠시 기다리고 하루나 한 달 한도를 다 쓰면 호출을 멈춥니다.
- 비율은 API가 준 횟수(mentions, trials)로 직접 계산합니다.
- 순위와 언급 횟수는 회사의 실적이나 근무 환경을 뜻하지 않습니다.

출처: GenRank.com
