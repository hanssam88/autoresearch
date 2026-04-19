// Smooth API — Cloudflare Worker. 두 가지 역할:
//   1) /dg-key  : Deepgram 임시 토큰 발급 (브라우저에 마스터 키 노출 X)
//   2) /llm     : Anthropic Messages 프록시 (streaming SSE 그대로 전달)
// 최소한의 보호: x-app-secret 헤더가 APP_SECRET과 일치해야 함.

import { Hono } from "hono";
import { cors } from "hono/cors";

type Env = {
  DEEPGRAM_API_KEY: string;
  ANTHROPIC_API_KEY: string;
  APP_SECRET: string;
  ALLOWED_ORIGIN?: string;
};

const app = new Hono<{ Bindings: Env }>();

app.use("*", async (c, next) => {
  const origin = c.env.ALLOWED_ORIGIN || "*";
  return cors({
    origin,
    allowHeaders: ["content-type", "x-app-secret", "accept"],
    allowMethods: ["GET", "POST", "OPTIONS"],
    maxAge: 86400,
  })(c, next);
});

app.use("*", async (c, next) => {
  if (c.req.method === "OPTIONS") return next();
  // 헬스체크만 예외
  if (c.req.path === "/") return next();
  const provided = c.req.header("x-app-secret");
  if (!c.env.APP_SECRET || provided !== c.env.APP_SECRET) {
    return c.json({ error: "unauthorized" }, 401);
  }
  return next();
});

app.get("/", (c) => c.text("smooth-api ok"));

// Deepgram 임시 토큰. 1시간 TTL. 브라우저는 WS subprotocol 두 번째 값으로 전달.
app.get("/dg-key", async (c) => {
  const res = await fetch("https://api.deepgram.com/v1/auth/grant", {
    method: "POST",
    headers: {
      Authorization: `Token ${c.env.DEEPGRAM_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ttl_seconds: 3600 }),
  });
  if (!res.ok) {
    const text = await res.text();
    return c.json({ error: "deepgram grant failed", detail: text }, 502);
  }
  const data = (await res.json()) as { access_token?: string; key?: string };
  // API가 {access_token} 또는 {key} 형태로 응답 — 둘 다 핸들링
  const key = data.access_token || data.key;
  if (!key) return c.json({ error: "no key in grant response" }, 502);
  return c.json({ key });
});

// Anthropic 프록시. body는 Messages API 그대로. stream:true면 SSE 패스스루.
app.post("/llm", async (c) => {
  const body = await c.req.json<{ stream?: boolean; [k: string]: unknown }>();
  const stream = !!body.stream;

  const upstream = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": c.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
      "anthropic-beta": "prompt-caching-2024-07-31",
    },
    body: JSON.stringify(body),
  });

  if (!stream) {
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { "content-type": "application/json" },
    });
  }

  // streaming SSE 그대로 전달
  if (!upstream.body) {
    return c.json({ error: "no upstream body" }, 502);
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    },
  });
});

export default app;
