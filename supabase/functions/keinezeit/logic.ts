/**
 * Reine Logik der Freigabe-Funktion (ohne Datenbank und Netz), damit sie testbar ist.
 * Wird von index.ts (Deno, Supabase Edge Function) und von den Jest-Tests der App benutzt.
 */

export const MINUTE_OPTIONS = [10, 15, 30, 45, 60, 90, 120];
export const REQUEST_COOLDOWN_MINUTES = 10;
export const MAX_REQUESTS_PER_DAY = 10;
export const MAX_DEVICES_PER_EMAIL_PER_DAY = 5;
export const MAX_MESSAGE_LENGTH = 200;
export const MAX_NAME_LENGTH = 40;

export type RequestStatus = 'pending' | 'approved' | 'denied';

export type TimeRequestRow = {
  id: string;
  wanted_minutes: number;
  message: string | null;
  status: RequestStatus;
  granted_minutes: number | null;
  created_at: string;
  expires_at: string;
  decided_at: string | null;
  delivered_at: string | null;
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.trim().length <= 254;
}

export function cleanName(name: unknown): string {
  const n = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH) : '';
  return n || 'Dein Kind';
}

export function cleanMessage(msg: unknown): string | null {
  if (typeof msg !== 'string') return null;
  const m = msg.replace(/\s+/g, ' ').trim().slice(0, MAX_MESSAGE_LENGTH);
  return m || null;
}

export function isValidMinutes(m: unknown): m is number {
  return typeof m === 'number' && MINUTE_OPTIONS.includes(m);
}

/** Ende der Gültigkeit: vom Handy gesendet (Ende des Tages bzw. der Woche), aber höchstens 8 Tage */
export function clampExpiry(expiresAt: unknown, now: number): number {
  const t = typeof expiresAt === 'string' ? Date.parse(expiresAt) : NaN;
  const max = now + 8 * 86_400_000;
  if (!Number.isFinite(t) || t <= now) throw new ApiError(400, 'bad-expiry', 'Ungültiges Ablaufdatum.');
  return Math.min(t, max);
}

/** Darf das Kind jetzt eine neue Anfrage schicken? (letzte Anfragen, neueste zuerst) */
export function canRequest(recent: Pick<TimeRequestRow, 'status' | 'created_at' | 'expires_at'>[], now: number) {
  const open = recent.find((r) => r.status === 'pending' && Date.parse(r.expires_at) > now);
  if (open && now - Date.parse(open.created_at) < REQUEST_COOLDOWN_MINUTES * 60_000) {
    return { ok: false as const, reason: 'cooldown' as const };
  }
  const today = recent.filter((r) => now - Date.parse(r.created_at) < 86_400_000);
  if (today.length >= MAX_REQUESTS_PER_DAY) return { ok: false as const, reason: 'too-many' as const };
  return { ok: true as const };
}

/** Was das Handy des Kindes über seine Anfragen erfährt */
export function summarizeForDevice(rows: TimeRequestRow[], now: number) {
  const live = rows.filter((r) => Date.parse(r.expires_at) > now);
  const pending = live.find((r) => r.status === 'pending') ?? null;
  return {
    pending: pending
      ? { id: pending.id, wantedMinutes: pending.wanted_minutes, createdAt: pending.created_at }
      : null,
    answers: live
      .filter((r) => r.status !== 'pending' && !r.delivered_at)
      .map((r) => ({
        id: r.id,
        approved: r.status === 'approved',
        minutes: r.status === 'approved' ? r.granted_minutes ?? 0 : 0,
        decidedAt: r.decided_at,
      })),
  };
}

/** Darf ein Elternteil diese Anfrage noch beantworten? */
export function checkDecidable(row: Pick<TimeRequestRow, 'status' | 'expires_at'>, now: number) {
  if (row.status !== 'pending') throw new ApiError(409, 'already-answered', 'Diese Anfrage ist schon beantwortet.');
  if (Date.parse(row.expires_at) <= now) throw new ApiError(410, 'expired', 'Diese Anfrage ist abgelaufen.');
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function formatMinutes(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} Min.`;
  return r === 0 ? `${h} Std.` : `${h} Std. ${r} Min.`;
}

/** Die E-Mail an die Eltern (Text und HTML) */
export function buildParentMail(opts: {
  childName: string;
  wantedMinutes: number;
  message: string | null;
  link: string;
}) {
  const { childName, wantedMinutes, message, link } = opts;
  const subject = `${childName} bittet um ${formatMinutes(wantedMinutes)} mehr Bildschirmzeit`;
  const text = [
    `Hallo,`,
    ``,
    `${childName} hat die Bildschirmzeit aufgebraucht und bittet um ${formatMinutes(wantedMinutes)} mehr.`,
    message ? `Nachricht: „${message}“` : null,
    ``,
    `Hier entscheidest du, wie viel Zeit ${childName} bekommt (oder lehnst ab):`,
    link,
    ``,
    `Die Zeit kommt sofort auf dem Handy an. Der Link gilt nur für diese eine Anfrage.`,
    ``,
    `Keine Zeit – nutz deine zeit.`,
  ]
    .filter((l) => l !== null)
    .join('\n');
  const n = escapeHtml(childName);
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#E6DCC6;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1D2E4D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E6DCC6;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#F2EBDD;border-radius:16px;overflow:hidden">
<tr><td style="background:#1D2E4D;padding:28px 28px 24px;color:#EFE6D2">
<div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#C9B68E">Keine Zeit</div>
<div style="font-family:Georgia,serif;font-size:26px;line-height:1.25;margin-top:8px">${n} bittet um ${formatMinutes(wantedMinutes)} mehr</div>
</td></tr>
<tr><td style="padding:24px 28px 8px;font-size:16px;line-height:1.5">
<p style="margin:0 0 12px">${n} hat die Bildschirmzeit aufgebraucht und fragt dich nach mehr Zeit.</p>
${message ? `<p style="margin:0 0 12px;padding:12px 14px;background:#E6DCC6;border-radius:10px">„${escapeHtml(message)}“</p>` : ''}
<p style="margin:0 0 20px">Du entscheidest, wie viel. Die Zeit kommt sofort auf dem Handy an.</p>
<a href="${escapeHtml(link)}" style="display:inline-block;background:#1D2E4D;color:#EFE6D2;text-decoration:none;font-weight:600;padding:14px 26px;border-radius:999px">Zeit festlegen</a>
</td></tr>
<tr><td style="padding:20px 28px 28px;font-size:13px;color:#6B6550">Der Link gilt nur für diese Anfrage. Wenn du nichts tust, bekommt ${n} keine zusätzliche Zeit.</td></tr>
</table>
<div style="font-size:12px;color:#6B6550;margin-top:16px">Keine Zeit – nutz deine zeit.</div>
</td></tr></table></body></html>`;
  return { subject, text, html };
}

export function parentLink(baseUrl: string, requestId: string, token: string): string {
  return `${baseUrl.replace(/#.*$/, '')}#r=${encodeURIComponent(requestId)}&t=${encodeURIComponent(token)}`;
}
