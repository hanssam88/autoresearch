# Smooth MVP

1인용 실시간 대면 영어 미팅 어시스턴트 — iPhone PWA.

- **apps/web** — Vite + React + TS + Tailwind + PWA. iPhone Safari에서 홈화면 설치.
- **apps/api** — Cloudflare Worker (Hono): Anthropic 프록시 + Deepgram 임시 토큰.

## Quick start

```bash
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars  # DEEPGRAM_API_KEY, ANTHROPIC_API_KEY, APP_SECRET 채우기
pnpm dev:api   # 로컬 Worker → http://localhost:8787
pnpm dev:web   # 로컬 Vite → https 필요 (ngrok/tunnel로 iPhone 노출)
```

## 환경 변수

`apps/api/.dev.vars`:
```
DEEPGRAM_API_KEY=...     # Deepgram 콘솔
ANTHROPIC_API_KEY=...    # Anthropic 콘솔
APP_SECRET=아무-긴-문자열  # 아내 폰에만 공유. URL ?k= 로 전달
```

`apps/web/.env.local`:
```
VITE_API_URL=http://localhost:8787
VITE_APP_SECRET=위-APP_SECRET과-동일
```

## 배포

- `apps/web` → Cloudflare Pages
- `apps/api` → Cloudflare Workers (`wrangler deploy`)
- 같은 도메인 아래 라우트로 묶으면 CORS 없이 깔끔

## iPhone 설치

1. Safari에서 배포된 URL 접속
2. 공유 버튼 → "홈 화면에 추가"
3. 아이콘 탭 → 마이크 권한 허용 → "미팅 시작"
