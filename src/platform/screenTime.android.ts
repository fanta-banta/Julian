import ScreenTimeAndroid from '../../modules/screen-time-android';
import { limitedPackages, periodKey, startOfWeek } from '../logic/rules';
import type { AppLimit, EnforcementPlan, ScreenTimeAdapter, TamperWarning } from './types';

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
      {
        key: 'admin',
        title: 'Schutz vor dem Löschen',
        description:
          'Damit Keine Zeit nicht einfach gelöscht werden kann. Tippe auf „Erlauben“ und dann auf „Aktivieren“.',
        granted: native.isProtectionActive?.() ?? true,
      },
    ];
  },

  async getTamperWarnings() {
    if (!native) return [];
    const out: TamperWarning[] = [];
    if (native.isClockTampered?.()) {
      out.push({
        kind: 'clock',
        text: 'Die Uhrzeit oder Zeitzone wurde von Hand verstellt. Bis die automatische Uhrzeit wieder an ist, bleiben die begrenzten Apps gesperrt.',
      });
    }
    if (native.wasProtectionRemoved?.() && !native.isProtectionActive?.()) {
      out.push({
        kind: 'protection',
        text: 'Der Schutz vor dem Löschen wurde ausgeschaltet. Bitte gemeinsam mit einem Elternteil wieder einschalten.',
      });
    }
    return out;
  },

  async requestPermission(key) {
    if (!native) return;
    if (key === 'usage') native.openUsageAccessSettings();
    if (key === 'overlay') native.openOverlaySettings();
    if (key === 'admin') native.openProtectionSettings();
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

  supportsAppDetails: true,

  async getUsageByApp(plan) {
    if (!native || !native.hasUsageAccess()) return null;
    const list = await native.getUsageByApp(limitedPackages(plan.selection, plan.exceptions), period(plan));
    // Namen aus der Auswahl bevorzugen (dort stehen sie so, wie das Kind sie kennt)
    const names = new Map((plan.selection.packages ?? []).map((p, i) => [p, plan.selection.labels?.[i]]));
    return list
      .map((a) => ({ id: a.packageName, label: names.get(a.packageName) ?? a.label, minutes: a.minutes }))
      .sort((a, b) => b.minutes - a.minutes);
  },

  async getPreviousPeriodUsedMinutes(plan) {
    if (!native) return null;
    const { start, end } = previousPeriod(plan, new Date());
    const used = await native.getUsedMinutesBetween(
      limitedPackages(plan.selection, plan.exceptions),
      start.getTime(),
      end.getTime(),
    );
    return used < 0 ? null : used;
  },

  async setAppLimits(limits: AppLimit[]) {
    if (!native) return;
    native.setAppLimits(
      limits.map((l) => l.id),
      limits.map((l) => l.minutes),
      periodKey('daily', new Date()),
      limits.map((l) => l.extraToday ?? 0),
    );
    native.startEnforcement();
  },
  async setSchoolBlocks(blocks) {
    if (!native) return;
    native.setSchoolBlocks(
      blocks.map((b) => b.start),
      blocks.map((b) => b.end),
    );
    // Der Hintergrund-Dienst muss laufen, auch wenn sonst noch keine Regeln gelten
    if (blocks.length > 0) native.startEnforcement();
  },
};

/** Beginn und Ende des vorherigen Zeitraums (gestern bzw. letzte Woche, lokale Zeit) */
export function previousPeriod(plan: Pick<EnforcementPlan, 'mode'>, now: Date): { start: Date; end: Date } {
  if (plan.mode === 'weekly') {
    const end = startOfWeek(now);
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 7);
    return { start, end };
  }
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return { start, end };
}
