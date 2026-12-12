// Fallback (Web / unbekannte Plattform). iOS nutzt screenTime.ios.ts, Android screenTime.android.ts.
import type { ScreenTimeAdapter } from './types';

export const screenTime: ScreenTimeAdapter = {
  isAvailable: () => false,
  unavailableReason: () => 'Diese App funktioniert nur auf iPhone und Android-Handys.',
  getPermissionSteps: async () => [],
  requestPermission: async () => {},
  setSchoolBlocks: async () => {},
};
