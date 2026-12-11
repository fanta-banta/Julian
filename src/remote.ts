/**
 * Verbindung zum Freigabe-Server (Supabase-Funktion "keinezeit").
 * Das Kind bittet um mehr Zeit, die Eltern bekommen eine E-Mail und entscheiden von überall.
 * Die Adresse kommt aus EXPO_PUBLIC_KEINEZEIT_API (eas.json / .env). Ohne Adresse ist die Funktion aus.
 */
import { storage } from './storage';

export type RemoteAnswer = { id: string; approved: boolean; minutes: number; decidedAt: string | null };
export type RemoteStatus = {
  pending: { id: string; wantedMinutes: number; createdAt: string } | null;
  answers: RemoteAnswer[];
};

export interface RemoteClient {
  /** Ist ein Server eingerichtet? */
  readonly enabled: boolean;
  /** Bittet die Eltern per E-Mail um mehr Zeit */
  request(input: {
    parentEmail: string;
    childName: string;
    wantedMinutes: number;
    message: string;
    expiresAt: Date;
  }): Promise<void>;
  status(parentEmail: string, childName: string): Promise<RemoteStatus>;
  ack(ids: string[]): Promise<void>;
}

export class RemoteError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

const API_URL = process.env.EXPO_PUBLIC_KEINEZEIT_API ?? '';

async function call<T>(body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new RemoteError('offline', 'Keine Internetverbindung. Bitte später noch einmal versuchen.');
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new RemoteError(json.error ?? 'server', json.message ?? 'Der Server antwortet gerade nicht.');
  return json as T;
}

/** Meldet das Handy einmal beim Server an (bzw. neu, wenn sich die Eltern-Adresse geändert hat) */
async function credentials(parentEmail: string, childName: string, retry = false) {
  const device = await storage.loadDevice();
  const secret = await storage.loadDeviceSecret();
  if (!retry && device && secret && device.parentEmail === parentEmail) {
    return { deviceId: device.deviceId, deviceSecret: secret };
  }
  const r = await call<{ deviceId: string; deviceSecret: string }>({ action: 'register', parentEmail, childName });
  await storage.saveDevice({ deviceId: r.deviceId, parentEmail }, r.deviceSecret);
  return r;
}

/** Führt eine Aktion aus; ist die Anmeldung ungültig geworden, wird einmal neu angemeldet */
async function authed<T>(parentEmail: string, childName: string, body: Record<string, unknown>): Promise<T> {
  try {
    return await call<T>({ ...body, ...(await credentials(parentEmail, childName)) });
  } catch (e) {
    if (e instanceof RemoteError && e.code === 'auth') {
      return call<T>({ ...body, ...(await credentials(parentEmail, childName, true)) });
    }
    throw e;
  }
}

let lastIdentity: { parentEmail: string; childName: string } | null = null;

export const httpRemote: RemoteClient = {
  enabled: API_URL.length > 0,
  async request({ parentEmail, childName, wantedMinutes, message, expiresAt }) {
    lastIdentity = { parentEmail, childName };
    await authed(parentEmail, childName, {
      action: 'request',
      wantedMinutes,
      message: message.trim() || undefined,
      expiresAt: expiresAt.toISOString(),
    });
  },
  async status(parentEmail, childName) {
    lastIdentity = { parentEmail, childName };
    return authed<RemoteStatus>(parentEmail, childName, { action: 'status' });
  },
  async ack(ids) {
    if (!lastIdentity || ids.length === 0) return;
    await authed(lastIdentity.parentEmail, lastIdentity.childName, { action: 'ack', ids });
  },
};

/**
 * Vorschau: kein Server. Die Anfrage bleibt offen, bis man in der Vorschau
 * "Eltern antworten" drückt (simuliert die Eltern-Seite).
 */
export function createDemoRemote(): RemoteClient & { answer(minutes: number | null): void } {
  let pending: RemoteStatus['pending'] = null;
  let answers: RemoteAnswer[] = [];
  let n = 0;
  return {
    enabled: true,
    async request({ wantedMinutes }) {
      if (pending) throw new RemoteError('cooldown', 'Deine Eltern haben deine Anfrage schon. Warte ein paar Minuten.');
      pending = { id: `demo-${++n}`, wantedMinutes, createdAt: new Date().toISOString() };
    },
    async status() {
      return { pending, answers };
    },
    async ack(ids) {
      answers = answers.filter((a) => !ids.includes(a.id));
    },
    answer(minutes) {
      if (!pending) return;
      answers = [
        ...answers,
        { id: pending.id, approved: minutes != null, minutes: minutes ?? 0, decidedAt: new Date().toISOString() },
      ];
      pending = null;
    },
  };
}
