/**
 * Schul-Modus: Während des Unterrichts sind alle Apps gesperrt (Telefon und Notruf bleiben immer frei).
 *
 * Quelle ist entweder der Stundenplan aus WebUntis (privater iCal-Link aus dem WebUntis-Profil)
 * oder feste Schulzeiten. Aus den Stunden werden Sperr-Blöcke gebildet:
 * - ausgefallene Stunden zählen nicht,
 * - kurze Pausen zwischen zwei Stunden bleiben gesperrt,
 * - lange Lücken (Freistunden, Mittagspause) sind frei.
 */

export type Lesson = { start: number; end: number; title: string; cancelled: boolean };
export type SchoolBlock = { start: number; end: number };

export type SchoolSettings = {
  enabled: boolean;
  source: 'webuntis' | 'fixed';
  /** Privater iCal-Link aus WebUntis (Profil > Freigaben > Kalender veröffentlichen) */
  icalUrl: string;
  /** Feste Schulzeiten: Wochentage 1 = Montag ... 5 = Freitag, Zeiten als Minuten ab Mitternacht */
  fixedDays: number[];
  fixedStart: number;
  fixedEnd: number;
  /** Lücken ab dieser Länge sind frei (Freistunde) */
  freeGapMinutes: number;
};

export const DEFAULT_SCHOOL: SchoolSettings = {
  enabled: false,
  source: 'webuntis',
  icalUrl: '',
  fixedDays: [1, 2, 3, 4, 5],
  fixedStart: 8 * 60,
  fixedEnd: 13 * 60 + 15,
  freeGapMinutes: 45,
};

/** Wie viele Tage im Voraus die Sperr-Blöcke an das Handy gegeben werden */
export const SCHOOL_DAYS_AHEAD = 14;

export function normalizeSchool(raw: Partial<SchoolSettings> | null | undefined): SchoolSettings {
  return { ...DEFAULT_SCHOOL, ...(raw ?? {}) };
}

/** webcal:// ist dasselbe wie https:// (Kalender-Apps nutzen webcal zum Abonnieren) */
export function normalizeIcalUrl(url: string): string {
  const u = url.trim();
  if (/^webcal:\/\//i.test(u)) return 'https://' + u.slice('webcal://'.length);
  return u;
}

export function isValidIcalUrl(url: string): boolean {
  return /^https:\/\/[^\s/]+\.[^\s/]+\/\S+$/i.test(normalizeIcalUrl(url));
}

/** Zeilen einer .ics-Datei: Fortsetzungszeilen (beginnen mit Leerzeichen/Tab) gehören zur vorherigen */
function unfold(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if ((raw.startsWith(' ') || raw.startsWith('\t')) && out.length) out[out.length - 1] += raw.slice(1);
    else if (raw.length) out.push(raw);
  }
  return out;
}

/** 20261214T080000Z (UTC) oder 20261214T080000 (Ortszeit, auch mit TZID) -> ms; Ganztags-Termine -> null */
export function parseIcsDate(value: string): number | null {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  const parts = [+y, +mo - 1, +d, +h, +mi, +(s ?? 0)] as const;
  // Zeiten mit TZID nehmen wir als Ortszeit des Handys (Schule und Schüler sind in derselben Zeitzone)
  return z ? Date.UTC(...parts) : new Date(...parts).getTime();
}

const CANCELLED_WORDS = /(entf[äa]llt|entfall|ausfall|f[äa]llt aus|cancel+ed)/i;

function unescape(v: string): string {
  return v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1');
}

/** Liest die Stunden aus einem iCal-Kalender (z. B. dem WebUntis-Stundenplan) */
export function parseIcs(text: string): Lesson[] {
  const lessons: Lesson[] = [];
  let cur: Record<string, string> | null = null;
  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') {
      cur = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (cur) {
        const start = cur.DTSTART ? parseIcsDate(cur.DTSTART) : null;
        const end = cur.DTEND ? parseIcsDate(cur.DTEND) : null;
        if (start != null && end != null && end > start) {
          const title = unescape(cur.SUMMARY ?? '');
          const text = `${title} ${unescape(cur.DESCRIPTION ?? '')}`;
          lessons.push({
            start,
            end,
            title,
            cancelled: (cur.STATUS ?? '').toUpperCase() === 'CANCELLED' || CANCELLED_WORDS.test(text),
          });
        }
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const name = line.slice(0, colon).split(';')[0].toUpperCase();
    if (!(name in cur)) cur[name] = line.slice(colon + 1);
  }
  return lessons.sort((a, b) => a.start - b.start);
}

function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Stunden -> Sperr-Blöcke (Ausfälle raus, kurze Pausen zu, Freistunden frei) */
export function lessonsToBlocks(lessons: Lesson[], freeGapMinutes = DEFAULT_SCHOOL.freeGapMinutes): SchoolBlock[] {
  const held = lessons.filter((l) => !l.cancelled).sort((a, b) => a.start - b.start);
  const blocks: SchoolBlock[] = [];
  for (const l of held) {
    const last = blocks[blocks.length - 1];
    if (
      last &&
      dayKey(last.start) === dayKey(l.start) &&
      l.start - last.end < freeGapMinutes * 60_000
    ) {
      last.end = Math.max(last.end, l.end);
    } else {
      blocks.push({ start: l.start, end: l.end });
    }
  }
  return blocks;
}

/** Feste Schulzeiten -> Blöcke für die nächsten Tage */
export function fixedBlocks(s: SchoolSettings, now: Date, days = SCHOOL_DAYS_AHEAD): SchoolBlock[] {
  const out: SchoolBlock[] = [];
  if (s.fixedEnd <= s.fixedStart) return out;
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const weekday = ((d.getDay() + 6) % 7) + 1; // 1 = Montag
    if (!s.fixedDays.includes(weekday)) continue;
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, s.fixedStart).getTime();
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, s.fixedEnd).getTime();
    out.push({ start, end });
  }
  return out;
}

/** Nur Blöcke, die noch nicht vorbei sind, höchstens SCHOOL_DAYS_AHEAD Tage im Voraus */
export function upcomingBlocks(blocks: SchoolBlock[], now: Date, days = SCHOOL_DAYS_AHEAD): SchoolBlock[] {
  const limit = now.getTime() + days * 24 * 60 * 60_000;
  return blocks.filter((b) => b.end > now.getTime() && b.start < limit).sort((a, b) => a.start - b.start);
}

/**
 * Montag 00:00 der kommenden Woche (Grundlage für changeStart). So kann niemand den Schul-Modus
 * spontan ausschalten, um im Unterricht ans Handy zu kommen.
 */
export function nextMonday(now: Date): number {
  const daysUntil = 7 - ((now.getDay() + 6) % 7); // Montag -> 7, Sonntag -> 1
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntil).getTime();
}

/**
 * Ab wann eine Änderung gilt: nach Ablauf der folgenden Woche (Montag danach), also mindestens 7 Tage.
 * Sonst könnte man sonntags abends ausschalten und montags im Unterricht frei haben.
 */
export function changeStart(now: Date): number {
  return nextMonday(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, now.getHours()));
}

/** Eine gespeicherte Änderung, die ab "from" gilt */
export type PendingSchool = { school: SchoolSettings; from: number };

const DAY_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** z. B. "Montag, 14.12." */
export function formatDateDe(ms: number): string {
  const d = new Date(ms);
  return `${DAY_LONG[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`;
}

export function activeBlock(blocks: SchoolBlock[], now: Date): SchoolBlock | null {
  const t = now.getTime();
  return blocks.find((b) => b.start <= t && t < b.end) ?? null;
}

export function nextBlock(blocks: SchoolBlock[], now: Date): SchoolBlock | null {
  const t = now.getTime();
  return blocks.filter((b) => b.start > t).sort((a, b) => a.start - b.start)[0] ?? null;
}

export function minutesToClock(m: number): string {
  const h = Math.floor(m / 60);
  const mi = m % 60;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

export function formatClock(ms: number): string {
  const d = new Date(ms);
  return minutesToClock(d.getHours() * 60 + d.getMinutes());
}

const WEEKDAYS = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];

/** "heute 08:00", "morgen 07:55" oder "Mo. 08:00" */
export function formatWhen(ms: number, now: Date): string {
  const d = new Date(ms);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day - today) / 86_400_000);
  const prefix = diff === 0 ? 'heute' : diff === 1 ? 'morgen' : WEEKDAYS[d.getDay()];
  return `${prefix} ${formatClock(ms)}`;
}

/** Beispiel-Stundenplan (Vorschau und Tests): eine Woche ab Montag dieser Woche, mit Pausen, Freistunde, Ausfall */
export function sampleIcs(now: Date): string {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = (d: Date, min: number) => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, min);
    return `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}T${pad(x.getHours())}${pad(x.getMinutes())}00`;
  };
  const periods = [
    [7 * 60 + 55, 8 * 60 + 40],
    [8 * 60 + 45, 9 * 60 + 30],
    [9 * 60 + 50, 10 * 60 + 35],
    [10 * 60 + 40, 11 * 60 + 25],
    [11 * 60 + 40, 12 * 60 + 25],
    [12 * 60 + 30, 13 * 60 + 15],
    [14 * 60, 14 * 60 + 45],
    [14 * 60 + 50, 15 * 60 + 35],
  ];
  const subjects = ['Mathe', 'Deutsch', 'Englisch', 'Bio', 'Sport', 'Geschichte', 'Chemie', 'Kunst'];
  const ev: string[] = [];
  for (let w = 0; w < 2; w++) {
    for (let day = 0; day < 5; day++) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + w * 7 + day);
      // Mo, Mi: bis zur 8. Stunde (mit Mittagspause), sonst bis zur 6. Stunde
      const count = day === 0 || day === 2 ? 8 : 6;
      for (let p = 0; p < count; p++) {
        const cancelled = day === 3 && p === 0; // Donnerstag 1. Stunde fällt aus
        ev.push(
          'BEGIN:VEVENT',
          `DTSTART;TZID=Europe/Berlin:${stamp(d, periods[p][0])}`,
          `DTEND;TZID=Europe/Berlin:${stamp(d, periods[p][1])}`,
          `SUMMARY:${subjects[(p + day) % subjects.length]}`,
          ...(cancelled ? ['STATUS:CANCELLED'] : []),
          'END:VEVENT',
        );
      }
    }
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Keine Zeit//Testplan//DE', ...ev, 'END:VCALENDAR'].join('\r\n');
}
