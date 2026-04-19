// IndexedDB via idb. 세션 단위로 저장: 발화 + 요약 + 표현.

import { openDB, type DBSchema, type IDBPDatabase } from "idb";

export type UtteranceRole = "them" | "me" | "me-typed";

export type Utterance = {
  id: string;
  sessionId: string;
  role: UtteranceRole;
  speaker: number | undefined;
  text: string;
  translation?: string;
  start: number;
  end: number;
  createdAt: number;
};

export type Session = {
  id: string;
  title: string;
  startedAt: number;
  endedAt?: number;
  summary?: string;
};

interface Schema extends DBSchema {
  sessions: {
    key: string;
    value: Session;
    indexes: { "by-startedAt": number };
  };
  utterances: {
    key: string;
    value: Utterance;
    indexes: { "by-session": string };
  };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;

function db() {
  if (!dbp) {
    dbp = openDB<Schema>("smooth", 1, {
      upgrade(db) {
        const s = db.createObjectStore("sessions", { keyPath: "id" });
        s.createIndex("by-startedAt", "startedAt");
        const u = db.createObjectStore("utterances", { keyPath: "id" });
        u.createIndex("by-session", "sessionId");
      },
    });
  }
  return dbp;
}

export async function createSession(title: string): Promise<Session> {
  const s: Session = {
    id: crypto.randomUUID(),
    title,
    startedAt: Date.now(),
  };
  (await db()).put("sessions", s);
  return s;
}

export async function endSession(id: string, summary?: string) {
  const d = await db();
  const s = await d.get("sessions", id);
  if (!s) return;
  s.endedAt = Date.now();
  if (summary) s.summary = summary;
  await d.put("sessions", s);
}

export async function addUtterance(u: Utterance) {
  (await db()).put("utterances", u);
}

export async function updateUtterance(
  id: string,
  patch: Partial<Utterance>,
) {
  const d = await db();
  const cur = await d.get("utterances", id);
  if (!cur) return;
  await d.put("utterances", { ...cur, ...patch });
}

export async function listSessions(): Promise<Session[]> {
  const d = await db();
  const all = await d.getAllFromIndex("sessions", "by-startedAt");
  return all.reverse();
}

export async function getSession(id: string): Promise<Session | undefined> {
  return (await db()).get("sessions", id);
}

export async function listUtterances(sessionId: string): Promise<Utterance[]> {
  const d = await db();
  const all = await d.getAllFromIndex("utterances", "by-session", sessionId);
  return all.sort((a, b) => a.createdAt - b.createdAt);
}
