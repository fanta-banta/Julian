import ScreenTimeAndroid from '../../modules/screen-time-android';
import { limitedPackages, periodKey } from '../logic/rules';
import type { EnforcementPlan, ScreenTimeAdapter } from './types';

const native = ScreenTimeAndroid;

const period = (plan: EnforcementPlan) => (plan.mode === 'weekly' ? 'week' : 'day');

/** Schreibt Regeln + Bonus in den nativen Speicher und (re)startet den Hintergrund-Dienst */
function sync(plan: EnforcementPlan) {
  if (!native) throw new Error(screenTime.unavailableReason());
  native.setRules(limitedPackages(plan.selection, plan.exceptions), plan.limitMinutes, period(plan));
  native.setBonus(periodKey(plan.mode, new Date()), plan.bonusMinutes);
  native.startEnforcement();
}

export const screenTime: ScreenTimeAdapter = {
  isAvailable: () => native != null,
  unavailableReason: () =>
    'Das native Modul fehlt. Die App muss als eigener Build (Development Build oder APK) laufen, nicht in Expo Go.',

  async getPermissionSteps() {
    if (!native) return [];
    return [
      {
        key: 'usage',
        title: 'Nutzungszugriff',
        description:
          'Damit Keine Zeit sieht, wie lange du deine Apps genutzt hast. Tippe auf „Erlauben“ und aktiviere Keine Zeit in der Liste.',
        granted: native.hasUsageAccess(),
      },
      {
        key: 'overlay',
        title: 'Über anderen Apps einblenden',
        description: 'Damit der Sperrbildschirm erscheinen kann, wenn deine Zeit abgelaufen ist.',
        granted: native.hasOverlayPermission(),
      },
    ];
  },

  async requestPermission(key) {
    if (!native) return;
    if (key === 'usage') native.openUsageAccessSettings();
    if (key === 'overlay') native.openOverlaySettings();
  },

  // Auf Android entscheidet der Dienst selbst anhand der Nutzung, daher reicht überall ein Abgleich.
  async applyRules(plan) {
    sync(plan);
  },
  async ensureRunning(plan) {
    if (native) sync(plan);
  },
  async grantBonus(plan) {
    sync(plan);
  },

  async isLimitReached(plan) {
    const used = await this.getUsedMinutes(plan);
    if (used == null) return false;
    return used >= plan.limitMinutes + plan.bonusMinutes;
  },

  async getUsedMinutes(plan) {
    if (!native) return null;
    const used = await native.getUsedMinutes(limitedPackages(plan.selection, plan.exceptions), period(plan));
    return used < 0 ? null : used;
  },
};
