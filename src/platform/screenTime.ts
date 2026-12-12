// Fallback (Web / unbekannte Plattform). iOS nutzt screenTime.ios.ts.
import type { ScreenTimeAdapter } from './types';

export const screenTime: ScreenTimeAdapter = {
  isAvailable: () => false,
  unavailableReason: () => 'Diese App funktioniert nur auf iPhone und Android-Handys.',
  getPermissionSteps: async () => [],
  requestPermission: async () => {},
  applyRules: async () => {},
  ensureRunning: async () => {},
  grantBonus: async () => {},
  isLimitReached: async () => false,
  getUsedMinutes: async () => null,
  supportsAppDetails: false,
  getUsageByApp: async () => null,
  getPreviousPeriodUsedMinutes: async () => null,
  setAppLimits: async () => {},
  setSchoolBlocks: async () => {},
};
