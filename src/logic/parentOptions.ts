import type { AppLimit } from '../platform/types';

/**
 * Eltern-Optionen: jederzeit mit dem Bildschirmcode änderbar,
 * unabhängig von der Sperrfrist der Einstellungen.
 */
export type ParentOptions = {
  /** Ungenutzte Zeit wandert in den nächsten Tag bzw. die nächste Woche */
  rollover: boolean;
  /** Eigene Tageslimits für einzelne Apps */
  appLimits: AppLimit[];
};

export const DEFAULT_PARENT_OPTIONS: ParentOptions = { rollover: false, appLimits: [] };

export const APP_LIMIT_OPTIONS = [15, 30, 45, 60, 90, 120];

export function normalizeParentOptions(o: Partial<ParentOptions> | null | undefined): ParentOptions {
  return {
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
