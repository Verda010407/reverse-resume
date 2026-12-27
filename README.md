# 거꾸로 이력서

면접을 앞둔 지원자에게 회사가 이력서를 내는 웹 서비스입니다. 지원할 회사를 고르면 열린 채용공고와 [GenRank.com](https://www.genrank.com/ko-kr) 기록으로 그 회사의 이력서를 쓰고, 내 답변 쓰기부터 공식 지원까지 한 화면에서 이어 줍니다.

사이트: https://reverse-resume-ut8i.vercel.app

| 표지 | 회사 이력서 | 직무 창 | 지원 준비 | 다시 왔을 때 |
|---|---|---|---|---|
| ![휴대폰 표지](docs/phone-cover.png) | ![휴대폰 이력서](docs/phone-resume.png) | ![휴대폰 직무 창](docs/phone-jobs.png) | ![휴대폰 지원 준비](docs/phone-todo.png) | ![휴대폰 내 지원](docs/phone-mine.png) |

## 쓰는 순서

1. 표지에서 회사 이름을 바로 적거나, 시작하기를 눌러 ㄱ-ㅎ 목록에서 고릅니다.
2. 회사를 누르면 직무가 진행 중인 공고와 지난 공고로 나뉘어 나옵니다.
3. 공고를 고르면 이력서, 지원하는 절차, 자격요건마다 답할 칸이 나옵니다.
4. 지원 준비에서 답변을 쓰고, 묶어서 복사하고, 지원할 날을 달력에 넣고, 공식 공고로 갑니다.
5. 다시 오면 담아 둔 지원, 새 공고, 마감된 공고, 바뀐 순위가 첫 화면 맨 위에 나옵니다.

## 자료를 엮어 찾는 사실

`server/finds.js`가 생성형 AI 없이 규칙으로 찾고, 센 숫자와 GenRank 원본 링크를 함께 보여 줍니다.

- **회사는 뽑는데 AI는 모르는 일:** 공고 글의 분야별 개수와, 회사 이름이 나온 AI 질문의 분야별 개수를 견줍니다.
- **한쪽만 가까운 사이:** 두 회사의 관계 기록을 양쪽에서 읽어, 서로 다르게 나오는 곳을 찾습니다.
- **순서가 바뀐 주:** 함께 불리는 두 회사의 순위 기록을 겹쳐 앞지른 때를 찾습니다.

## 화면 주소

모든 화면은 서버가 HTML로 완성해 보냅니다. 자바스크립트가 꺼져 있어도 이력서와 링크가 보입니다. 화면마다 제목, 설명, 공유 그림이 있습니다.

| 주소 | 내용 |
|---|---|
| `/` | 이번 주에 찾은 사실, 새 공고, 회사 목록, 오늘의 이력서 |
| `/company/{회사}` | 회사(GenRank 브랜드) 이력서 |
| `/company/{회사}/job/{공고 번호}` | 공고별 지원 준비 |
| `/field/{분야}` | GenRank 카테고리별 회사 |
| `/question/{질문}` | GenRank 질문별 회사 |
| `/sitemap.xml`, `/feed.xml` | 사이트맵, 새 공고와 발견 RSS |

## 쓴 GenRank API v2

| 화면 | 경로 |
|---|---|
| 경력: 분야별 AI 추천 순위 변화 | `/entities/{id}/history` |
| 특기: 이름이 자주 나온 질문 | `/entities/{id}` |
| 추천사, 면접 전에 읽을 글 | `/questions/{slug}/results` |
| 함께 불린 회사 | `/entities/{id}/graph` |
| 회사 찾기 | `/entities/{id}`, `/entities/search` |
| 면접 소재, 찾은 사실 | 위 응답을 규칙으로 엮음 |

- 응답은 저장해 두고 씁니다. 매주 월요일 0시(KST)가 지나면 새 측정 주로 보고 API를 다시 읽습니다. `scripts/update-records.js`가 월요일 새벽에 목록의 회사를 한 번에 갱신해 `data/records.json`에 저장합니다.
- 회사 하나를 읽는 데 API를 4번 부릅니다. 분당, 하루, 한 달 한도를 응답 헤더로 따라가며, 한도를 다 쓰면 지난 기록과 그 측정 주를 보여 줍니다.
- 비율은 API가 준 횟수(mentions, trials)로 직접 계산합니다.
- 순위와 횟수는 회사의 실적이나 근무 환경을 뜻하지 않습니다.

## 실행

Node.js 22 이상이 필요하고 설치할 패키지는 없습니다.

```sh
cp .env.example .env   # GENRANK_API_KEY에 https://www.genrank.com/api-key 에서 받은 키 입력
npm start              # http://localhost:3000
npm test
```

키가 없어도 목록의 회사는 저장된 기록으로 열리고, 목록에 없는 회사 찾기만 되지 않습니다.

Vercel에서는 이 저장소를 불러오고 Environment Variables에 `GENRANK_API_KEY`를 넣으면 됩니다. API 키는 서버에서만 씁니다. 공고 글과 답변은 브라우저 안에만 저장하고 서버로 보내지 않습니다.

## 채용공고 출처와 수집 방법

- 출처는 회사가 직접 공개하는 [Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html)입니다. 인증이 필요 없는 공개 조회 주소만 씁니다. 지금은 쿠팡, 당근(당근페이 포함), 토스, 토스뱅크의 국내 공고를 받습니다.
- GitHub Actions가 매일 06:10 KST에 `scripts/update-jobs.js`를 실행해 `public/data/jobs/`를 갱신하고, 서버는 저장소의 최신 파일을 읽습니다.
- 목록에서 사라진 공고는 지난 공고로 옮깁니다. 첫 지난 공고(`scripts/closed-seed.json`)는 2026년 10월 말에 열려 있었고 2026-12-27에는 목록에 없던 공고입니다. 토스와 토스뱅크는 2026-12-27부터 확인합니다.

## 만든 방법과 남의 자료

- 주제와 화면 흐름, 동작은 만든 사람이 정했습니다. 콘셉트를 구체화하고 코드, 디자인, 문구, 테스트, 시연 영상을 만드는 데 Claude Code(Anthropic)를 썼습니다.
- 표지 로고 7개는 [Simple Icons](https://simpleicons.org)(CC0)에서 가져왔고, 거기에 없는 회사는 이름으로 표시합니다. 로고는 각 회사의 상표입니다.
- 글꼴은 Google Fonts의 IBM Plex Sans KR과 Song Myung(SIL Open Font License)입니다.
- 공유 그림은 `scripts/og.mjs`로 만듭니다.

출처: GenRank.com
