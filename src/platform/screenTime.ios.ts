import * as DeviceActivity from 'react-native-device-activity';
import type { LessonBlock, ScreenTimeAdapter } from './types';

/**
 * iOS: Apples Screen Time API (FamilyControls, ManagedSettings, DeviceActivity).
 * Pro Unterrichts-Block ein Zeitraum: zu Beginn sperrt iOS alle Apps (Block-All-Modus),
 * am Ende wird die Sperre aufgehoben. Telefon und Notruf sperrt Apple grundsätzlich nie.
 * Wichtig: Namen dürfen keine Unterstriche enthalten, die Bibliothek trennt Schlüssel an "_".
 */
const SCHOOL_ACTIVITY_PREFIX = 'keinezeitSchool';
/** Apple erlaubt höchstens 20 überwachte Zeiträume gleichzeitig */
const MAX_SCHOOL_BLOCKS = 16;
/** Apple verlangt Überwachungs-Intervalle von mindestens 15 Minuten. */
const MIN_INTERVAL_MINUTES = 15;

let current: LessonBlock[] | null = null;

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

function configureShield() {
  const cherry = { red: 74, green: 14, blue: 34 };
  const powder = { red: 247, green: 243, blue: 241 };
  DeviceActivity.updateShield(
    {
      title: 'Unterricht',
      subtitle: 'Während des Unterrichts sind alle Apps gesperrt. Telefon und Notruf gehen immer.',
      primaryButtonLabel: 'OK',
      iconSystemName: 'graduationcap',
      backgroundColor: cherry,
      titleColor: powder,
      subtitleColor: powder,
      primaryButtonBackgroundColor: powder,
      primaryButtonLabelColor: cherry,
    },
    { primary: { behavior: 'close' } },
  );
}

function stopSchoolActivities() {
  const names = DeviceActivity.getActivities().filter((a) => a.startsWith(SCHOOL_ACTIVITY_PREFIX));
  if (names.length > 0) {
    DeviceActivity.stopMonitoring(names);
    names.forEach((name) => DeviceActivity.cleanUpAfterActivity(name));
  }
}

async function startSchoolActivities(blocks: LessonBlock[]) {
  stopSchoolActivities();
  configureShield();
  const now = Date.now();
  // Läuft gerade Unterricht, sofort sperren (der Zeitraum hat ja schon begonnen)
  if (blocks.some((b) => b.start <= now && now < b.end)) DeviceActivity.enableBlockAllMode();
  else DeviceActivity.disableBlockAllMode();

  const upcoming = blocks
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
    const end = new Date(Math.max(b.end, start.getTime() + MIN_INTERVAL_MINUTES * 60_000));
    await DeviceActivity.startMonitoring(
      name,
      { intervalStart: dateToComponents(start), intervalEnd: dateToComponents(end), repeats: false },
      [],
    );
  }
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
          'Damit Keine Zeit während des Unterrichts die Apps sperren kann. iOS fragt dazu nach Face ID oder dem Code.',
        granted: DeviceActivity.getAuthorizationStatus() === DeviceActivity.AuthorizationStatus.approved,
      },
    ];
  },

  async requestPermission() {
    await DeviceActivity.requestAuthorization('individual');
  },

  async setSchoolBlocks(blocks) {
    const same = current != null && JSON.stringify(blocks) === JSON.stringify(current);
    current = blocks;
    const running = DeviceActivity.getActivities().some((a) => a.startsWith(SCHOOL_ACTIVITY_PREFIX));
    if (same && (running || blocks.length === 0)) return;
    if (blocks.length === 0) {
      stopSchoolActivities();
      DeviceActivity.disableBlockAllMode();
      return;
    }
    await startSchoolActivities(blocks);
  },
};
