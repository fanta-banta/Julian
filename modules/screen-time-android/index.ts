import { requireOptionalNativeModule } from 'expo';

export type InstalledApp = {
  packageName: string;
  label: string;
  /** PNG als data:-URI oder null */
  icon: string | null;
};

type ScreenTimeAndroidNative = {
  hasUsageAccess(): boolean;
  hasOverlayPermission(): boolean;
  openUsageAccessSettings(): void;
  openOverlaySettings(): void;
  /** Schutz vor dem Löschen (Geräteadministrator) aktiv? */
  isProtectionActive(): boolean;
  /** true, wenn der Schutz einmal aktiv war und ausgeschaltet wurde */
  wasProtectionRemoved(): boolean;
  openProtectionSettings(): void;
  /** Uhrzeit/Zeitzone von Hand verstellt? */
  isClockTampered(): boolean;
  getInstalledApps(): Promise<InstalledApp[]>;
  /** Genutzte Minuten im Zeitraum; -1, wenn der Nutzungszugriff fehlt */
  getUsedMinutes(packages: string[], period: 'day' | 'week'): Promise<number>;
  setRules(packages: string[], limitMinutes: number, period: 'day' | 'week'): void;
  /** Zusatzminuten (Tickets + Eltern-Zeit) für den Zeitraum mit diesem Schlüssel (yyyy-MM-dd des Beginns) */
  setBonus(periodKey: string, bonusMinutes: number): void;
  /** Minuten pro App im Zeitraum (nur Apps mit Startbildschirm-Symbol bekommen einen Namen) */
  getUsageByApp(packages: string[], period: 'day' | 'week'): Promise<{ packageName: string; label: string; minutes: number }[]>;
  /** Genutzte Minuten zwischen zwei Zeitpunkten (ms); -1 ohne Nutzungszugriff */
  getUsedMinutesBetween(packages: string[], startMillis: number, endMillis: number): Promise<number>;
  /** Eigene Tageslimits pro App */
  /** extraDayKey/extraMinutes: Verlängerung nur für diesen Tag (yyyy-MM-dd) */
  setAppLimits(packages: string[], minutes: number[], extraDayKey: string, extraMinutes: number[]): void;
  /** Schul-Modus: Unterrichtszeiten (ms seit 1970) */
  setSchoolBlocks(starts: number[], ends: number[]): void;
  startEnforcement(): void;
  stopEnforcement(): void;
};

/** null in Expo Go oder auf iOS/Web, wo das native Modul nicht enthalten ist. */
export default requireOptionalNativeModule<ScreenTimeAndroidNative>('ScreenTimeAndroid');
