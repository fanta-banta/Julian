import { requireOptionalNativeModule } from 'expo';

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
  /** Schul-Modus: Unterrichtszeiten (ms seit 1970) */
  setSchoolBlocks(starts: number[], ends: number[]): void;
  startEnforcement(): void;
  stopEnforcement(): void;
};

/** null in Expo Go oder auf iOS/Web, wo das native Modul nicht enthalten ist. */
export default requireOptionalNativeModule<ScreenTimeAndroidNative>('ScreenTimeAndroid');
