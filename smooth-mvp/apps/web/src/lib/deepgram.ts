// Deepgram streaming WS client. partial(interim)/final 이벤트 구분해서 emit.
// 연결 끊기면 지수 백오프 재시도. 10초마다 KeepAlive 전송.

export type DgWord = { word: string; start: number; end: number; speaker?: number };

export type DgTranscript = {
  id: string;
  text: string;
  isFinal: boolean;
  speaker: number | undefined;
  start: number;
  end: number;
  words: DgWord[];
  language?: string;
};

export type DeepgramEvents = {
  onTranscript: (t: DgTranscript) => void;
  onOpen?: () => void;
  onClose?: (reason?: string) => void;
  onError?: (err: Error) => void;
};

type Params = {
  token: string; // Deepgram short-lived token (from /dg-key)
  model?: string;
  language?: string; // "multi" | "en-US" | "ko"
  diarize?: boolean;
};

const DG_WS = "wss://api.deepgram.com/v1/listen";

function buildUrl(p: Params) {
  const qs = new URLSearchParams({
    model: p.model ?? "nova-3",
    language: p.language ?? "multi",
    encoding: "linear16",
    sample_rate: "16000",
    channels: "1",
    punctuate: "true",
    interim_results: "true",
    smart_format: "true",
    diarize: p.diarize === false ? "false" : "true",
    endpointing: "300",
    utterance_end_ms: "1000",
    vad_events: "true",
  });
  return `${DG_WS}?${qs.toString()}`;
}

export class DeepgramClient {
  private ws: WebSocket | null = null;
  private keepAlive?: number;
  private stopped = false;
  private backoff = 500;
  private pending: ArrayBuffer[] = [];

  constructor(
    private params: Params,
    private events: DeepgramEvents,
  ) {}

  connect() {
    this.stopped = false;
    this._open();
  }

  private _open() {
    const url = buildUrl(this.params);
    // Deepgram 브라우저 WS는 subprotocol로 token 전달.
    const ws = new WebSocket(url, ["token", this.params.token]);
    ws.binaryType = "arraybuffer";
    this.ws = ws;

    ws.onopen = () => {
      this.backoff = 500;
      this.events.onOpen?.();
      for (const b of this.pending) ws.send(b);
      this.pending = [];
      this.keepAlive = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "KeepAlive" }));
        }
      }, 8000);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data as string);
        if (msg.type === "Results") this._handleResults(msg);
      } catch (e) {
        this.events.onError?.(e as Error);
      }
    };

    ws.onerror = () => {
      this.events.onError?.(new Error("deepgram ws error"));
    };

    ws.onclose = (ev) => {
      if (this.keepAlive) window.clearInterval(this.keepAlive);
      this.keepAlive = undefined;
      this.events.onClose?.(ev.reason);
      if (!this.stopped) {
        const delay = Math.min(this.backoff, 8000);
        this.backoff *= 2;
        window.setTimeout(() => {
          if (!this.stopped) this._open();
        }, delay);
      }
    };
  }

  send(buf: ArrayBuffer) {
    const ws = this.ws;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(buf);
    else this.pending.push(buf);
  }

  private _handleResults(msg: {
    channel: { alternatives: Array<{ transcript: string; words: DgWord[] }> };
    is_final: boolean;
    start: number;
    duration: number;
    speech_final?: boolean;
  }) {
    const alt = msg.channel?.alternatives?.[0];
    if (!alt) return;
    const text = alt.transcript?.trim();
    if (!text) return;
    const words = alt.words || [];
    const speaker = words.length > 0 ? words[0].speaker : undefined;
    this.events.onTranscript({
      id: `${msg.start.toFixed(3)}`,
      text,
      isFinal: !!msg.is_final,
      speaker,
      start: msg.start,
      end: msg.start + msg.duration,
      words,
    });
  }

  close() {
    this.stopped = true;
    if (this.keepAlive) window.clearInterval(this.keepAlive);
    this.keepAlive = undefined;
    if (this.ws) {
      try {
        this.ws.send(JSON.stringify({ type: "CloseStream" }));
      } catch {
        /* ignore */
      }
      this.ws.close();
      this.ws = null;
    }
  }
}
