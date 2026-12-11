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
  getInstalledApps(): Promise<InstalledApp[]>;
  /** Genutzte Minuten im Zeitraum; -1, wenn der Nutzungszugriff fehlt */
  getUsedMinutes(packages: string[], period: 'day' | 'week'): Promise<number>;
  setRules(packages: string[], limitMinutes: number, period: 'day' | 'week'): void;
  /** Zusatzminuten (Tickets + Eltern-Zeit) für den Zeitraum mit diesem Schlüssel (yyyy-MM-dd des Beginns) */
  setBonus(periodKey: string, bonusMinutes: number): void;
  startEnforcement(): void;
  stopEnforcement(): void;
};

/** null in Expo Go oder auf iOS/Web, wo das native Modul nicht enthalten ist. */
export default requireOptionalNativeModule<ScreenTimeAndroidNative>('ScreenTimeAndroid');
