/**
 * Ablauf der Freigabe-Funktion, unabhängig von Supabase und Mailversand (dadurch testbar).
 * index.ts verbindet das mit der echten Datenbank und GMX.
 */
import {
  ApiError,
  buildParentMail,
  canRequest,
  checkDecidable,
  clampExpiry,
  cleanMessage,
  cleanName,
  isValidEmail,
  isValidMinutes,
  MAX_DEVICES_PER_EMAIL_PER_DAY,
  parentLink,
  summarizeForDevice,
  type TimeRequestRow,
} from './logic.ts';

export type DeviceRow = { id: string; secret_hash: string; parent_email: string; child_name: string };
export type FullRequestRow = TimeRequestRow & { device_id: string; token_hash: string };

/** Was die Funktion von der Datenbank braucht */
export interface Store {
  findDevice(id: string): Promise<DeviceRow | null>;
  countDevicesSince(email: string, sinceIso: string): Promise<number>;
  insertDevice(d: Omit<DeviceRow, 'id'>): Promise<string>;
  recentRequests(deviceId: string, limit: number): Promise<FullRequestRow[]>;
  insertRequest(r: {
    device_id: string;
    token_hash: string;
    wanted_minutes: number;
    message: string | null;
    expires_at: string;
  }): Promise<{ id: string; created_at: string }>;
  deleteRequest(id: string): Promise<void>;
  findRequest(id: string): Promise<(FullRequestRow & { child_name: string }) | null>;
  markDelivered(deviceId: string, ids: string[], atIso: string): Promise<void>;
  /** Setzt die Antwort nur, wenn die Anfrage noch offen ist. true = gesetzt */
  decide(id: string, status: 'approved' | 'denied', minutes: number | null, atIso: string): Promise<boolean>;
}

export type Mail = { subject: string; text: string; html: string };

export type Deps = {
  store: Store;
  sendMail: (to: string, mail: Mail) => Promise<void>;
  parentPageUrl: () => string;
  now?: () => number;
  log?: (...a: unknown[]) => void;
};

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
};

export function randomToken(bytes = 32): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Vergleich ohne Zeitunterschiede */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const uuid = (v: unknown) =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : null;

type Body = Record<string, unknown>;

export function makeActions(deps: Deps) {
  const { store } = deps;
  const now = deps.now ?? (() => Date.now());

  async function authDevice(body: Body) {
    const id = uuid(body.deviceId);
    const secret = typeof body.deviceSecret === 'string' ? body.deviceSecret : '';
    if (!id || !secret) throw new ApiError(401, 'auth', 'Gerät nicht angemeldet.');
    const d = await store.findDevice(id);
    if (!d || !safeEqual(d.secret_hash, await sha256(secret))) throw new ApiError(401, 'auth', 'Gerät nicht angemeldet.');
    return d;
  }

  async function requestByToken(body: Body) {
    const id = uuid(body.requestId);
    const token = typeof body.token === 'string' ? body.token : '';
    const notFound = new ApiError(404, 'not-found', 'Diese Anfrage gibt es nicht.');
    if (!id || !token) throw notFound;
    const r = await store.findRequest(id);
    if (!r || !safeEqual(r.token_hash, await sha256(token))) throw notFound;
    return r;
  }

  return {
    /** Bei der Einrichtung: Handy des Kindes meldet sich mit der Eltern-E-Mail an */
    async register(body: Body) {
      const email = typeof body.parentEmail === 'string' ? body.parentEmail.trim().toLowerCase() : '';
      if (!isValidEmail(email)) throw new ApiError(400, 'bad-email', 'Bitte eine gültige E-Mail-Adresse angeben.');
      const since = new Date(now() - 86_400_000).toISOString();
      if ((await store.countDevicesSince(email, since)) >= MAX_DEVICES_PER_EMAIL_PER_DAY) {
        throw new ApiError(429, 'too-many', 'Zu viele Anmeldungen mit dieser Adresse. Bitte morgen erneut.');
      }
      const secret = randomToken();
      const id = await store.insertDevice({
        secret_hash: await sha256(secret),
        parent_email: email,
        child_name: cleanName(body.childName),
      });
      return { deviceId: id, deviceSecret: secret };
    },

    /** Kind bittet um mehr Zeit: Anfrage speichern und Mail an die Eltern schicken */
    async request(body: Body) {
      const device = await authDevice(body);
      const t = now();
      if (!isValidMinutes(body.wantedMinutes)) throw new ApiError(400, 'bad-minutes', 'Ungültige Minutenzahl.');
      const expires = clampExpiry(body.expiresAt, t);
      const can = canRequest(await store.recentRequests(device.id, 20), t);
      if (!can.ok) {
        throw can.reason === 'cooldown'
          ? new ApiError(429, 'cooldown', 'Deine Eltern haben deine Anfrage schon. Warte ein paar Minuten.')
          : new ApiError(429, 'too-many', 'Heute wurden schon genug Anfragen geschickt.');
      }
      const token = randomToken();
      const message = cleanMessage(body.message);
      const row = await store.insertRequest({
        device_id: device.id,
        token_hash: await sha256(token),
        wanted_minutes: body.wantedMinutes,
        message,
        expires_at: new Date(expires).toISOString(),
      });
      try {
        const link = parentLink(deps.parentPageUrl(), row.id, token);
        await deps.sendMail(
          device.parent_email,
          buildParentMail({ childName: device.child_name, wantedMinutes: body.wantedMinutes, message, link }),
        );
      } catch (err) {
        await store.deleteRequest(row.id);
        deps.log?.('mail', err);
        throw new ApiError(502, 'mail', 'Die E-Mail konnte nicht verschickt werden. Bitte später erneut.');
      }
      return { requestId: row.id, createdAt: row.created_at };
    },

    /** Handy fragt nach: offene Anfrage und neue Antworten der Eltern */
    async status(body: Body) {
      const device = await authDevice(body);
      return summarizeForDevice(await store.recentRequests(device.id, 20), now());
    },

    /** Handy bestätigt, dass es die Antworten übernommen hat */
    async ack(body: Body) {
      const device = await authDevice(body);
      const ids = Array.isArray(body.ids) ? body.ids.map(uuid).filter((x): x is string => !!x).slice(0, 20) : [];
      if (ids.length > 0) await store.markDelivered(device.id, ids, new Date(now()).toISOString());
      return { ok: true };
    },

    /** Eltern-Seite: Anfrage anzeigen */
    async view(body: Body) {
      const r = await requestByToken(body);
      return {
        childName: r.child_name,
        wantedMinutes: r.wanted_minutes,
        message: r.message,
        status: r.status,
        grantedMinutes: r.granted_minutes,
        createdAt: r.created_at,
        expiresAt: r.expires_at,
        expired: Date.parse(r.expires_at) <= now(),
      };
    },

    /** Eltern-Seite: Minuten schenken (minutes) oder ablehnen (deny: true) */
    async decide(body: Body) {
      const r = await requestByToken(body);
      const t = now();
      checkDecidable(r, t);
      const deny = body.deny === true;
      if (!deny && !isValidMinutes(body.minutes)) throw new ApiError(400, 'bad-minutes', 'Ungültige Minutenzahl.');
      const minutes = deny ? null : (body.minutes as number);
      const done = await store.decide(r.id, deny ? 'denied' : 'approved', minutes, new Date(t).toISOString());
      if (!done) throw new ApiError(409, 'already-answered', 'Diese Anfrage ist schon beantwortet.');
      return { ok: true, status: deny ? 'denied' : 'approved', minutes: minutes ?? 0 };
    },
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8' } });

export function makeHandler(deps: Deps) {
  const actions = makeActions(deps) as Record<string, (b: Body) => Promise<unknown>>;
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'method', message: 'Nur POST.' }, 405);
    try {
      const body = (await req.json().catch(() => ({}))) as Body;
      const name = typeof body.action === 'string' ? body.action : '';
      const action = Object.prototype.hasOwnProperty.call(actions, name) ? actions[name] : undefined;
      if (!action) throw new ApiError(400, 'action', 'Unbekannte Aktion.');
      return json(await action(body));
    } catch (err) {
      if (err instanceof ApiError) return json({ error: err.code, message: err.message }, err.status);
      deps.log?.(err);
      return json({ error: 'server', message: 'Etwas ist schiefgelaufen. Bitte später erneut.' }, 500);
    }
  };
}
