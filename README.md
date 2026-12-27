# 거꾸로 이력서

지원할 회사를 고르면 채용공고와 [GenRank.com](https://www.genrank.com/ko-kr) 데이터로 그 회사의 이력서를 써 주는 웹 서비스입니다. 면접을 앞둔 지원자가 회사를 빠르게 파악하고 답변 소재를 준비할 때 씁니다.

사이트: https://reverse-resume-ut8i.vercel.app

1. 표지에서 시작하기를 누르면 GenRank에 기록이 있는 회사가 ㄱ-ㅎ 순서로 나옵니다.
2. 회사를 누르면 직무가 진행 중인 공고와 지난 공고로 나뉘어 나옵니다.
3. 공고를 누르면 회사의 이력서가 나옵니다. 모집 중이면 지원하는 절차도 함께 보여 줍니다.
4. 공고를 받아 올 수 없는 회사는 공고 글을 붙여넣어 씁니다.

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

키가 없어도 회사 목록과 공고는 보이고, GenRank 기록만 열리지 않습니다.

## 배포 (Vercel)

1. 이 저장소를 Vercel에서 불러옵니다. 빌드 설정은 바꾸지 않습니다.
2. Environment Variables에 `GENRANK_API_KEY`를 넣고 배포합니다.

## 채용공고 출처와 수집 방법

- 출처는 회사가 직접 공개하는 [Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html)입니다. 인증이 필요 없는 공개 조회 주소만 씁니다. 지금은 쿠팡, 당근(당근페이 포함), 토스, 토스뱅크의 국내 공고를 받습니다.
- `node scripts/update-jobs.js`가 `public/data/jobs/`를 갱신합니다. GitHub Actions(`.github/workflows/jobs.yml`)가 매일 06:10 KST에 실행합니다.
- 목록에서 사라진 공고는 지난 공고로 옮깁니다. 첫 지난 공고(`scripts/closed-seed.json`)는 2026년 10월 말에 열려 있었고 2026-12-27에는 목록에 없던 공고입니다. 그보다 먼저 끝난 공고는 기록이 없습니다. 토스와 토스뱅크는 2026-12-27부터 확인하므로 지난 공고가 그 뒤로 쌓입니다.
- 표지 로고 7개는 [Simple Icons](https://simpleicons.org)(CC0)에서 가져왔고, 거기에 없는 회사는 이름으로 표시합니다. 로고는 각 회사의 상표입니다.

## 알아둘 점

- API 키는 서버에서만 씁니다. 공고 글은 브라우저 안에서만 읽고 서버로 보내지 않습니다.
- 회사 하나를 처음 볼 때 API를 보통 4번, 이름이 모호하면 6번 호출합니다.
- 순위가 매주 일요일에 바뀌므로 응답은 다음 월요일 0시(KST)까지 저장해 두고 씁니다. 배포하면 CDN도 결과를 저장합니다.
- 남은 분·일·월 횟수를 응답 헤더로 따라가며, 분당 한도에 닿으면 잠시 기다리고 하루나 한 달 한도를 다 쓰면 호출을 멈춥니다.
- 한도를 다 썼거나 GenRank가 답하지 않으면 쿠팡, 당근, 토스, 무신사, 올리브영, 카카오, 삼성전자는 2026-12-27에 받아 둔 기록(`server/saved.js`)을 보여 줍니다. 이력서 아래에 어느 주까지의 기록인지 적혀 있습니다.
- 비율은 API가 준 횟수(mentions, trials)로 직접 계산합니다.
- 순위와 언급 횟수는 회사의 실적이나 근무 환경을 뜻하지 않습니다.

## 만든 방법과 남의 자료

- 주제와 화면 흐름, 동작은 만든 사람이 정했습니다. 콘셉트를 구체화하고 코드, 문구, 테스트, 시연 영상을 만드는 데 Claude Code(Anthropic)를 썼습니다.
- 서비스가 실행될 때는 생성형 AI를 쓰지 않습니다.
- 글꼴은 Google Fonts의 IBM Plex Sans KR과 Song Myung(SIL Open Font License)입니다.

출처: GenRank.com
