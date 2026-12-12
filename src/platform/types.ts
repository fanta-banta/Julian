export type PermissionStep = {
  key: string;
  title: string;
  description: string;
  granted: boolean;
};

export type TamperWarning = { kind: 'clock' | 'protection'; text: string };

/** Unterrichtszeit, in der alle Apps gesperrt sind (ms seit 1970) */
export type LessonBlock = { start: number; end: number };

export interface ScreenTimeAdapter {
  /** false z. B. in Expo Go, im Web oder bei zu alter Systemversion */
  isAvailable(): boolean;
  unavailableReason(): string;
  /** Liste der nötigen Berechtigungen mit aktuellem Status */
  getPermissionSteps(): Promise<PermissionStep[]>;
  /** Fragt eine Berechtigung an bzw. öffnet die passende Systemeinstellung */
  requestPermission(key: string): Promise<void>;
  /**
   * Warnungen, wenn jemand versucht, die Sperre zu umgehen (Uhr verstellt, Schutz ausgeschaltet).
   * Optional: nur Android kann das erkennen.
   */
  getTamperWarnings?(): Promise<TamperWarning[]>;
  /**
   * Schul-Modus: in diesen Zeiträumen sind alle Apps gesperrt, außer Telefon/Notruf und Keine Zeit.
   * Leere Liste = keine Sperre. Läuft auch, wenn die App geschlossen ist.
   */
  setSchoolBlocks(blocks: LessonBlock[]): Promise<void>;
}
