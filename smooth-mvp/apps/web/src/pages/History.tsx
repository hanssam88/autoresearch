import { useEffect, useState } from "react";
import {
  listSessions,
  listUtterances,
  type Session,
  type Utterance,
} from "../lib/db";

export function History() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selected, setSelected] = useState<Session | null>(null);
  const [utterances, setUtterances] = useState<Utterance[]>([]);

  useEffect(() => {
    listSessions().then(setSessions);
  }, []);

  useEffect(() => {
    if (!selected) return;
    listUtterances(selected.id).then(setUtterances);
  }, [selected]);

  if (selected) {
    return (
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 border-b border-slate-800 px-4 py-2">
          <button
            onClick={() => setSelected(null)}
            className="text-sm text-slate-300"
          >
            ← 목록
          </button>
          <span className="ml-2 text-sm font-semibold">{selected.title}</span>
        </header>
        <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
          {selected.summary && (
            <div className="rounded-lg border border-slate-700 bg-slate-800 p-3 text-sm">
              <div className="mb-1 text-xs font-semibold text-emerald-400">
                요약
              </div>
              <pre className="whitespace-pre-wrap font-sans text-slate-100">
                {selected.summary}
              </pre>
            </div>
          )}
          {utterances.map((u) => {
            const mine = u.role === "me" || u.role === "me-typed";
            return (
              <div
                key={u.id}
                className={`flex ${mine ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    mine
                      ? "bg-indigo-500/25 text-indigo-50"
                      : "bg-slate-800 text-slate-100"
                  }`}
                >
                  <div className="text-xs text-slate-400">
                    {mine ? "나" : "상대"}
                  </div>
                  <div>{u.text}</div>
                  {u.translation && (
                    <div className="mt-1 text-xs text-emerald-300">
                      {u.translation}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto px-3 py-3">
      {sessions.length === 0 && (
        <div className="mt-20 text-center text-slate-500">
          아직 세션이 없습니다.
        </div>
      )}
      <ul className="space-y-2">
        {sessions.map((s) => (
          <li key={s.id}>
            <button
              onClick={() => setSelected(s)}
              className="flex w-full flex-col rounded-lg border border-slate-800 bg-slate-800/40 px-3 py-2 text-left"
            >
              <span className="text-sm font-medium">{s.title}</span>
              <span className="text-xs text-slate-400">
                {new Date(s.startedAt).toLocaleString("ko-KR")}
                {s.endedAt
                  ? ` · ${Math.round((s.endedAt - s.startedAt) / 60000)}분`
                  : " · 진행 중"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
