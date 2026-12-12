import {
  fixedBlocks,
  lessonsToBlocks,
  normalizeIcalUrl,
  parseIcs,
  sampleIcs,
  SchoolBlock,
  SchoolSettings,
  upcomingBlocks,
} from '../logic/school';
import type { ScreenTimeAdapter } from '../platform/types';
import { SchoolPlanCache, storage } from '../storage';

/** Stundenplan höchstens alle 2 Stunden neu laden (Ausfälle kommen so am selben Tag noch an) */
export const SCHOOL_REFRESH_MS = 2 * 60 * 60_000;
/** Adresse, die in der Vorschau den Beispiel-Stundenplan lädt */
export const DEMO_ICAL_URL = 'https://beispielschule.webuntis.com/WebUntis/Ical.do?testplan';

export type SchoolStatus = {
  school: SchoolSettings;
  blocks: SchoolBlock[];
  cache: SchoolPlanCache | null;
};

/** Lädt den Stundenplan aus WebUntis (iCal-Link). In der Vorschau kommt der Beispielplan. */
export async function fetchLessons(url: string, demo: boolean, now: Date) {
  if (demo || normalizeIcalUrl(url) === DEMO_ICAL_URL) return parseIcs(sampleIcs(now));
  const res = await fetch(normalizeIcalUrl(url), { headers: { Accept: 'text/calendar' } });
  if (!res.ok) throw new Error(`WebUntis antwortet nicht (Fehler ${res.status}). Ist der Link noch gültig?`);
  const text = await res.text();
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Unter diesem Link liegt kein Stundenplan (kein iCal-Kalender).');
  return parseIcs(text);
}

/**
 * Holt (wenn nötig) den Stundenplan, bildet die Unterrichts-Blöcke und gibt sie ans Handy weiter.
 * Ohne Internet gelten die zuletzt geladenen Zeiten weiter.
 */
export async function syncSchool(
  adapter: ScreenTimeAdapter,
  now: Date,
  { demo = false, force = false }: { demo?: boolean; force?: boolean } = {},
): Promise<SchoolStatus> {
  let school = await storage.loadSchool();
  let cache = await storage.loadSchoolPlan();
  // Eine Änderung, deren Montag gekommen ist, gilt ab jetzt
  const pending = await storage.loadPendingSchool();
  if (pending && now.getTime() >= pending.from) {
    const urlChanged = pending.school.icalUrl !== school.icalUrl;
    school = pending.school;
    await storage.saveSchool(school);
    await storage.clearPendingSchool();
    if (urlChanged) {
      cache = null;
      force = true;
    }
  }
  if (!school.enabled) {
    await adapter.setSchoolBlocks([]);
    return { school, blocks: [], cache };
  }
  let all: SchoolBlock[];
  if (school.source === 'fixed') {
    all = fixedBlocks(school, now);
  } else {
    const t = now.getTime();
    // Nach einem Fehler (z. B. kein Internet) erst nach 15 Minuten erneut versuchen
    const retryBlocked = !!cache?.triedAt && t - cache.triedAt < 15 * 60_000 && t >= cache.triedAt;
    const stale =
      force || !cache || ((t - cache.fetchedAt > SCHOOL_REFRESH_MS || t < cache.fetchedAt) && !retryBlocked);
    if (stale && school.icalUrl) {
      try {
        const lessons = await fetchLessons(school.icalUrl, demo, now);
        cache = {
          fetchedAt: now.getTime(),
          lessons: lessons.length,
          cancelled: lessons.filter((l) => l.cancelled).length,
          blocks: lessonsToBlocks(lessons, school.freeGapMinutes),
        };
      } catch (e: any) {
        cache = { ...(cache ?? { fetchedAt: 0, lessons: 0, cancelled: 0, blocks: [] }), error: String(e?.message ?? e), triedAt: now.getTime() };
      }
      await storage.saveSchoolPlan(cache);
    }
    all = cache?.blocks ?? [];
  }
  const blocks = upcomingBlocks(all, now);
  await adapter.setSchoolBlocks(blocks);
  return { school, blocks, cache };
}
