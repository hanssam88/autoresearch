// Claude(Anthropic) 호출은 전부 Worker 프록시 경유. 클라에 API 키 두지 않음.

const API = (import.meta.env.VITE_API_URL as string) || "";
const SECRET = (import.meta.env.VITE_APP_SECRET as string) || "";

export type ClaudeMessage = {
  role: "user" | "assistant";
  content:
    | string
    | Array<
        | { type: "text"; text: string; cache_control?: { type: "ephemeral" } }
        | { type: "image"; source: unknown }
      >;
};

export type ClaudeRequest = {
  system?:
    | string
    | Array<{ type: "text"; text: string; cache_control?: { type: "ephemeral" } }>;
  messages: ClaudeMessage[];
  max_tokens?: number;
  temperature?: number;
  model?: string;
  stream?: boolean;
};

function headers() {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (SECRET) h["x-app-secret"] = SECRET;
  return h;
}

export async function llmComplete(
  req: ClaudeRequest,
  signal?: AbortSignal,
): Promise<string> {
  const res = await fetch(`${API}/llm`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ ...req, stream: false }),
    signal,
  });
  if (!res.ok) throw new Error(`llm ${res.status}`);
  const json = (await res.json()) as {
    content: Array<{ type: string; text?: string }>;
  };
  return json.content.map((c) => c.text ?? "").join("");
}

export async function* llmStream(
  req: ClaudeRequest,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const res = await fetch(`${API}/llm`, {
    method: "POST",
    headers: { ...headers(), Accept: "text/event-stream" },
    body: JSON.stringify({ ...req, stream: true }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`llm stream ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n\n")) !== -1) {
      const chunk = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      for (const line of chunk.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const ev = JSON.parse(payload);
          if (
            ev.type === "content_block_delta" &&
            ev.delta?.type === "text_delta"
          ) {
            yield ev.delta.text as string;
          }
        } catch {
          /* ignore non-JSON */
        }
      }
    }
  }
}

export async function fetchDeepgramToken(): Promise<string> {
  const res = await fetch(`${API}/dg-key`, { headers: headers() });
  if (!res.ok) throw new Error(`dg-key ${res.status}`);
  const json = (await res.json()) as { key: string };
  return json.key;
}
