import ScreenTimeAndroid from '../../modules/screen-time-android';
import type { ScreenTimeAdapter, TamperWarning } from './types';

const native = ScreenTimeAndroid;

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
          'Damit Keine Zeit sieht, welche App gerade offen ist. Tippe auf „Erlauben“ und aktiviere Keine Zeit in der Liste.',
        granted: native.hasUsageAccess(),
      },
      {
        key: 'overlay',
        title: 'Über anderen Apps einblenden',
        description: 'Damit der Sperrbildschirm während des Unterrichts erscheinen kann.',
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

  async requestPermission(key) {
    if (!native) return;
    if (key === 'usage') native.openUsageAccessSettings();
    if (key === 'overlay') native.openOverlaySettings();
    if (key === 'admin') native.openProtectionSettings();
  },

  async getTamperWarnings() {
    if (!native) return [];
    const out: TamperWarning[] = [];
    if (native.isClockTampered?.()) {
      out.push({
        kind: 'clock',
        text: 'Die Uhrzeit oder Zeitzone wurde von Hand verstellt. Bis die automatische Uhrzeit wieder an ist, sind alle Apps gesperrt.',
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

  async setSchoolBlocks(blocks) {
    if (!native) throw new Error(screenTime.unavailableReason());
    native.setSchoolBlocks(
      blocks.map((b) => b.start),
      blocks.map((b) => b.end),
    );
    // Der Hintergrund-Dienst prüft alle 2 Sekunden, ob gerade Unterricht ist
    if (blocks.length > 0) native.startEnforcement();
    else native.stopEnforcement();
  },
};
