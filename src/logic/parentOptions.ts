import type { AppLimit } from '../platform/types';
import { dateKey } from './rules';

/**
 * Eltern-Optionen: jederzeit mit dem Bildschirmcode änderbar,
 * unabhängig von der Sperrfrist der Einstellungen.
 */
export type ParentOptions = {
  /** Ungenutzte Zeit wandert in den nächsten Tag bzw. die nächste Woche */
  rollover: boolean;
  /** Eigene Tageslimits für einzelne Apps */
  appLimits: AppLimit[];
  /** Verlängerung der eigenen App-Zeit, gilt nur an diesem Tag (App-Id -> Minuten) */
  appExtra?: { dayKey: string; minutes: Record<string, number> };
};

/** Minuten, um die ein Elternteil die eigene Zeit dieser App heute verlängert hat */
export function appExtraToday(o: ParentOptions, id: string, now: Date): number {
  return o.appExtra && o.appExtra.dayKey === dateKey(now) ? o.appExtra.minutes[id] ?? 0 : 0;
}

/** Verlängert die eigene Zeit einer App für heute (zählt zu früheren Verlängerungen von heute dazu) */
export function addAppExtra(o: ParentOptions, id: string, minutes: number, now: Date): ParentOptions {
  const key = dateKey(now);
  const current = o.appExtra && o.appExtra.dayKey === key ? o.appExtra.minutes : {};
  return { ...o, appExtra: { dayKey: key, minutes: { ...current, [id]: (current[id] ?? 0) + minutes } } };
}

/** Was das System durchsetzen soll: eigene App-Zeiten inklusive der Verlängerung von heute */
export function effectiveAppLimits(o: ParentOptions, now: Date): AppLimit[] {
  return o.appLimits.map((l) => ({ ...l, extraToday: appExtraToday(o, l.id, now) }));
}

/** Minuten, um die ein Elternteil die eigene App-Zeit verlängern kann */
export const APP_EXTRA_OPTIONS = [15, 30, 60];

export const DEFAULT_PARENT_OPTIONS: ParentOptions = { rollover: false, appLimits: [] };

export const APP_LIMIT_OPTIONS = [15, 30, 45, 60, 90, 120];

export function normalizeParentOptions(o: Partial<ParentOptions> | null | undefined): ParentOptions {
  const extra = o?.appExtra;
  return {
    ...(extra && typeof extra.dayKey === 'string' && extra.minutes && typeof extra.minutes === 'object'
      ? { appExtra: { dayKey: extra.dayKey, minutes: extra.minutes } }
      : {}),
    rollover: !!o?.rollover,
    appLimits: Array.isArray(o?.appLimits)
      ? o!.appLimits.filter((l) => l && typeof l.id === 'string' && l.minutes > 0)
      : [],
  };
}

/** Setzt (oder ersetzt) Einzel-Limits für die gewählten Apps */
export function upsertAppLimits(current: AppLimit[], apps: { id: string; label: string }[], minutes: number): AppLimit[] {
  const ids = new Set(apps.map((a) => a.id));
  const rest = current.filter((l) => !ids.has(l.id));
  return [...rest, ...apps.map((a) => ({ id: a.id, label: a.label, minutes }))].sort((a, b) =>
    a.label.localeCompare(b.label, 'de'),
  );
}

export function removeAppLimit(current: AppLimit[], id: string): AppLimit[] {
  return current.filter((l) => l.id !== id);
}

/** Merkt sich, wie viel im laufenden Zeitraum erlaubt war (für den Übertrag) */
export type PeriodLog = { key: string; allowed: number };
