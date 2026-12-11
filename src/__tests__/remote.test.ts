import { beforeEach, describe, expect, jest, test } from '@jest/globals';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-secure-store', () => {
  const mem = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => mem.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void mem.set(k, v),
    deleteItemAsync: async (k: string) => void mem.delete(k),
  };
});

type Call = { action: string; [k: string]: unknown };

function setup(responder: (body: Call, n: number) => { status: number; body: unknown }) {
  process.env.EXPO_PUBLIC_KEINEZEIT_API = 'https://test.supabase.co/functions/v1/keinezeit';
  jest.resetModules();
  const calls: Call[] = [];
  (globalThis as any).fetch = jest.fn(async (_url: unknown, init: any) => {
    const body = JSON.parse(init.body) as Call;
    calls.push(body);
    const r = responder(body, calls.length);
    return { ok: r.status < 400, status: r.status, json: async () => r.body } as Response;
  });
  const mod = require('../remote') as typeof import('../remote');
  const { storage } = require('../storage') as typeof import('../storage');
  return { calls, remote: mod.httpRemote, RemoteError: mod.RemoteError, storage };
}

const ident = { parentEmail: 'mama@gmx.de', childName: 'Lena' };

beforeEach(() => {
  jest.restoreAllMocks();
});

describe('Verbindung zum Freigabe-Server', () => {
  test('meldet sich einmal an und schickt dann die Anfrage', async () => {
    const { calls, remote, storage } = setup((b) =>
      b.action === 'register'
        ? { status: 200, body: { deviceId: 'dev-1', deviceSecret: 'geheim' } }
        : { status: 200, body: { requestId: 'r1' } },
    );
    await storage.clearAll();
    expect(remote.enabled).toBe(true);
    const expiresAt = new Date(Date.now() + 3600_000);
    await remote.request({ ...ident, wantedMinutes: 30, message: '  ', expiresAt });
    expect(calls.map((c) => c.action)).toEqual(['register', 'request']);
    expect(calls[0]).toMatchObject({ parentEmail: 'mama@gmx.de', childName: 'Lena' });
    expect(calls[1]).toMatchObject({ deviceId: 'dev-1', deviceSecret: 'geheim', wantedMinutes: 30 });
    expect(calls[1].message).toBeUndefined();
    expect(calls[1].expiresAt).toBe(expiresAt.toISOString());

    await remote.status(ident.parentEmail, ident.childName);
    expect(calls.map((c) => c.action)).toEqual(['register', 'request', 'status']); // keine zweite Anmeldung
  });

  test('ungültige Anmeldung: meldet sich neu an und versucht es noch einmal', async () => {
    let n = 0;
    const { calls, remote, storage } = setup((b) => {
      if (b.action === 'register') return { status: 200, body: { deviceId: `dev-${++n}`, deviceSecret: `s${n}` } };
      if (b.deviceId === 'dev-1') return { status: 401, body: { error: 'auth', message: 'Gerät nicht angemeldet.' } };
      return { status: 200, body: { pending: null, answers: [] } };
    });
    await storage.clearAll();
    const st = await remote.status(ident.parentEmail, ident.childName);
    expect(st).toEqual({ pending: null, answers: [] });
    expect(calls.map((c) => c.action)).toEqual(['register', 'status', 'register', 'status']);
  });

  test('Fehlermeldung des Servers kommt beim Kind an', async () => {
    const { remote, storage } = setup((b) =>
      b.action === 'register'
        ? { status: 200, body: { deviceId: 'dev-1', deviceSecret: 'x' } }
        : { status: 429, body: { error: 'cooldown', message: 'Deine Eltern haben deine Anfrage schon.' } },
    );
    await storage.clearAll();
    await expect(
      remote.request({ ...ident, wantedMinutes: 30, message: '', expiresAt: new Date(Date.now() + 1000) }),
    ).rejects.toThrow('Deine Eltern haben deine Anfrage schon.');
  });

  test('neue Eltern-Adresse: neue Anmeldung', async () => {
    let n = 0;
    const { calls, remote, storage } = setup((b) =>
      b.action === 'register'
        ? { status: 200, body: { deviceId: `dev-${++n}`, deviceSecret: 's' } }
        : { status: 200, body: { pending: null, answers: [] } },
    );
    await storage.clearAll();
    await remote.status('mama@gmx.de', 'Lena');
    await remote.status('papa@gmx.de', 'Lena');
    expect(calls.filter((c) => c.action === 'register').map((c) => c.parentEmail)).toEqual(['mama@gmx.de', 'papa@gmx.de']);
  });
});
