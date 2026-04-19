import { useCallback, useEffect, useRef, useState } from "react";
import { startAudioCapture, type AudioCapture } from "../lib/audio";
import { DeepgramClient, type DgTranscript } from "../lib/deepgram";
import { fetchDeepgramToken, llmComplete } from "../lib/llm";
import {
  isQuestionReq,
  replyChipsReq,
  summarizeReq,
  translateEnKoReq,
  translateKoEnReq,
} from "../lib/prompts";
import { acquireWakeLock, releaseWakeLock } from "../lib/wakeLock";
import {
  addUtterance,
  createSession,
  endSession,
  updateUtterance,
  type Utterance,
  type UtteranceRole,
} from "../lib/db";

type LiveRow = {
  id: string;
  role: UtteranceRole;
  speaker?: number;
  text: string;
  translation?: string;
  isFinal: boolean;
};

type Chip = { id: string; text: string };

// 첫 화자를 "them"으로 가정 (상대가 먼저 영어로 말을 걸고 아내가 반응).
function roleForSpeaker(
  speaker: number | undefined,
  map: Map<number, UtteranceRole>,
): UtteranceRole {
  if (speaker === undefined) return "them";
  const existing = map.get(speaker);
  if (existing) return existing;
  const role: UtteranceRole = map.size === 0 ? "them" : "me";
  map.set(speaker, role);
  return role;
}

export function Live() {
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string>("대기");
  const [rows, setRows] = useState<LiveRow[]>([]);
  const [koInput, setKoInput] = useState("");
  const [koTranslation, setKoTranslation] = useState("");
  const [koTone, setKoTone] = useState<"casual" | "formal">("casual");
  const [chips, setChips] = useState<Chip[]>([]);
  const [summary, setSummary] = useState<string>("");

  const captureRef = useRef<AudioCapture | null>(null);
  const dgRef = useRef<DeepgramClient | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const speakerMapRef = useRef<Map<number, UtteranceRole>>(new Map());
  const rowsRef = useRef<LiveRow[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastChipForRef = useRef<string | null>(null);
  const koAbortRef = useRef<AbortController | null>(null);
  const koDebounceRef = useRef<number | null>(null);

  // rows 최신값을 콜백에서 쓰기 위한 ref 동기화
  useEffect(() => {
    rowsRef.current = rows;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [rows]);

  // 안정적 콜백 — DeepgramClient에 한 번만 주입.
  const handleTranscript = useCallback((t: DgTranscript) => {
    const role = roleForSpeaker(t.speaker, speakerMapRef.current);

    if (!t.isFinal) {
      const row: LiveRow = {
        id: "partial",
        role,
        speaker: t.speaker,
        text: t.text,
        isFinal: false,
      };
      setRows((prev) => {
        const others = prev.filter((r) => r.id !== "partial");
        return [...others, row];
      });
      return;
    }

    const id = `f:${t.start.toFixed(3)}:${Math.random().toString(36).slice(2, 6)}`;
    const finalRow: LiveRow = {
      id,
      role,
      speaker: t.speaker,
      text: t.text,
      isFinal: true,
    };
    setRows((prev) => [...prev.filter((r) => r.id !== "partial"), finalRow]);

    const sid = sessionIdRef.current;
    if (sid) {
      const u: Utterance = {
        id,
        sessionId: sid,
        role,
        speaker: t.speaker,
        text: t.text,
        start: t.start,
        end: t.end,
        createdAt: Date.now(),
      };
      addUtterance(u).catch(() => {});
    }

    if (role === "them") {
      // 실시간 한국어 번역
      llmComplete(translateEnKoReq(t.text))
        .then((ko) => {
          setRows((prev) =>
            prev.map((r) => (r.id === id ? { ...r, translation: ko } : r)),
          );
          if (sid) updateUtterance(id, { translation: ko }).catch(() => {});
        })
        .catch(() => {});

      // 질문 감지 → 답변 칩
      llmComplete(isQuestionReq(t.text))
        .then(async (yn) => {
          if (!yn.trim().toUpperCase().startsWith("Y")) return;
          if (lastChipForRef.current === id) return;
          lastChipForRef.current = id;
          const ctx = rowsRef.current
            .filter((r) => r.isFinal)
            .slice(-10)
            .map((r) => `${r.role === "them" ? "Them" : "Me"}: ${r.text}`)
            .join("\n");
          try {
            const raw = await llmComplete(replyChipsReq(t.text, ctx));
            const parsed = tryParseJsonArray(raw);
            if (parsed) {
              setChips(
                parsed
                  .slice(0, 3)
                  .map((text, i) => ({ id: `${id}:${i}`, text })),
              );
            }
          } catch {
            /* ignore */
          }
        })
        .catch(() => {});
    }
  }, []);

  const stopRef = useRef<() => Promise<void>>(async () => {});

  const start = useCallback(async () => {
    try {
      setStatus("세션 시작 중…");
      const session = await createSession(
        new Date().toLocaleString("ko-KR", { hour12: false }),
      );
      sessionIdRef.current = session.id;
      setRows([]);
      setChips([]);
      setSummary("");
      speakerMapRef.current = new Map();

      setStatus("토큰 요청 중…");
      const token = await fetchDeepgramToken();

      setStatus("마이크 권한 요청 중…");
      const capture = await startAudioCapture((pcm) => {
        dgRef.current?.send(pcm);
      });
      captureRef.current = capture;

      setStatus("Deepgram 연결 중…");
      const dg = new DeepgramClient(
        { token, diarize: true, language: "multi" },
        {
          onTranscript: handleTranscript,
          onOpen: () => setStatus("녹음 중"),
          onClose: () => setStatus("연결 끊김 — 재시도 중"),
          onError: (e) => console.warn("[dg]", e),
        },
      );
      dg.connect();
      dgRef.current = dg;

      await acquireWakeLock();
      setRunning(true);
    } catch (e) {
      console.error(e);
      setStatus(`오류: ${(e as Error).message}`);
      await stopRef.current();
    }
  }, [handleTranscript]);

  const stop = useCallback(async () => {
    setStatus("종료 중…");
    try {
      dgRef.current?.close();
    } catch {
      /* ignore */
    }
    dgRef.current = null;
    try {
      await captureRef.current?.stop();
    } catch {
      /* ignore */
    }
    captureRef.current = null;
    await releaseWakeLock();
    setRunning(false);

    const sid = sessionIdRef.current;
    if (sid) {
      const transcriptText = rowsRef.current
        .filter((r) => r.isFinal)
        .map((r) => `[${r.role === "them" ? "THEM" : "ME"}] ${r.text}`)
        .join("\n");
      if (transcriptText.length > 0) {
        setStatus("요약 생성 중…");
        try {
          const s = await llmComplete(summarizeReq(transcriptText));
          setSummary(s);
          await endSession(sid, s);
        } catch {
          await endSession(sid);
        }
      } else {
        await endSession(sid);
      }
      sessionIdRef.current = null;
    }
    setStatus("대기");
  }, []);

  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  // KO 입력 → EN 번역 (500ms 디바운스)
  useEffect(() => {
    if (!koInput.trim()) {
      setKoTranslation("");
      return;
    }
    if (koDebounceRef.current) window.clearTimeout(koDebounceRef.current);
    koDebounceRef.current = window.setTimeout(() => {
      koAbortRef.current?.abort();
      const ctrl = new AbortController();
      koAbortRef.current = ctrl;
      llmComplete(translateKoEnReq(koInput, koTone), ctrl.signal)
        .then((en) => setKoTranslation(en.trim()))
        .catch(() => {});
    }, 500);
    return () => {
      if (koDebounceRef.current) window.clearTimeout(koDebounceRef.current);
    };
  }, [koInput, koTone]);

  const useChip = (c: Chip) => {
    setKoTranslation(c.text);
    setKoInput("");
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b border-slate-800 px-4 py-2">
        {!running ? (
          <button
            className="rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-black"
            onClick={start}
          >
            미팅 시작
          </button>
        ) : (
          <button
            className="rounded-full bg-rose-500 px-4 py-2 text-sm font-semibold text-white"
            onClick={stop}
          >
            종료
          </button>
        )}
        <span className="ml-auto text-xs text-slate-400">{status}</span>
      </header>

      <div
        ref={scrollRef}
        className="flex-1 space-y-2 overflow-y-auto px-3 py-3"
      >
        {rows.map((r) => (
          <Bubble key={r.id} row={r} />
        ))}
        {summary && (
          <div className="mt-4 rounded-lg border border-slate-700 bg-slate-800 p-3 text-sm">
            <div className="mb-1 text-xs font-semibold text-emerald-400">
              요약
            </div>
            <pre className="whitespace-pre-wrap font-sans text-slate-100">
              {summary}
            </pre>
          </div>
        )}
      </div>

      {chips.length > 0 && (
        <div className="border-t border-slate-800 px-3 py-2">
          <div className="mb-1 text-xs text-slate-400">추천 답변</div>
          <div className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <button
                key={c.id}
                onClick={() => useChip(c)}
                className="rounded-full bg-indigo-500/20 px-3 py-1.5 text-sm text-indigo-200"
              >
                {c.text}
              </button>
            ))}
          </div>
        </div>
      )}

      <footer className="border-t border-slate-800 p-3">
        <div className="mb-2 flex items-center gap-2 text-xs">
          <span className="text-slate-400">내가 할 말 (한국어)</span>
          <div className="ml-auto flex gap-1">
            <button
              className={`rounded px-2 py-0.5 ${
                koTone === "casual"
                  ? "bg-slate-700 text-white"
                  : "text-slate-400"
              }`}
              onClick={() => setKoTone("casual")}
            >
              캐주얼
            </button>
            <button
              className={`rounded px-2 py-0.5 ${
                koTone === "formal"
                  ? "bg-slate-700 text-white"
                  : "text-slate-400"
              }`}
              onClick={() => setKoTone("formal")}
            >
              정중
            </button>
          </div>
        </div>
        <textarea
          value={koInput}
          onChange={(e) => setKoInput(e.target.value)}
          placeholder="한국어로 입력 → 영어로 변환"
          className="w-full resize-none rounded-lg bg-slate-800 p-2 text-sm outline-none"
          rows={2}
        />
        {koTranslation && (
          <div className="mt-2 rounded-lg bg-slate-800/60 p-3 text-lg leading-snug text-white">
            {koTranslation}
            <button
              onClick={() =>
                navigator.clipboard?.writeText(koTranslation).catch(() => {})
              }
              className="ml-2 align-middle text-xs text-slate-400"
            >
              복사
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}

function Bubble({ row }: { row: LiveRow }) {
  const mine = row.role === "me" || row.role === "me-typed";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
          mine
            ? "bg-indigo-500/25 text-indigo-50"
            : "bg-slate-800 text-slate-100"
        } ${row.isFinal ? "" : "opacity-60 italic"}`}
      >
        <div className="text-xs text-slate-400">
          {mine ? "나" : "상대"}
          {row.speaker !== undefined ? ` · spk ${row.speaker}` : ""}
        </div>
        <div>{row.text}</div>
        {row.translation && (
          <div className="mt-1 text-xs text-emerald-300">{row.translation}</div>
        )}
      </div>
    </div>
  );
}

function tryParseJsonArray(s: string): string[] | null {
  const start = s.indexOf("[");
  const end = s.lastIndexOf("]");
  if (start === -1 || end === -1) return null;
  try {
    const arr = JSON.parse(s.slice(start, end + 1));
    if (Array.isArray(arr) && arr.every((x) => typeof x === "string"))
      return arr;
  } catch {
    /* ignore */
  }
  return null;
}
