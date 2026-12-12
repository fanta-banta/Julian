import type { AppSelection, Mode } from '../logic/rules';

export type PermissionStep = {
  key: string;
  title: string;
  description: string;
  granted: boolean;
};

export type TamperWarning = { kind: 'clock' | 'protection'; text: string };

/** Alles, was das System zum Durchsetzen der Regeln braucht */
export type EnforcementPlan = {
  mode: Mode;
  /** Minuten pro Tag bzw. pro Woche */
  limitMinutes: number;
  selection: AppSelection;
  exceptions: AppSelection | null;
  /** Summe der Zusatzminuten im aktuellen Zeitraum (Tickets + Eltern-Zeit) */
  bonusMinutes: number;
};

export interface ScreenTimeAdapter {
  /** false z. B. in Expo Go, im Web oder bei zu alter Systemversion */
  isAvailable(): boolean;
  unavailableReason(): string;
  /** Liste der nötigen Berechtigungen mit aktuellem Status */
  getPermissionSteps(): Promise<PermissionStep[]>;
  /**
   * Warnungen, wenn jemand versucht, die Sperre zu umgehen (Uhr verstellt, Schutz ausgeschaltet).
   * Optional: nur Android kann das erkennen.
   */
  getTamperWarnings?(): Promise<TamperWarning[]>;
  /** Fragt eine Berechtigung an bzw. öffnet die passende Systemeinstellung */
  requestPermission(key: string): Promise<void>;
  /** Startet die Durchsetzung (auch wenn die App geschlossen ist) */
  applyRules(plan: EnforcementPlan): Promise<void>;
  /**
   * Stellt beim Öffnen der App sicher, dass die Überwachung läuft (z. B. nach Neustart).
   * Darf eine bestehende Sperre NICHT aufheben.
   */
  ensureRunning(plan: EnforcementPlan): Promise<void>;
  /**
   * Gibt zusätzliche Zeit frei (Ticket oder Eltern-Zeit). Nur aufrufen, wenn die Zeit aufgebraucht ist.
   * @param addedMinutes die gerade neu hinzugekommenen Minuten
   * @param plan enthält in bonusMinutes bereits die neue Summe
   */
  grantBonus(plan: EnforcementPlan, addedMinutes: number): Promise<void>;
  /** Ist die Zeit im aktuellen Zeitraum (inkl. Bonus) aufgebraucht? */
  isLimitReached(plan: EnforcementPlan): Promise<boolean>;
  /** Genutzte Minuten im aktuellen Zeitraum, oder null, wenn das System das nicht verrät (iOS) */
  getUsedMinutes(plan: EnforcementPlan): Promise<number | null>;
  /**
   * Kann das System Minuten pro App zeigen, Einzel-Limits setzen und den Übertrag berechnen?
   * (Android ja; iPhone gibt diese Zahlen nicht an Apps heraus.)
   */
  readonly supportsAppDetails: boolean;
  /** Minuten pro App im aktuellen Zeitraum (begrenzte Apps), größte zuerst; null = nicht verfügbar */
  getUsageByApp(plan: EnforcementPlan): Promise<AppUsage[] | null>;
  /** Genutzte Minuten der begrenzten Apps im vorherigen Zeitraum (gestern / letzte Woche); null = unbekannt */
  getPreviousPeriodUsedMinutes(plan: EnforcementPlan): Promise<number | null>;
  /** Eigene Tageslimits für einzelne Apps (gelten zusätzlich zum Gesamtlimit) */
  setAppLimits(limits: AppLimit[]): Promise<void>;
  /**
   * Schul-Modus: in diesen Zeiträumen (ms) sind alle Apps gesperrt, außer Telefon/Notruf und Keine Zeit.
   * Leere Liste = Schul-Modus aus.
   */
  setSchoolBlocks(blocks: { start: number; end: number }[]): Promise<void>;
}

export type AppUsage = { id: string; label: string; minutes: number };

/** Tageslimit für eine einzelne App, von den Eltern gesetzt */
export type AppLimit = {
  id: string;
  label: string;
  minutes: number;
  /** Nur heute: zusätzliche Minuten, die ein Elternteil mit dem Code freigegeben hat */
  extraToday?: number;
};

export type AppPickerProps = {
  value: AppSelection | null;
  onChange: (selection: AppSelection) => void;
  /** iOS: welche gespeicherte Auswahl (begrenzte Apps oder Ausnahmen) */
  kind?: 'limited' | 'exceptions';
};
