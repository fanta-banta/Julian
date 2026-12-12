/**
 * Reine Logik der App (ohne React / native Abhängigkeiten), damit sie testbar ist.
 *
 * Annahmen (mit julian abzustimmen):
 * - Eine Woche beginnt am Montag 00:00 Uhr (lokale Zeit).
 * - "Änderungen erst am Ablauf der folgenden Woche": Wer in Woche N bestätigt,
 *   kann ab Montag 00:00 Uhr von Woche N+2 wieder ändern (also nach dem Sonntag der Folgewoche).
 * - 3 Tickets pro Woche, jedes gibt +10 Minuten für den Tag, an dem es eingelöst wird.
 *   Mehrere Tickets am selben Tag sind erlaubt. Nicht genutzte Tickets verfallen am Wochenende.
 * - Das Limit gilt für alle ausgewählten Apps zusammen (Ausnahme-Apps zählen nicht mit).
 * - Modus "Wochenguthaben": eine Gesamtzeit für Montag bis Sonntag, die man sich selbst einteilt.
 * - Von Eltern überwiesene Zeit gilt bis zum Ende des aktuellen Zeitraums (Tag bzw. Woche).
 */

/** Voreinstellung für Tickets (kann bei der Einrichtung geändert werden) */
export const TICKETS_PER_WEEK = 3;
export const TICKET_MINUTES = 10;
export const TICKET_COUNT_OPTIONS = [1, 2, 3, 4, 5, 6, 7];
export const TICKET_MINUTE_OPTIONS = [5, 10, 15, 20, 30];

export type TicketConfig = { perWeek: number; minutes: number };

export function isValidTicketConfig(c: TicketConfig): boolean {
  return TICKET_COUNT_OPTIONS.includes(c.perWeek) && TICKET_MINUTE_OPTIONS.includes(c.minutes);
}

/** Ticket-Einstellungen; ältere Einstellungen ohne Angabe bekommen 3 × 10 Min. */
export function ticketConfig(s: { ticketsPerWeek?: number; ticketMinutes?: number }): TicketConfig {
  return { perWeek: s.ticketsPerWeek ?? TICKETS_PER_WEEK, minutes: s.ticketMinutes ?? TICKET_MINUTES };
}
export type Mode = 'daily' | 'weekly';

export const LIMIT_RANGE: Record<Mode, { min: number; max: number; step: number; presets: number[]; initial: number }> = {
  daily: { min: 5, max: 12 * 60, step: 5, presets: [15, 30, 45, 60, 90, 120, 180], initial: 60 },
  weekly: { min: 30, max: 7 * 12 * 60, step: 30, presets: [180, 300, 420, 600, 840, 1200], initial: 420 },
};

export type AppSelection = {
  /** Anzahl ausgewählter Apps (iOS: plus Kategorien/Webseiten) */
  count: number;
  /** Kurzbeschreibung für die Anzeige, z. B. "Instagram, TikTok" */
  summary: string;
  /** Android: Paketnamen; Vorschau: Namen der Beispiel-Apps */
  packages?: string[];
  /** Anzeigenamen in gleicher Reihenfolge wie packages (Android / Vorschau) */
  labels?: string[];
};

export type Settings = {
  /** Tageslimit oder Wochenguthaben */
  mode: Mode;
  /** Minuten pro Tag (daily) bzw. pro Woche (weekly) */
  limitMinutes: number;
  selection: AppSelection;
  /** Apps, die nie gesperrt werden */
  exceptions: AppSelection | null;
  /** An diese Adresse geht die Bitte um mehr Zeit */
  parentEmail: string;
  /** Vorname des Kindes, steht in der E-Mail an die Eltern */
  childName: string;
  /** Tickets pro Woche (ältere Einstellungen: fehlt = 3) */
  ticketsPerWeek?: number;
  /** Minuten pro Ticket (ältere Einstellungen: fehlt = 10) */
  ticketMinutes?: number;

  /** ISO-Zeitpunkt der Bestätigung */
  confirmedAt: string;
  /** ISO-Zeitpunkt, ab dem Änderungen wieder möglich sind */
  lockedUntil: string;
};

export type TicketState = {
  /** Wochenschlüssel (Montag als YYYY-MM-DD) der Woche, zu der usedOn gehört */
  weekKey: string;
  /** Tage (YYYY-MM-DD), an denen je ein Ticket eingelöst wurde */
  usedOn: string[];
  /** Minuten je eingelöstem Ticket (gleiche Reihenfolge wie usedOn; fehlt bei älteren Daten = 10) */
  minutes?: number[];
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Lokales Datum als YYYY-MM-DD */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Montag 00:00 Uhr (lokal) der Woche, in der `d` liegt */
export function startOfWeek(d: Date): Date {
  const res = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const daysSinceMonday = (res.getDay() + 6) % 7; // So=0 -> 6, Mo=1 -> 0
  res.setDate(res.getDate() - daysSinceMonday);
  return res;
}

export function weekKey(d: Date): string {
  return dateKey(startOfWeek(d));
}

/** Zeitpunkt, ab dem Einstellungen wieder geändert werden dürfen. */
export function computeLockedUntil(confirmedAt: Date): Date {
  const res = startOfWeek(confirmedAt);
  res.setDate(res.getDate() + 14); // setDate bleibt bei Sommer-/Winterzeit auf 00:00
  return res;
}

export function isLocked(settings: Pick<Settings, 'lockedUntil'>, now: Date): boolean {
  return now.getTime() < new Date(settings.lockedUntil).getTime();
}

export type SettingsInput = {
  mode: Mode;
  limitMinutes: number;
  selection: AppSelection;
  exceptions: AppSelection | null;
  parentEmail: string;
  childName: string;
  ticketsPerWeek?: number;
  ticketMinutes?: number;
};

export function isValidEmail(email: string): boolean {
  const e = email.trim();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
}

export function createSettings(input: SettingsInput, now: Date): Settings {
  const { mode, limitMinutes, selection, exceptions } = input;
  if (!isValidEmail(input.parentEmail)) {
    throw new Error('Bitte eine gültige E-Mail-Adresse eines Elternteils angeben.');
  }
  if (!isValidLimit(limitMinutes, mode)) {
    throw new Error(`Ungültiges Zeitlimit: ${limitMinutes}`);
  }
  const tickets = ticketConfig(input);
  if (!isValidTicketConfig(tickets)) {
    throw new Error('Ungültige Ticket-Einstellung.');
  }
  if (selection.count < 1) {
    throw new Error('Mindestens eine App muss ausgewählt sein.');
  }
  return {
    mode,
    limitMinutes,
    selection,
    exceptions: exceptions && exceptions.count > 0 ? exceptions : null,
    parentEmail: input.parentEmail.trim().toLowerCase(),
    childName: input.childName.replace(/\s+/g, ' ').trim().slice(0, 40),
    ticketsPerWeek: tickets.perWeek,
    ticketMinutes: tickets.minutes,
    confirmedAt: now.toISOString(),
    lockedUntil: computeLockedUntil(now).toISOString(),
  };
}

export function isValidLimit(minutes: number, mode: Mode = 'daily'): boolean {
  const r = LIMIT_RANGE[mode];
  return Number.isInteger(minutes) && minutes >= r.min && minutes <= r.max;
}

export function clampLimit(minutes: number, mode: Mode = 'daily'): number {
  const r = LIMIT_RANGE[mode];
  return Math.min(r.max, Math.max(r.min, Math.round(minutes)));
}

/** Namen, die tatsächlich begrenzt werden: Auswahl ohne Ausnahmen */
export function limitedPackages(selection: AppSelection, exceptions: AppSelection | null): string[] {
  const exempt = new Set(exceptions?.packages ?? []);
  return (selection.packages ?? []).filter((p) => !exempt.has(p));
}

/** Schlüssel des aktuellen Zeitraums: Datum (Tag) bzw. Montag der Woche */
export function periodKey(mode: Mode, now: Date): string {
  return mode === 'weekly' ? weekKey(now) : dateKey(now);
}

/** Ende des aktuellen Zeitraums (Mitternacht bzw. Montag 00:00) */
export function periodEnd(mode: Mode, now: Date): Date {
  if (mode === 'weekly') {
    const end = startOfWeek(now);
    end.setDate(end.getDate() + 7);
    return end;
  }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

export function emptyTicketState(now: Date): TicketState {
  return { weekKey: weekKey(now), usedOn: [], minutes: [] };
}

const minutesAt = (state: TicketState, i: number) => state.minutes?.[i] ?? TICKET_MINUTES;

/** Bringt den Ticket-Stand auf die aktuelle Woche (neue Woche = wieder alle Tickets). */
/** Spielraum, bevor eine zurückgestellte Uhr als Trick gilt (Uhr-Korrekturen sind meist Sekunden) */
export const CLOCK_TOLERANCE_MS = 5 * 60_000;

/**
 * true, wenn die Uhr hinter die späteste je gesehene Zeit zurückgestellt wurde.
 * Sonst könnte man die Uhr vorstellen, neue Tickets holen und zurückstellen.
 */
export function clockWentBack(lastSeenMs: number | null | undefined, now: Date): boolean {
  return lastSeenMs != null && now.getTime() < lastSeenMs - CLOCK_TOLERANCE_MS;
}

export function normalizeTickets(state: TicketState | null | undefined, now: Date): TicketState {
  if (!state || state.weekKey !== weekKey(now)) {
    return emptyTicketState(now);
  }
  return state;
}

export function ticketsLeft(state: TicketState | null | undefined, now: Date, perWeek = TICKETS_PER_WEEK): number {
  return Math.max(0, perWeek - normalizeTickets(state, now).usedOn.length);
}

export function ticketsUsedToday(state: TicketState | null | undefined, now: Date): number {
  const today = dateKey(now);
  return normalizeTickets(state, now).usedOn.filter((d) => d === today).length;
}

export function bonusMinutesToday(state: TicketState | null | undefined, now: Date): number {
  const t = normalizeTickets(state, now);
  const today = dateKey(now);
  return t.usedOn.reduce((sum, d, i) => (d === today ? sum + minutesAt(t, i) : sum), 0);
}

/** Minuten aller in dieser Woche eingelösten Tickets */
export function bonusMinutesThisWeek(state: TicketState | null | undefined, now: Date): number {
  const t = normalizeTickets(state, now);
  return t.usedOn.reduce((sum, _d, i) => sum + minutesAt(t, i), 0);
}

/**
 * Zeit-Konto des aktuellen Zeitraums neben den Tickets:
 * minutes = von den Eltern überwiesen, carry = aus dem letzten Zeitraum übertragen (wenn die Eltern das erlauben).
 */
export type CreditState = { periodKey: string; minutes: number; carry?: number };

/** Von den Eltern überwiesene Minuten im aktuellen Zeitraum */
export function creditMinutes(mode: Mode, credits: CreditState | null | undefined, now: Date): number {
  return credits && credits.periodKey === periodKey(mode, now) ? credits.minutes : 0;
}

/** Aus dem letzten Zeitraum übertragene Minuten */
export function carryMinutes(mode: Mode, credits: CreditState | null | undefined, now: Date): number {
  return credits && credits.periodKey === periodKey(mode, now) ? credits.carry ?? 0 : 0;
}

export function addCredit(mode: Mode, credits: CreditState | null | undefined, minutes: number, now: Date): CreditState {
  return {
    periodKey: periodKey(mode, now),
    minutes: creditMinutes(mode, credits, now) + minutes,
    carry: carryMinutes(mode, credits, now),
  };
}

export function setCarry(mode: Mode, credits: CreditState | null | undefined, carry: number, now: Date): CreditState {
  return { periodKey: periodKey(mode, now), minutes: creditMinutes(mode, credits, now), carry };
}

/** Schlüssel des vorherigen Zeitraums (gestern bzw. letzte Woche) */
export function previousPeriodKey(mode: Mode, now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (mode === 'weekly' ? 7 : 1), 12);
  return periodKey(mode, d);
}

/**
 * Ungenutzte Zeit, die in den neuen Zeitraum wandert: erlaubt minus genutzt,
 * höchstens so viel wie ein ganzes Limit (damit sich nicht unbegrenzt etwas ansammelt).
 */
export function computeCarry(prevAllowed: number, prevUsed: number, limitMinutes: number): number {
  return Math.max(0, Math.min(limitMinutes, Math.floor(prevAllowed - prevUsed)));
}

/**
 * Zusätzliche Minuten im aktuellen Zeitraum:
 * Tickets (Tag: heute eingelöste, Woche: alle dieser Woche) + Zeit von den Eltern.
 */
export function bonusMinutesForPeriod(
  mode: Mode,
  tickets: TicketState | null | undefined,
  credits: CreditState | null | undefined,
  now: Date,
): number {
  const ticketMinutes =
    mode === 'weekly'
      ? bonusMinutesThisWeek(tickets, now)
      : bonusMinutesToday(tickets, now);
  return ticketMinutes + creditMinutes(mode, credits, now) + carryMinutes(mode, credits, now);
}

export function allowedMinutesToday(
  limitMinutes: number,
  state: TicketState | null | undefined,
  now: Date,
): number {
  return limitMinutes + bonusMinutesToday(state, now);
}

export type RedeemTicketResult =
  | { ok: true; state: TicketState }
  | { ok: false; reason: 'none-left' | 'limit-not-reached' };

/**
 * Löst ein Ticket ein. Tickets sind nur nutzbar, wenn die Tageszeit aufgebraucht ist.
 */
export function redeemTicket(
  state: TicketState | null | undefined,
  now: Date,
  limitReached: boolean,
  config: TicketConfig = { perWeek: TICKETS_PER_WEEK, minutes: TICKET_MINUTES },
): RedeemTicketResult {
  const current = normalizeTickets(state, now);
  if (current.usedOn.length >= config.perWeek) {
    return { ok: false, reason: 'none-left' };
  }
  if (!limitReached) {
    return { ok: false, reason: 'limit-not-reached' };
  }
  const minutes = current.usedOn.map((_d, i) => minutesAt(current, i));
  return {
    ok: true,
    state: {
      weekKey: current.weekKey,
      usedOn: [...current.usedOn, dateKey(now)],
      minutes: [...minutes, config.minutes],
    },
  };
}

const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** z. B. "Montag, 21.12.2026, 00:00 Uhr" */
export function formatDateTimeDe(d: Date): string {
  return `${WEEKDAYS[d.getDay()]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())} Uhr`;
}

/** z. B. "Montag, 21.12.2026" */
export function formatDayDe(d: Date): string {
  return `${WEEKDAYS[d.getDay()]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Letzter Tag der Sperre, z. B. "Sonntag, 20.12.2026" */
export function formatLastLockedDayDe(lockedUntil: Date): string {
  const last = new Date(lockedUntil);
  last.setDate(last.getDate() - 1);
  return formatDayDe(last);
}

export function formatMinutesDe(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} Min.`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h} Std.` : `${h} Std. ${rest} Min.`;
}
