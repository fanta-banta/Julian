import * as DeviceActivity from 'react-native-device-activity';
import { periodEnd } from '../logic/rules';
import type { EnforcementPlan, ScreenTimeAdapter } from './types';

/**
 * iOS: Apples Screen Time API (FamilyControls, ManagedSettings, DeviceActivity).
 * Wichtig: Namen dürfen keine Unterstriche enthalten, die Bibliothek trennt Schlüssel an "_".
 */
export const IOS_SELECTION_ID = 'keinezeitApps';
export const IOS_EXCEPTIONS_ID = 'keinezeitAusnahmen';
const PERIOD_ACTIVITY = 'keinezeitPeriod';
const LIMIT_EVENT = 'limitReached';
const BONUS_ACTIVITY_PREFIX = 'keinezeitBonus';
const BONUS_EVENT = 'bonusUsed';
const SCHOOL_ACTIVITY_PREFIX = 'keinezeitSchool';
/** Apple erlaubt höchstens 20 überwachte Zeiträume gleichzeitig; ein paar bleiben für Limit und Tickets */
const MAX_SCHOOL_BLOCKS = 12;
/** Zuletzt gesetzte Unterrichtszeiten (applyRules stoppt alle Überwachungen und setzt sie danach neu) */
let schoolBlocks: { start: number; end: number }[] = [];
/** Apple verlangt Überwachungs-Intervalle von mindestens 15 Minuten. */
const MIN_INTERVAL_MINUTES = 15;

function minutesToComponents(minutes: number) {
  return { hour: Math.floor(minutes / 60), minute: minutes % 60 };
}

function dateToComponents(d: Date) {
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
    hour: d.getHours(),
    minute: d.getMinutes(),
    second: d.getSeconds(),
  };
}

function selectionToken(): string {
  const token = DeviceActivity.getFamilyActivitySelectionId(IOS_SELECTION_ID);
  if (!token) {
    throw new Error('Es sind keine Apps ausgewählt. Bitte wähle die Apps erneut aus.');
  }
  return token;
}

function configureShield() {
  const blue = { red: 29, green: 46, blue: 77 };
  const beige = { red: 227, green: 214, blue: 187 };
  DeviceActivity.updateShield(
    {
      title: 'Keine Zeit mehr',
      subtitle: 'Nutz deine Zeit. Für ein Ticket oder den Notfallknopf öffne die App „Keine Zeit“.',
      primaryButtonLabel: 'OK',
      iconSystemName: 'hourglass',
      backgroundColor: blue,
      titleColor: beige,
      subtitleColor: beige,
      primaryButtonBackgroundColor: beige,
      primaryButtonLabelColor: blue,
    },
    { primary: { behavior: 'close' } },
  );
}

function updateExceptions(plan: EnforcementPlan) {
  DeviceActivity.clearWhitelist();
  if (plan.exceptions && plan.exceptions.count > 0) {
    // Ausnahme-Apps werden nie gesperrt, auch wenn ihre Kategorie gesperrt ist.
    DeviceActivity.addSelectionToWhitelistAndUpdateBlock({ activitySelectionId: IOS_EXCEPTIONS_ID });
  } else {
    DeviceActivity.clearWhitelistAndUpdateBlock();
  }
}

function stopBonusActivities() {
  const names = DeviceActivity.getActivities().filter((a) => a.startsWith(BONUS_ACTIVITY_PREFIX));
  if (names.length > 0) {
    DeviceActivity.stopMonitoring(names);
    names.forEach((name) => DeviceActivity.cleanUpAfterActivity(name));
  }
}

function stopSchoolActivities() {
  const names = DeviceActivity.getActivities().filter((a) => a.startsWith(SCHOOL_ACTIVITY_PREFIX));
  if (names.length > 0) {
    DeviceActivity.stopMonitoring(names);
    names.forEach((name) => DeviceActivity.cleanUpAfterActivity(name));
  }
}

/**
 * Schul-Modus auf dem iPhone: pro Unterrichts-Block ein Zeitraum. Zu Beginn sperrt iOS alle Apps
 * (Telefon und Notruf sperrt Apple nie), am Ende wird die Sperre wieder aufgehoben.
 */
async function startSchoolActivities() {
  stopSchoolActivities();
  const now = Date.now();
  const upcoming = schoolBlocks
    .filter((b) => b.end > now)
    .sort((a, b) => a.start - b.start)
    .slice(0, MAX_SCHOOL_BLOCKS);
  for (const [i, b] of upcoming.entries()) {
    const name = `${SCHOOL_ACTIVITY_PREFIX}${i}`;
    DeviceActivity.configureActions({
      activityName: name,
      callbackName: 'intervalDidStart',
      actions: [{ type: 'enableBlockAllMode' }],
    });
    DeviceActivity.configureActions({
      activityName: name,
      callbackName: 'intervalDidEnd',
      actions: [{ type: 'disableBlockAllMode' }],
    });
    const start = new Date(Math.max(b.start, now));
    // Apple verlangt mindestens 15 Minuten pro Zeitraum
    const end = new Date(Math.max(b.end, start.getTime() + MIN_INTERVAL_MINUTES * 60_000));
    await DeviceActivity.startMonitoring(
      name,
      { intervalStart: dateToComponents(start), intervalEnd: dateToComponents(end), repeats: false },
      [],
    );
  }
}

function periodSchedule(plan: EnforcementPlan) {
  if (plan.mode === 'weekly') {
    // weekday: 1 = Sonntag, 2 = Montag (gregorianischer Kalender)
    return {
      intervalStart: { weekday: 2, hour: 0, minute: 0, second: 0 },
      intervalEnd: { weekday: 1, hour: 23, minute: 59, second: 59 },
      repeats: true,
    };
  }
  return {
    intervalStart: { hour: 0, minute: 0, second: 0 },
    intervalEnd: { hour: 23, minute: 59, second: 59 },
    repeats: true,
  };
}

export const screenTime: ScreenTimeAdapter = {
  isAvailable: () => DeviceActivity.isAvailable(),
  unavailableReason: () =>
    'Die Bildschirmzeit-Schnittstelle von Apple ist nicht verfügbar. Die App braucht iOS 16.4 oder neuer und muss als eigener Build laufen, nicht in Expo Go.',

  async getPermissionSteps() {
    return [
      {
        key: 'screentime',
        title: 'Zugriff auf Bildschirmzeit',
        description:
          'Damit Keine Zeit deine ausgewählten Apps sperren kann, wenn deine Zeit aufgebraucht ist. iOS fragt dich dazu mit Face ID oder Code.',
        granted: DeviceActivity.getAuthorizationStatus() === DeviceActivity.AuthorizationStatus.approved,
      },
    ];
  },

  async requestPermission() {
    await DeviceActivity.requestAuthorization('individual');
  },

  async applyRules(plan) {
    const token = selectionToken();

    DeviceActivity.stopMonitoring();
    DeviceActivity.cleanUpAfterActivity(PERIOD_ACTIVITY);
    stopBonusActivities();

    configureShield();

    // Zeit aufgebraucht -> Apps sperren (läuft im System, auch wenn die App geschlossen ist)
    DeviceActivity.configureActions({
      activityName: PERIOD_ACTIVITY,
      callbackName: 'eventDidReachThreshold',
      eventName: LIMIT_EVENT,
      actions: [{ type: 'blockSelection', familyActivitySelectionId: IOS_SELECTION_ID }],
    });
    // Neuer Tag bzw. neue Woche -> Sperre aufheben
    DeviceActivity.configureActions({
      activityName: PERIOD_ACTIVITY,
      callbackName: 'intervalDidStart',
      actions: [{ type: 'unblockSelection', familyActivitySelectionId: IOS_SELECTION_ID }],
    });

    DeviceActivity.unblockSelection({ activitySelectionId: IOS_SELECTION_ID });
    updateExceptions(plan);

    await DeviceActivity.startMonitoring(PERIOD_ACTIVITY, periodSchedule(plan), [
      {
        eventName: LIMIT_EVENT,
        familyActivitySelection: token,
        threshold: minutesToComponents(plan.limitMinutes),
        // ab iOS 17.4: Nutzung vor dem Einrichten zählt im ersten Zeitraum mit
        includesPastActivity: true,
      },
    ]);
    // stopMonitoring() oben hat auch den Schul-Modus beendet
    await startSchoolActivities();
  },

  async ensureRunning(plan) {
    // iOS speichert die Überwachung selbst. Nur falls sie fehlt, neu einrichten.
    if (!DeviceActivity.getActivities().includes(PERIOD_ACTIVITY)) {
      await this.applyRules(plan);
    }
  },

  async grantBonus(plan, addedMinutes) {
    const token = selectionToken();
    // Bonus wird nur bei aufgebrauchter Zeit vergeben, ein älterer Bonus ist also schon verbraucht.
    stopBonusActivities();
    DeviceActivity.unblockSelection({ activitySelectionId: IOS_SELECTION_ID });
    updateExceptions(plan);

    const now = new Date();
    const end = new Date(periodEnd(plan.mode, now).getTime() - 1000);
    const minutesLeft = (end.getTime() - now.getTime()) / 60000;

    // Kurz vor Ende des Zeitraums erlaubt Apple kein so kurzes Intervall mehr;
    // dann bleibt es bis zum neuen Zeitraum frei (höchstens 15 Minuten).
    if (minutesLeft < MIN_INTERVAL_MINUTES) return;

    const activityName = `${BONUS_ACTIVITY_PREFIX}${Date.now()}`;
    DeviceActivity.configureActions({
      activityName,
      callbackName: 'eventDidReachThreshold',
      eventName: BONUS_EVENT,
      actions: [{ type: 'blockSelection', familyActivitySelectionId: IOS_SELECTION_ID }],
    });
    await DeviceActivity.startMonitoring(
      activityName,
      { intervalStart: dateToComponents(now), intervalEnd: dateToComponents(end), repeats: false },
      [{ eventName: BONUS_EVENT, familyActivitySelection: token, threshold: minutesToComponents(addedMinutes) }],
    );
  },

  async isLimitReached() {
    return DeviceActivity.isShieldActive();
  },

  async getUsedMinutes() {
    // iOS gibt Nutzungszeiten nicht an Apps heraus (nur über eine spezielle Report-Erweiterung).
    return null;
  },

  // Minuten pro App, Einzel-Limits und Übertrag brauchen Zahlen, die iOS nicht herausgibt.
  supportsAppDetails: false,
  async getUsageByApp() {
    return null;
  },
  async getPreviousPeriodUsedMinutes() {
    return null;
  },
  async setAppLimits() {},
  async setSchoolBlocks(blocks) {
    const same = JSON.stringify(blocks) === JSON.stringify(schoolBlocks);
    schoolBlocks = blocks;
    const running = DeviceActivity.getActivities().some((a) => a.startsWith(SCHOOL_ACTIVITY_PREFIX));
    if (same && (running || blocks.length === 0)) return;
    if (blocks.length === 0) {
      stopSchoolActivities();
      DeviceActivity.disableBlockAllMode?.();
      return;
    }
    await startSchoolActivities();
  },
};
