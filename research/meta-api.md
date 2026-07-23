# Meta API 리서치

> 작성일: 2026-07-23 · 웹 리서치 기반 (출처 링크 본문 병기)

Meta(구 Facebook)의 개발자 API 생태계 전반을 조사한 문서입니다. 크게 세 축으로 나뉩니다:

1. **Graph API** — 모든 Meta API의 공통 기반 (요청 구조, 버저닝, 인증, 레이트 리밋)
2. **비즈니스·메시징 API** — Marketing API, WhatsApp, Messenger, Instagram, Threads, Conversions API
3. **AI API** — Llama API(종료됨) → Meta Model API(신규 유료 API), 서드파티 Llama 제공 경로

---

## 요약 (Executive Summary)

- Meta의 개발자 플랫폼은 **Graph API**(HTTP 기반, 노드/엣지/필드 모델) 위에 구축되며, 2026-07 현재 최신 버전은 **v25.0**(2026-02-18 출시). Graph API 버전은 최소 2년, Marketing API는 약 1년만 지원되어 **상시 마이그레이션 부담**이 있음.
- 대부분의 API는 **무료**이지만(광고비·메시지 발송비 별도), 실사용자 대상 서비스에는 **App Review(Advanced Access) + 비즈니스 인증**이 필수이며 2026년 기준 검수가 최대 ~20일까지 걸린다는 보고가 있음.
- **WhatsApp**은 2025-07-01부로 대화 기반 과금이 폐지되고 **템플릿 메시지 건당 과금**으로 전환. On-Premises API는 2025-10 완전 종료되어 **Cloud API가 유일한 경로**.
- **Instagram**은 Basic Display API가 2024-12-04 완전 종료 — 프로페셔널 계정 + Instagram Login 또는 Facebook Login 기반 API만 사용 가능.
- **Threads API**는 2024-06 출시 후 2025-07 대규모 확장(폴, 웹훅, 공개 데이터, 키워드 검색). 광고는 Threads API가 아닌 Marketing API 게재면으로 취급.
- **AI 부문이 가장 큰 격변**: 2025-04 LlamaCon에서 발표된 무료 프리뷰 **Llama API는 2026-07-06 GA 없이 종료**. Meta는 오픈 웨이트 노선에서 이탈해 2026-04 첫 클로즈드 모델 **Muse Spark**를 내고, 2026-07-09 첫 유료 API **Meta Model API**($1.25/$4.25 per 1M tokens)를 공개 프리뷰로 오픈. Llama 모델을 API로 쓰려면 이제 **서드파티(Bedrock, Azure, Groq, Together, DeepInfra, OpenRouter 등)가 유일한 경로**.

---

## 1. Graph API — 플랫폼 공통 기반

### 1.1 개요와 요청 구조

- **Graph API**는 Facebook, Instagram, WhatsApp, Messenger, Threads의 데이터를 읽고 쓰는 HTTP 기반 핵심 API. Facebook 로그인, Pages API, Marketing API, WhatsApp Cloud API 등 거의 모든 Meta 개발자 제품이 이 위에서 동작한다. ([공식 문서](https://developers.facebook.com/docs/graph-api/))
- 기본 호스트는 `graph.facebook.com`(동영상 업로드는 `graph-video.facebook.com`). 요청은 `https://graph.facebook.com/v25.0/{node-id}?fields=...&access_token=...` 형태로 버전을 명시하는 것이 권장된다.
- 데이터 모델 3요소:
  - **노드(Node)**: 개별 객체(사용자, 페이지, 게시물 등). 예: `GET /v25.0/me`
  - **엣지(Edge)**: 노드에 연결된 컬렉션. 예: `GET /{page-id}/photos`
  - **필드(Field)**: 노드의 속성. `?fields=id,name,email`로 필요한 것만 지정
- **필드 확장**(`?fields=name,posts{message,comments{message}}`)으로 중첩 쿼리를 한 번에 처리하고, **배치 요청**으로 여러 호출을 하나의 HTTP 요청으로 묶을 수 있다(배치 내 개별 요청별 에러 처리 필요). 컬렉션은 커서 기반 페이지네이션.
- **[Graph API Explorer](https://developers.facebook.com/tools/explorer/)**: 브라우저에서 쿼리 조립·실행, 임시 토큰 발급, 권한 토글, 응답 구조 확인이 가능한 공식 테스트 도구.

### 1.2 버저닝과 지원 일정 (2026-07 기준)

| 버전 | 출시일 | 상태 |
|---|---|---|
| v20.0 | 2024-05-21 | 지원 중 — **2026-09-24 종료 예정** |
| v21.0 | 2024-10-02 | 지원 중 |
| v22.0 | 2025-01-21 | 지원 중 |
| v23.0 | 2025-05-29 | Graph API 지원 중 / **Marketing API v23은 2026-06-09 종료됨** |
| v24.0 | 2025-10-08 | 지원 중 |
| **v25.0** | **2026-02-18** | **최신** ([발표](https://developers.facebook.com/blog/post/2026/02/18/introducing-graph-api-v25-and-marketing-api-v25/)) |

- 릴리스 주기는 연 2~3회(1~2월, 5월, 10월 전후 패턴). 차기 **v26.0은 2026년 9월경 예상**. ([kitchn.io](https://www.kitchn.io/blog/meta-marketing-api-q2-2026-update))
- 지원 기간: **Graph API 최소 2년**, **Marketing API 약 1년**(차기 버전 출시 후 90일까지만 보장되는 경우도 있음). ([버저닝 가이드](https://developers.facebook.com/docs/graph-api/guides/versioning/))
- **버전 미지정 호출의 함정**: 버전을 명시하지 않으면 앱이 사용 가능한 가장 오래된 버전으로 라우팅되며, 그 버전이 만료되면 조용히 깨진다. 항상 버전을 고정(pinning)할 것.
- 2026년 버전과 무관하게 적용된 변경:
  - `metadata=1` introspection 파라미터가 **2026-05-19 전 버전에서 제거**
  - **Webhooks mTLS 인증서가 DigiCert → Meta 자체 루트 CA로 교체**(2026-03-31) — 인증서 검증 서버는 트러스트 스토어 갱신 필수
  - 레거시 reach/impressions 지표를 **Views/Viewers 계열로 통일**(2026-06까지 Page Viewer 지표 도입)

### 1.3 인증(액세스 토큰)과 권한·앱 검수

**액세스 토큰 5종** ([공식 가이드](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/)):

| 토큰 | 용도 | 수명 |
|---|---|---|
| User | 사용자 대행 읽기/쓰기 | 단기 1~2시간 / 장기 60일 |
| Page | 페이지 명의 작업 | 장기 User 토큰에서 파생 시 사실상 무기한 |
| App | 앱 설정, 서버 간 호출 | 만료 없음 (App Secret 기반) |
| System User | Business Manager 자동화 서버 작업 (SaaS 표준) | 만료 없음 옵션 |
| Client | 네이티브 앱의 앱 수준 식별 | — (단독 사용 불가) |

**OAuth 플로우**: `dialog/oauth` 리디렉션 → authorization code(약 10분 유효) → 단기 토큰(1시간) 교환 → `grant_type=fb_exchange_token`으로 장기 토큰(60일) 교환·갱신. Page 토큰은 `GET /me/accounts`로 획득.

**권한과 App Review**:
- **Standard Access**: 앱 생성 즉시 부여, 개발자 본인 소유 자산에만 동작
- **Advanced Access**: 실사용자·고객 자산 접근에 필수 — **App Review 통과 필요**(사용 목적 설명, 시연 스크린캐스트, 개인정보처리방침 URL 등 제출)
- 검수 소요: 공칭 3~7영업일이나 2026년 실질 **최대 ~20일** 보고 ([bundle.social](https://bundle.social/blog/meta-api-review-20-days))
- 대부분의 고급 권한은 **비즈니스 인증(Business Verification)** 완료 엔터티 연결 필요. 서류와 Business Manager 정보의 사소한 불일치도 반려 사유
- **Data Use Checkup**: 매년 데이터 사용 인증 갱신 필수 — 미완료 시 접근 차단
- 2026-05: Marketing API의 AMSA가 "Marketing API Access Tier"로 개칭, 화면 녹화 제출 의무 폐지 ([발표](https://developers.meta.com/blog/updates-to-ads-management-standard-access-feature/))

### 1.4 레이트 리밋과 에러 처리

세 가지 한도 체계 ([공식 문서](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/)):

1. **플랫폼(앱 수준) 한도**: 시간당 **200콜 × 앱 사용자 수**(롤링 1시간, 앱 전체 풀로 계산). `X-App-Usage` 헤더로 모니터링.
2. **BUC(Business Use Case) 한도**: 모든 Marketing API + 시스템/페이지 토큰 기반 Pages·Instagram 호출에 적용. 앱이 아니라 **비즈니스 자산 × 유스케이스** 단위로 산정. `X-Business-Use-Case-Usage` 헤더에 사용률과 `estimated_time_to_regain_access` 제공. Ads Insights는 별도 공식(티어·활성 광고 수 기반).
3. **사용자/페이지 토큰 수준 한도**: 개별 토큰의 과다 호출 차단.

주요 에러 코드 (레이트리밋 에러는 HTTP 400으로 오므로 **JSON 본문의 `code`/`error_subcode`로 분기**해야 함):

- `4` 앱 수준 한도 초과 / `17` 사용자 수준 / `32` 페이지 수준 / `613` 광고 계정 수준 / `80000`번대 BUC 스로틀링
- `190` (OAuthException) 토큰 문제 — 서브코드 460(비밀번호 변경), 463(만료), 467(검증 실패) 등
- `10`/`200`번대 권한 부족, `100` 잘못된 파라미터
- 권장: 지수 백오프, 사용량 헤더 모니터링, 배치 요청으로 호출 절감, 190 계열은 재로그인 유도

### 1.5 개발자 등록·앱 생성 플로우 (2026년)

1. [developers.facebook.com](https://developers.facebook.com)에서 개발자 등록(무료, 휴대전화·이메일 인증 필수)
2. My Apps → Create App → **유스케이스(Use Case) 선택** (2022년 말부터 앱 유형 대신 유스케이스 기반 — 선택 시 필요한 권한·제품이 자동 추가됨)
3. 앱 이름·이메일 입력, 필요 시 비즈니스 포트폴리오 연결 (타사 클라이언트 서비스하는 Tech Provider 앱은 Access Verification + Business Verification 필수)
4. App ID / App Secret 발급 → **개발 모드**에서 역할 부여 계정으로 테스트 → App Review로 Advanced Access 획득 → **라이브 모드** 전환

### 1.6 흔한 함정 (Gotchas)

- **App Review 마찰**: 검수 지연·반복 반려가 출시 일정 리스크. 미사용 권한은 자동 회수될 수 있음.
- **짧은 버전 수명**: 특히 Marketing API는 2026년에만 v23 종료, 지표 대량 폐기, `metadata=1` 제거 등 변경이 잦았음.
- **데이터 접근 제한의 역사**: 2018 Cambridge Analytica 사태 이후 Events/Groups/Pages API 승인제 전환, Instagram 호출 한도 96% 삭감, 2024-12 Basic Display API 종료 등 — 현재 공개 데이터 대량 수집은 사실상 불가능하며 개인 데이터는 명시적 권한 + 검수 필수.
- **Webhooks**: verify_token 핸드셰이크, `X-Hub-Signature-256` SHA256 서명 검증(상수 시간 비교), 수 초 내 200 응답, 이벤트 순서 비보장 → 타임스탬프 비교·dedup·멱등 처리 필요.
- **토큰 무효화**: 비밀번호 변경, 권한 회수, 60일 미사용 등으로 수시 발생 → 갱신/재인증 로직 필수.

---

## 2. 비즈니스·메시징 API

### 2.1 Marketing API (광고)

- 광고 계층 전체(**캠페인 → 광고 세트 → 광고**)의 CRUD, **Insights API**(성과 지표·비동기 리포트), **Custom/Lookalike Audiences**, 크리에이티브·카탈로그 관리. API 자체는 무료(광고 집행비만 발생). 권한: `ads_management` / `ads_read`.
- **Advantage+ 구조 개편(최근 2년 최대 변화)**: 2025-05-29 통합 Advantage+ 캠페인 구조 발표 — 별도 워크플로였던 Advantage+ Shopping/App Campaign(ASC/AAC)을 폐지하고, 예산·타겟팅·게재위치 3개 자동화 레버 설정에 따라 자동으로 Advantage+ 상태에 진입하는 단일 생성 방식으로 전환. **v25.0(2026-02-18)부터 ASC/AAC 생성·수정 불가, 2026-05-19 전 버전 확대 완료**. ([ppc.land](https://ppc.land/meta-launches-unified-api-structure-for-advantage-campaigns/))
- v24.0(2025-10): Advantage+ 카탈로그 광고 dynamic media 기본 활성화, 제외 게재위치에 예산 최대 5% 지출 허용, 광고 세트 간 예산 공유 등.
- 지표 개편: 2026-06부터 reach·video impressions·story impressions 단계 폐기 → **Views/Viewers 지표로 통일**.
- **Threads 광고**: 2025-01 미국·일본 시범 → **2026-01 글로벌 롤아웃 완료**. Advantage+ 게재위치에 기본 포함(옵트아웃 가능).

### 2.2 WhatsApp Business Platform

- **On-Premises API 완전 종료(2025-10)** — Cloud API가 유일한 경로. Cloud API는 최대 1,000 msg/s, 99.9% 업타임. 연동은 직접 또는 BSP(Business Solution Provider) 경유. ([sunset 문서](https://developers.facebook.com/docs/whatsapp/on-premises/sunset))
- **과금 전환(2025-07-01)**: 대화(24시간 창) 기반 과금 폐지 → **전달된 템플릿 메시지 건당 과금**. 카테고리: Marketing / Utility / Authentication(유료 템플릿) + Service(무료).
  - 무료 구간: 24시간 고객 서비스 창 내 비템플릿 메시지 전부 + 창 내 Utility 템플릿 무료. Click-to-WhatsApp 광고 유입 대화는 72시간 전부 무료.
  - 단가 예시(마케팅, Meta 기본가, BSP 마진 별도): 브라질 $0.0625, 미국 $0.025, 멕시코 $0.0305 등. Utility·Authentication에는 볼륨 티어 인하 적용.
  - **미국행 마케팅 템플릿은 2025-04-01부터 발송 중단**(2026-07 현재까지 지속, 오류 코드 131049).
- **템플릿 메시지**: 24시간 창 밖 선발신에는 사전 승인 템플릿 필수. Meta가 카테고리를 심사·재분류하며 과금도 카테고리 기준.
- **WhatsApp Flows**: 채팅 내 완결형 인터랙티브 폼·미니앱(예약, 리드 수집 등). JSON 화면 정의, 비즈니스 서버 엔드포인트와 실시간 데이터 교환(10초 내 200 응답 요구). 2025-12부터 WhatsApp Web도 지원.
- **Business Calling API(2025-07 글로벌 출시)**: Cloud API 경유 VoIP 통화. 비즈니스 발신은 `VOICE_CALL_REQUEST` 템플릿으로 허가 필요(허가 후 7일간 24시간당 최대 5통). PSTN 연결 불가.

### 2.3 Messenger Platform API

- **Send API**(텍스트·구조화 템플릿·퀵리플라이), **Webhooks**, Handover Protocol(봇↔상담원), **24시간 표준 메시징 창** + 창 밖 발송용 Message Tags. Page 토큰 + `pages_messaging` 권한. 무료.
- 2025–2026 변경:
  - Message Tags 3종(`CONFIRMED_EVENT_UPDATE`, `ACCOUNT_UPDATE`, `POST_PURCHASE_UPDATE`)이 **2026-04-27부터 오류 반환** — Utility 템플릿/Marketing Messages API로 이전 필요
  - **Marketing Messages API 신설(2025-07)**: 옵트인 구독자 대상 프로모션 메시지 체계(click-to-subscribe 광고 연동 포함)
  - 구형 Recurring Notifications는 2026-02-10 종료

### 2.4 Instagram API

- **Basic Display API는 2024-12-04 완전 종료** — 개인 계정은 어떤 공식 API로도 접근 불가, **프로페셔널(비즈니스/크리에이터) 계정 필수**. 현재 두 갈래:
  1. **Instagram API with Facebook Login** (`graph.facebook.com`) — Facebook 페이지 연결 비즈니스 계정용, 풀 기능
  2. **Instagram API with Instagram Login** (`graph.instagram.com`) — Facebook 페이지 없이 Instagram 자체 OAuth, Basic Display의 실질적 후속
- 스코프: `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_comments`, `instagram_business_manage_messages`. 장기 토큰 60일, `refresh_access_token`으로 갱신.
- **콘텐츠 발행**: 이미지·릴스·캐러셀·스토리, **24시간 이동 창 기준 API 발행 100건 한도**(`content_publishing_limit`로 조회).
- **인사이트 개편**: 2025-04-21부로 impressions·plays·video views 폐기 → 통합 지표 **`views`**로 대체.

### 2.5 Threads API

- **2024-06-18 정식 공개**, 무료. ([TechCrunch](https://techcrunch.com/2024/06/18/threads-finally-launches-its-api-for-developers))
- 기능(2026-07 기준): 텍스트(500자)·이미지·동영상·캐러셀(최대 20개)·GIF·폴·위치 태깅 발행, 포스트/계정 인사이트(views, likes, replies, reposts, quotes, 링크 클릭), 답글 관리(숨김·제한·사전 승인), 웹훅(멘션 알림 등), **공개 프로필·포스트 조회 + 키워드 검색**. 대부분 2025-07-25 대규모 확장으로 추가.
- 스코프: `threads_basic`, `threads_content_publish`, `threads_manage_insights` 등 + 2026-03 추가된 `threads_share_to_instagram`. 장기 토큰 60일 갱신형.
- 발행 한도: **24시간당 API 발행 250 포스트**(`threads_publishing_limit`로 조회).
- **광고는 Threads API가 아닌 Marketing API의 게재면(placement)으로 취급. DM API는 미제공.**

### 2.6 Commerce/Catalog API · Conversions API (CAPI)

- **Catalog API**: 상품 카탈로그 CRUD·대량 업데이트·피드 스케줄링. Shops·Advantage+ 카탈로그 광고의 데이터 기반. 2025-08까지 Facebook/Instagram Shops **네이티브 체크아웃 폐지** — 상품에 checkout URL 필수화.
- **Conversions API**: 서버-서버로 웹·앱·오프라인 전환 이벤트를 Meta에 전송(`POST /{dataset_id}/events`). Pixel 보완·대체, 매칭 품질(EMQ) 향상이 핵심. 2025-05 별도 Offline Conversions API 종료(CAPI로 일원화). 배포 옵션: 직접 연동, 파트너 연동, CAPI Gateway, Signals Gateway. 2026-04 노코드 "Meta-enabled Conversions API" 출시.

---

## 3. AI 부문: Llama API의 종료와 Meta Model API

### 3.1 Llama API (2025-04 발표 → 2026-07-06 종료)

- 2025-04 첫 LlamaCon에서 **제한적 무료 프리뷰**로 발표. 원클릭 API 키, 플레이그라운드, Python/TS SDK, **OpenAI SDK 호환**. 지원 모델: Llama 4 Scout/Maverick, Llama 3.3 70B/8B. Llama 3.3 8B 파인튜닝 + 평가 도구 제공. Cerebras(최대 2,600 tok/s)·Groq 고속 추론 파트너십.
- **공식 가격표는 끝까지 미공개, GA 전환 없이 2026-07-06 Public Preview 종료(서비스 셧다운)**. Meta는 (1) llama.com에서 가중치 다운로드, (2) 서드파티 프로바이더 이전을 공식 권고. ([공식 deprecation 문서](https://llama.developer.meta.com/docs/llama-api-deprecation/))

### 3.2 후속: Meta Model API + Muse Spark (클로즈드 노선)

- **Muse Spark(2026-04-08)**: Meta Superintelligence Labs(MSL)의 첫 결과물이자 **Meta 최초의 클로즈드 웨이트 프런티어 모델**. 네이티브 멀티모달 추론, tool-use, 멀티에이전트 오케스트레이션. ([TechCrunch](https://techcrunch.com/2026/04/08/meta-debuts-the-muse-spark-model-in-a-ground-up-overhaul-of-its-ai/))
- **Meta Model API(2026-07-09, 공개 프리뷰)**: Meta 최초의 **유료 셀프서브 API**. Muse Spark 1.1 제공, **입력 $1.25 / 출력 $4.25 per 1M 토큰**(가입 시 $20 무료 크레딧), OpenAI SDK 호환, 1M 토큰 컨텍스트, 웹 검색 그라운딩. ([Fortune](https://fortune.com/2026/07/09/meta-muse-spark-1-1-release-alexandr-wang-superintelligence-labs-mark-zuckerberg/))
- 구도 정리: **"Llama API(무료 프리뷰, 오픈 모델)" → "Meta Model API(유료, 클로즈드 모델)"로 세대 교체**.

### 3.3 Llama 4 모델 패밀리 현황과 라이선스

- 출시됨(2025-04-05): **Llama 4 Scout**(17B 활성/16 experts, 10M 컨텍스트), **Llama 4 Maverick**(17B 활성/128 experts, 1M 컨텍스트) — 오픈 웨이트 네이티브 멀티모달 MoE.
- **Llama 4 Behemoth(~2T)는 끝내 미출시** — 연기 반복 후 공식 취소 발표 없이 사실상 폐기. 2026년 신규 Llama 릴리스 없음. 기존 가중치는 llama.com·Hugging Face에서 계속 다운로드 가능.
- **Llama 4 Community License** 핵심 조항: 무료 사용·수정·배포 가능하되 **월 활성 사용자 7억 초과 기업은 Meta 별도 라이선스 필요**, "Built with Llama" 표기 의무, 파생 모델명에 "Llama" 접두 요구, **EU 거주자·기업의 멀티모달 모델 사용 제한**. ([공식 라이선스](https://www.llama.com/llama4/license/))
- 전략 전환 배경: 2025-06 MSL 설립(Scale AI $14.3B 투자, Alexandr Wang CAO 영입) → 2025-07 클로즈드 전환 논의 보도 → 2025-10 AI 조직 ~600명 감원 → 2026-04 Muse Spark 출시. 개발자들의 Meta 모델 채택률은 19% → 11%로 하락, Qwen·Mistral로 이탈 추세. ([CNBC](https://www.cnbc.com/2025/12/09/meta-avocado-ai-strategy-issues.html))

### 3.4 서드파티 Llama API 가격 비교 (1M 토큰당 입력/출력, USD)

| 프로바이더 | Llama 4 Maverick | Llama 4 Scout | 비고 |
|---|---|---|---|
| AWS Bedrock | $0.24 / $0.97 | $0.17 / ~$0.66 | 완전관리형 서버리스, 엔터프라이즈 컴플라이언스 |
| Azure AI Foundry | 카탈로그 제공 | 제공 | Foundry Models 카탈로그 |
| Google Vertex AI | Model Garden 제공 | 제공 | 단가는 공식 페이지 확인 |
| Groq | $0.50 / $0.77 | $0.11 / $0.34 | LPU 기반 최고속 |
| Together AI | ~$0.27 / $0.85 | $0.18 / $0.59 | |
| Fireworks | ~$0.15–0.22 / $0.60–0.88 | 제공 | |
| DeepInfra | $0.15 / $0.60 | $0.08 / $0.30 | 최저가권 |
| OpenRouter | ~$0.15–0.20 / $0.60–0.80 | ~$0.08–0.10 / $0.30 | 애그리게이터(가격 변동) |

- 경향: **최저가 = DeepInfra/OpenRouter, 최고속 = Groq/Cerebras, 엔터프라이즈 = Bedrock/Azure/Vertex**. 수치는 비교 사이트 기준으로 ±수센트 편차 가능 — 계약 전 각 공식 요금 페이지와 [Artificial Analysis](https://artificialanalysis.ai/models/llama-4-scout/providers)로 재확인 권장.

### 3.5 Llama Stack (오픈소스 프레임워크)

- LLM 앱의 공통 빌딩 블록(추론, RAG, 에이전트, Llama Guard, 평가, 텔레메트리)을 표준 API + 플러그블 프로바이더로 제공하는 프레임워크. 로컬(Ollama) → 프로덕션(vLLM) run-anywhere 계약이 핵심.
- **Meta 손을 떠나 커뮤니티 주도로 존속**: `github.com/llamastack` 독립 org로 이관, Meta 측 운영 레포는 2025-06 아카이브. **Red Hat이 최대 후원자**(Red Hat AI 3 / OpenShift AI 통합), 2026년에도 활발히 릴리스(v0.7.2, 2026-05). 벤더 중립적 에이전트 런타임 표준으로 성격 전환.

### 3.6 "Meta AI" 어시스턴트 API

- **소비자용 Meta AI 어시스턴트(앱, WhatsApp/Instagram/Ray-Ban 내장)의 공개 API는 2026-07 현재 존재하지 않음.** Meta Model API는 모델 API일 뿐 어시스턴트(개인화·소셜 통합) API가 아니며, "Meta AI developer assistant for Business Messaging"(2026-05)은 개발 지원 도구다.

---

## 4. 핵심 타임라인

| 날짜 | 이벤트 |
|---|---|
| 2024-06-18 | Threads API 정식 공개 |
| 2024-12-04 | Instagram Basic Display API 완전 종료 |
| 2025-04-05 | Llama 4 Scout/Maverick 출시 (Behemoth는 미출시) |
| 2025-04-29 | LlamaCon — Llama API 무료 프리뷰 발표 |
| 2025-04-21 | Instagram impressions/plays → views 지표 통합 |
| 2025-05-29 | v23.0 출시, 통합 Advantage+ 구조 발표 |
| 2025-06-30 | Meta Superintelligence Labs 설립 |
| 2025-07-01 | WhatsApp 메시지 건당 과금 전환, Business Calling API 출시, Messenger Marketing Messages API 발표 |
| 2025-07-25 | Threads API 대규모 기능 확장 |
| 2025-10-08 | v24.0 출시 |
| 2025-10-23경 | WhatsApp On-Premises API sunset 완료 |
| 2026-01 | Threads 광고 글로벌 롤아웃 완료 |
| 2026-02-18 | v25.0 출시 (ASC/AAC 생성 차단 개시) |
| 2026-03-31 | Webhooks mTLS Meta CA 전환 기한 |
| 2026-04-08 | Muse Spark 출시 (첫 클로즈드 모델) |
| 2026-05-19 | ASC/AAC 차단 전 버전 확대, `metadata=1` 제거 |
| 2026-06-09 | Marketing API v23.0 만료 |
| 2026-07-06 | **Llama API 프리뷰 종료** |
| 2026-07-09 | **Meta Model API 유료 공개 프리뷰 오픈** |
| 2026-09-24 | Graph API v20.0 종료 예정 |

---

## 5. 실무 시사점

1. **신규 Meta 플랫폼 연동 시**: 버전을 명시적으로 고정하고, App Review 리드타임(~20일)을 일정에 반영하며, BUC 사용량 헤더 기반의 방어적 레이트리밋 설계를 처음부터 넣을 것.
2. **WhatsApp 비용 모델링**: 2025-07 이후 템플릿 건당 과금 기준으로 재산정 필요. 미국 대상 마케팅 메시지는 여전히 불가.
3. **Instagram/소셜 데이터**: 개인 계정·공개 데이터 대량 수집 경로는 없음 — 프로페셔널 계정 + 명시적 권한 전제로 설계.
4. **Llama API 연동 코드가 있다면**: 이미 종료됨 — OpenAI 호환 엔드포인트를 제공하는 서드파티(Groq, Together, Fireworks, OpenRouter 등)로 이전 필요.
5. **Meta 1st-party AI API가 필요하면**: 클로즈드 Muse Spark 기반 Meta Model API($1.25/$4.25)가 유일하며, 오픈 웨이트가 아님. 오픈 모델이 필요하면 Llama 4는 "동결된 자산"이고 커뮤니티는 Qwen·Mistral로 이동하는 추세.
6. **라이선스 실사**: Llama 4 Community License의 700M MAU 조항·표기 의무·EU 멀티모달 제한은 여전히 유효.

---

## 조사 방법 및 한계

- 3개 병렬 리서치 트랙(Graph API 코어 / 비즈니스·메시징 / AI·Llama)으로 웹 검색 + 원문 확인을 수행하고 핵심 수치는 2개 이상 출처로 교차 검증함.
- 조사 환경의 이그레스 프록시가 developers.facebook.com 등 Meta 개발자 사이트 직접 접근을 차단하여, 공식 문서는 검색 인덱스에 인용된 원문 URL을 병기하고 세부 수치는 공식 블로그·파트너(BSP)·업계 매체로 교차 확인함.
- WhatsApp 국가별 단가, 서드파티 Llama 단가 등은 수시 변동하므로 집행·계약 전 각 공식 요금 페이지 재확인을 권장.
