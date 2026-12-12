import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Dialog } from '../../dialog';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Settings } from '../../logic/rules';
import { getRuntime, Runtime } from '../../platform/runtime';
import type { EnforcementPlan, ScreenTimeAdapter } from '../../platform/types';
import type { RemoteClient, RemoteStatus } from '../../remote';
import { storage } from '../../storage';
import { Dashboard } from '../Dashboard';
import { Emergency } from '../Emergency';
import { Intro } from '../Intro';
import { Onboarding } from '../Onboarding';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-secure-store', () => {
  const mem = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => mem.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void mem.set(k, v),
    deleteItemAsync: async (k: string) => void mem.delete(k),
  };
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (el: React.ReactElement) => <SafeAreaProvider initialMetrics={metrics}>{el}</SafeAreaProvider>;

type AlertButton = { text?: string; onPress?: () => void };
/** Drückt im letzten Alert den Button mit diesem Text */
function lastAlert(spy: ReturnType<typeof jest.spyOn>) {
  const call = spy.mock.calls[spy.mock.calls.length - 1] as unknown[];
  return { title: call?.[0] as string, message: call?.[1] as string, buttons: (call?.[2] ?? []) as AlertButton[] };
}
function press(spy: ReturnType<typeof jest.spyOn>, text: string) {
  const btn = lastAlert(spy).buttons.find((b) => b.text === text);
  if (!btn?.onPress) throw new Error(`Alert-Button "${text}" nicht gefunden`);
  btn.onPress();
}

const PW = '482915';

/** Tippt einen Code ins Zahlenfeld */
async function typeCode(code: string) {
  for (const d of code) await fireEvent.press(screen.getByLabelText(`Ziffer ${d}`));
}

beforeEach(async () => {
  jest.restoreAllMocks();
  await storage.clearAll();
});

const noRemote: RemoteClient = {
  enabled: false,
  request: async () => {},
  status: async () => ({ pending: null, answers: [] }),
  ack: async () => {},
};

function makeRuntime(overrides: Partial<ScreenTimeAdapter>, remote: RemoteClient = noRemote): Runtime {
  const base = getRuntime(true);
  return { ...base, demo: false, adapter: { ...base.adapter, ...overrides }, remote, simulateParentAnswer: undefined };
}

describe('Einrichtung', () => {
  test('Vorschau: ohne jede Eingabe bis zur Übersicht', async () => {
    const onDone = jest.fn<(s: Settings, pw: string) => void>();
    const alert = jest.spyOn(Dialog, 'alert');
    await render(wrap(<Onboarding runtime={getRuntime(true)} onDone={onDone} />));
    expect(screen.getByText('Wie heißt du?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Weiter')); // Name ist in der Vorschau vorausgefüllt
    await waitFor(() => expect(screen.getByText('Zugriff auf Bildschirmzeit (Vorschau)')).toBeTruthy());
    for (const label of ['Weiter', 'Weiter', 'Weiter', 'Weiter (Instagram, TikTok)', 'Weiter ohne Ausnahmen']) {
      await fireEvent.press(screen.getByText(label));
    }
    await fireEvent.press(screen.getByText('Weiter mit 1 Std. pro Tag'));
    expect(screen.getByText('Zeit für einzelne Apps')).toBeTruthy();
    await fireEvent.press(screen.getByText('Weiter ohne eigene Zeiten'));
    await fireEvent.press(screen.getByText('Verstanden, weiter'));
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByText('Einstellungen bestätigen'));
    await act(async () => press(alert, 'Ja, festlegen'));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][1]).toBe('123456');
    expect(onDone.mock.calls[0][0].parentEmail).toBe('mama@beispiel.de');
    expect(onDone.mock.calls[0][0].childName).toBe('Lena');
  });

  test('kompletter Ablauf mit Eltern, Wochenguthaben und Ausnahmen', async () => {
    const runtime = makeRuntime({});
    const applyRules = jest.spyOn(runtime.adapter, 'applyRules');
    const setAppLimitsSpy = jest.spyOn(runtime.adapter, 'setAppLimits');
    const onDone = jest.fn<(s: Settings, pw: string) => void>();
    const alert = jest.spyOn(Dialog, 'alert');
    await render(wrap(<Onboarding runtime={runtime} onDone={onDone} />));

    // 0. Name (Pflicht, Spitzname geht auch)
    expect(screen.getByText('Wie heißt du?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Weiter' }).props.accessibilityState?.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Dein Name oder Spitzname'), 'Lenchen');
    await fireEvent.press(screen.getByText('Weiter'));

    // 1. Berechtigung (Vorschau: bereits erteilt)
    await waitFor(() => expect(screen.getByText('Zugriff auf Bildschirmzeit (Vorschau)')).toBeTruthy());
    await fireEvent.press(screen.getByText('Weiter'));

    // 2. Eltern: Name, E-Mail und Bildschirmcode
    expect(screen.getByText('Ein Elternteil hilft mit')).toBeTruthy();
    await fireEvent.press(screen.getByText('Weiter'));
    expect(screen.getByText('Ein Elternteil hilft mit')).toBeTruthy(); // ohne Angaben geht es nicht weiter
    await fireEvent.changeText(screen.getByLabelText('E-Mail eines Elternteils'), 'mama@');
    expect(screen.getByText('Bitte eine gültige E-Mail-Adresse eingeben.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('E-Mail eines Elternteils'), 'Mama@GMX.de');
    await typeCode('111111');
    expect(screen.getByText('Bitte nicht überall dieselbe Ziffer verwenden.')).toBeTruthy();
    await typeCode('4829157');
    expect(screen.getByText('Code wiederholen')).toBeTruthy();
    await fireEvent.press(screen.getByText('Neu beginnen')); // zurück zur Eingabe, Länge wieder wählbar
    expect(screen.getByText('6-stelligen Code eingeben')).toBeTruthy();
    await typeCode(PW);
    expect(screen.getByText('Code wiederholen')).toBeTruthy();
    await typeCode('482916');
    expect(screen.getByText('Die Codes stimmen nicht überein. Bitte noch einmal.')).toBeTruthy();
    await typeCode(PW);
    await typeCode(PW);
    expect(screen.getByText('Code ist festgelegt')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Weiter' }).props.accessibilityState?.disabled).toBe(false);
    await fireEvent.press(screen.getByText('Weiter'));

    // 3. Modus: Wochenguthaben
    expect(screen.getByText('Wie soll die Zeit verteilt werden?')).toBeTruthy();
    await fireEvent.press(screen.getByText(/Wochenguthaben/));
    await fireEvent.press(screen.getByText('Weiter'));

    // 4. Apps
    await fireEvent.press(screen.getByText('Weiter'));
    expect(screen.getByText('Welche Apps willst du begrenzen?')).toBeTruthy(); // ohne Auswahl nicht weiter
    await fireEvent.press(screen.getByText('Instagram'));
    await fireEvent.press(screen.getByText('TikTok'));
    await fireEvent.press(screen.getByText('YouTube'));
    await fireEvent.press(screen.getByText('Weiter (Instagram, TikTok, YouTube)'));

    // 5. Ausnahmen
    expect(screen.getByText('Ausnahmen')).toBeTruthy();
    await fireEvent.press(screen.getByText('YouTube'));
    await fireEvent.press(screen.getByText('Weiter (1 Ausnahmen)'));

    // 6. Limit pro Woche: Start 7 Std., +30 Min.
    expect(screen.getByText('Wie viel Zeit pro Woche?')).toBeTruthy();
    expect(screen.getAllByText('7 Std.').length).toBe(2); // Anzeige + Voreinstellung
    await fireEvent.press(screen.getByLabelText('30 Minuten mehr'));
    await fireEvent.press(screen.getByText('Weiter mit 7 Std. 30 Min. pro Woche'));

    // 6b. Eigene Zeit für einzelne Apps (Instagram 30 Min., auch für die Ausnahme YouTube möglich)
    expect(screen.getByText('Zeit für einzelne Apps')).toBeTruthy();
    await fireEvent.press(screen.getAllByText('30 Min.')[0]);
    await fireEvent.press(screen.getByText('Weiter mit 1 App-Limit'));

    // 7. Tickets
    expect(screen.getByText('Du bekommst 3 Tickets')).toBeTruthy();
    await fireEvent.press(screen.getByText('5'));
    await fireEvent.press(screen.getByText('15 Min.'));
    expect(screen.getByText('Du bekommst 5 Tickets')).toBeTruthy();
    await fireEvent.press(screen.getByText('Verstanden, weiter'));

    // 8. Hinweis, Bestätigen erst nach Häkchen
    expect(screen.getByText(/erst nach Ablauf der folgenden Woche möglich/)).toBeTruthy();
    expect(screen.getByText('mama@gmx.de')).toBeTruthy();
    expect(screen.getByText('Instagram 30 Min.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Einstellungen bestätigen'));
    expect(alert).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByText('Einstellungen bestätigen'));
    expect(lastAlert(alert).message).toMatch(/kannst du nichts mehr ändern/);
    await act(async () => press(alert, 'Ja, festlegen'));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));

    const [settings, pw] = onDone.mock.calls[0];
    expect(pw).toBe(PW);
    expect(settings.mode).toBe('weekly');
    expect(settings.parentEmail).toBe('mama@gmx.de');
    expect(settings.childName).toBe('Lenchen');
    expect(settings.ticketsPerWeek).toBe(5);
    expect(settings.ticketMinutes).toBe(15);
    expect(settings.limitMinutes).toBe(450);
    expect(settings.selection.packages).toEqual(['Instagram', 'TikTok', 'YouTube']);
    expect(settings.exceptions?.packages).toEqual(['YouTube']);
    expect(new Date(settings.lockedUntil).getDay()).toBe(1); // Montag
    expect((await storage.loadParentOptions()).appLimits).toEqual([{ id: 'Instagram', label: 'Instagram', minutes: 30 }]);
    expect(setAppLimitsSpy).toHaveBeenLastCalledWith([{ id: 'Instagram', label: 'Instagram', minutes: 30, extraToday: 0 }]);
    const plan = applyRules.mock.calls[0][0] as EnforcementPlan;
    expect(plan).toMatchObject({ mode: 'weekly', limitMinutes: 450, bonusMinutes: 0 });
  });
});

const baseSettings: Settings = {
  mode: 'daily',
  limitMinutes: 30,
  selection: { count: 1, summary: 'Instagram', packages: ['com.instagram'] },
  exceptions: null,
  parentEmail: 'papa@example.de',
  childName: 'Tom',
  confirmedAt: new Date().toISOString(),
  lockedUntil: new Date(Date.now() + 7 * 86400000).toISOString(),
};

const dash = (runtime: Runtime, settings = baseSettings, onChangeSettings = () => {}) => (
  <Dashboard runtime={runtime} settings={settings} onChangeSettings={onChangeSettings} onEmergency={() => {}} />
);

describe('Übersicht', () => {
  test('Ticket ist gesperrt, solange die Zeit nicht aufgebraucht ist', async () => {
    const grantBonus = jest.fn(async () => {});
    const runtime = makeRuntime({ isLimitReached: async () => false, getUsedMinutes: async () => 12, grantBonus });
    await render(wrap(dash(runtime)));
    await waitFor(() => expect(screen.getByText('12 Min.')).toBeTruthy()); // verbraucht
    expect(screen.getByText('18 Min.')).toBeTruthy(); // noch übrig
    expect(screen.getByText(/Noch leer. Löst du ein Ticket ein/)).toBeTruthy(); // Zeit-Konto
    const btn = screen.getByRole('button', { name: 'Ticket einlösen (+10 Min.)' });
    expect(btn.props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByText(/Festgelegt bis einschließlich/)).toBeTruthy();
    expect(screen.queryByText('Einstellungen ändern')).toBeNull();
    expect(screen.getByText('Notfallknopf')).toBeTruthy();
    expect(grantBonus).not.toHaveBeenCalled();
  });

  test('Ticket einlösen gibt +10 Minuten und verbraucht ein Ticket', async () => {
    const grantBonus = jest.fn(async (_p: EnforcementPlan, _m: number) => {});
    const ensureRunning = jest.fn(async () => {});
    const runtime = makeRuntime({
      isLimitReached: async () => true,
      getUsedMinutes: async () => 30,
      grantBonus,
      ensureRunning,
    });
    const alert = jest.spyOn(Dialog, 'alert');
    await render(wrap(dash(runtime)));
    await waitFor(() => expect(ensureRunning).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Ticket einlösen (+10 Min.)' }).props.accessibilityState?.disabled).toBe(
        false,
      ),
    );
    await fireEvent.press(screen.getByText('Ticket einlösen (+10 Min.)'));
    await act(async () => press(alert, 'Einlösen'));

    await waitFor(() => expect(grantBonus).toHaveBeenCalledTimes(1));
    expect(grantBonus.mock.calls[0][0].bonusMinutes).toBe(10);
    expect(grantBonus.mock.calls[0][1]).toBe(10);
    await waitFor(() => expect(screen.getByText('2 von 3 übrig')).toBeTruthy());
    expect(screen.getByText('40 Min.')).toBeTruthy(); // gesamt
    // Ticket-Minuten liegen auf dem Zeit-Konto und laufen nur, solange eine begrenzte App offen ist
    expect(screen.getByText('10 Min. übrig')).toBeTruthy();
    expect(screen.getByText('Aus Tickets')).toBeTruthy();
    expect(screen.getByText(/läuft nur, solange eine begrenzte App offen ist/)).toBeTruthy();
  });

  test('eigene Tickets: 2 Stück à 20 Minuten', async () => {
    const grantBonus = jest.fn(async (_p: EnforcementPlan, _m: number) => {});
    const runtime = makeRuntime({ isLimitReached: async () => true, getUsedMinutes: async () => 30, grantBonus });
    const alert = jest.spyOn(Dialog, 'alert');
    await render(wrap(dash(runtime, { ...baseSettings, ticketsPerWeek: 2, ticketMinutes: 20 })));
    await waitFor(() => expect(screen.getByText('2 von 2 übrig')).toBeTruthy());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Ticket einlösen (+20 Min.)' }).props.accessibilityState?.disabled).toBe(false),
    );
    await fireEvent.press(screen.getByText('Ticket einlösen (+20 Min.)'));
    await act(async () => press(alert, 'Einlösen'));
    await waitFor(() => expect(grantBonus).toHaveBeenCalledTimes(1));
    expect(grantBonus.mock.calls[0][1]).toBe(20);
    expect(grantBonus.mock.calls[0][0].bonusMinutes).toBe(20);
    await waitFor(() => expect(screen.getByText('1 von 2 übrig')).toBeTruthy());
  });

  test('nach Ablauf der Sperre: ändern nur mit Bildschirmcode', async () => {
    await storage.saveParentPassword(PW);
    const onChange = jest.fn();
    const expired = { ...baseSettings, lockedUntil: new Date(Date.now() - 1000).toISOString() };
    await render(wrap(dash(makeRuntime({}), expired, onChange)));
    await waitFor(() => expect(screen.getByText('Einstellungen ändern')).toBeTruthy());
    await fireEvent.press(screen.getByText('Einstellungen ändern'));
    expect(screen.getByText('Bildschirmcode')).toBeTruthy();
    await typeCode('000001');
    await waitFor(() => expect(screen.getByText('Falscher Code. Noch 4 Versuche.')).toBeTruthy());
    expect(onChange).not.toHaveBeenCalled();
    await typeCode(PW);
    await waitFor(() => expect(onChange).toHaveBeenCalled());
  });
});

describe('Eltern-Bereich', () => {
  test('mit Code: Zeit sparen einschalten und ein App-Limit setzen', async () => {
    await storage.saveParentPassword(PW);
    const setAppLimits = jest.fn(async (_l: unknown) => {});
    const runtime = makeRuntime({ isLimitReached: async () => false, getUsedMinutes: async () => 5, setAppLimits });
    await render(wrap(dash(runtime)));
    await waitFor(() => expect(screen.getByText('Eltern-Bereich öffnen')).toBeTruthy());
    await fireEvent.press(screen.getByText('Zeit für einzelne Apps festlegen'));
    await typeCode(PW);
    await waitFor(() => expect(screen.getByText('Für Eltern')).toBeTruthy());

    await fireEvent.press(screen.getByRole('switch'));
    await waitFor(() => expect(screen.getByRole('switch').props.accessibilityState?.checked).toBe(true));
    expect((await storage.loadParentOptions()).rollover).toBe(true);

    await fireEvent.press(screen.getByText('Zeit für eine App festlegen'));
    await fireEvent.press(screen.getByText('YouTube'));
    await fireEvent.press(screen.getByText('45 Min.'));
    await fireEvent.press(screen.getByText('Zeit speichern (1 App)'));
    await waitFor(() => expect(screen.getByText('45 Min. pro Tag')).toBeTruthy());
    expect(setAppLimits).toHaveBeenLastCalledWith([{ id: 'YouTube', label: 'YouTube', minutes: 45, extraToday: 0 }]);

    // Eigene App-Zeit nur heute verlängern (der Bereich ist schon mit dem Code geöffnet)
    await fireEvent.press(screen.getByLabelText('Zeit für YouTube heute verlängern'));
    await fireEvent.press(screen.getByText('+30 Min.'));
    await fireEvent.press(screen.getByText('YouTube heute +30 Min.'));
    await waitFor(() => expect(screen.getByText('45 Min. pro Tag, heute +30 Min.')).toBeTruthy());
    expect(setAppLimits).toHaveBeenLastCalledWith([{ id: 'YouTube', label: 'YouTube', minutes: 45, extraToday: 30 }]);

    await fireEvent.press(screen.getByLabelText('Zeit für YouTube entfernen'));
    await waitFor(() => expect(screen.queryByText('45 Min. pro Tag, heute +30 Min.')).toBeNull());
    expect(setAppLimits).toHaveBeenLastCalledWith([]);
    await fireEvent.press(screen.getByText('Fertig'));
    await waitFor(() => expect(screen.getByText('Zeit pro App')).toBeTruthy());
  });

  test('Schul-Modus mit festen Schulzeiten einschalten', async () => {
    await storage.saveParentPassword(PW);
    const setSchoolBlocks = jest.fn(async (_b: { start: number; end: number }[]) => {});
    const runtime = makeRuntime({ isLimitReached: async () => false, getUsedMinutes: async () => 5, setSchoolBlocks });
    await render(wrap(dash(runtime)));
    await waitFor(() => expect(screen.getByText('Eltern-Bereich öffnen')).toBeTruthy());
    await fireEvent.press(screen.getByText('Eltern-Bereich öffnen'));
    await typeCode(PW);
    await waitFor(() => expect(screen.getByText('Schul-Modus einrichten')).toBeTruthy());
    await fireEvent.press(screen.getByText('Schul-Modus einrichten'));
    await fireEvent.press(screen.getByLabelText('Schul-Modus einschalten'));
    await waitFor(() => expect(screen.getByText('Feste Schulzeiten')).toBeTruthy());
    await fireEvent.press(screen.getByText('Feste Schulzeiten'));
    await waitFor(() => expect(screen.getByText('Nächste Sperrzeiten')).toBeTruthy());
    const blocks = setSchoolBlocks.mock.calls[setSchoolBlocks.mock.calls.length - 1][0];
    expect(blocks.length).toBeGreaterThan(5);
    expect(new Date(blocks[0].start).getHours()).toBe(8);
    expect((await storage.loadSchool()).enabled).toBe(true);
    await fireEvent.press(screen.getByText('Fertig'));
    await waitFor(() => expect(screen.getByText('Schul-Modus ändern')).toBeTruthy());
    await fireEvent.press(screen.getByText('Fertig'));
    await waitFor(() => expect(screen.getByText('Schule')).toBeTruthy());
  });

  test('4-stelliger Code wird nach 4 Ziffern geprüft', async () => {
    await storage.saveParentPassword('4829');
    await render(wrap(dash(makeRuntime({ isLimitReached: async () => false, getUsedMinutes: async () => 5 }))));
    await waitFor(() => expect(screen.getByText('Eltern-Bereich öffnen')).toBeTruthy());
    await fireEvent.press(screen.getByText('Eltern-Bereich öffnen'));
    await typeCode('4829');
    await waitFor(() => expect(screen.getByText('Für Eltern')).toBeTruthy());
  });

  test('iPhone: ohne Minuten keine Einzel-Limits und kein Übertrag', async () => {
    await storage.saveParentPassword(PW);
    const runtime = makeRuntime({ supportsAppDetails: false, getUsedMinutes: async () => null, isLimitReached: async () => false });
    await render(wrap(dash(runtime)));
    await waitFor(() => expect(screen.getByText(/zeigt Apple die Minuten pro App nur in den Einstellungen/)).toBeTruthy());
    await fireEvent.press(screen.getByText('Eltern-Bereich öffnen'));
    await typeCode(PW);
    await waitFor(() => expect(screen.getByText('Für Eltern')).toBeTruthy());
    expect(screen.getByRole('switch').props.accessibilityState?.disabled).toBe(true);
    expect(screen.queryByText('Zeit für eine App festlegen')).toBeNull();
  });
});

describe('Zeit sparen', () => {
  test('ungenutzte Zeit von gestern kommt aufs Zeit-Konto', async () => {
    const { updatePeriod } = require('../rollover') as typeof import('../rollover');
    const { periodKey, previousPeriodKey } = require('../../logic/rules') as typeof import('../../logic/rules');
    const now = new Date();
    const ensureRunning = jest.fn(async (_p: EnforcementPlan) => {});
    const adapter = { ...makeRuntime({}).adapter, getPreviousPeriodUsedMinutes: async () => 18, ensureRunning };
    await storage.savePeriodLog({ key: previousPeriodKey('daily', now), allowed: 30 });

    // ohne Erlaubnis der Eltern: nichts
    expect(await updatePeriod(adapter, baseSettings, now)).toBe(0);
    expect((await storage.loadPeriodLog())?.key).toBe(periodKey('daily', now));

    await storage.saveParentOptions({ rollover: true, appLimits: [] });
    await storage.savePeriodLog({ key: previousPeriodKey('daily', now), allowed: 30 });
    expect(await updatePeriod(adapter, baseSettings, now)).toBe(12);
    expect((await storage.loadCredits())?.carry).toBe(12);
    expect(ensureRunning.mock.calls[0][0].bonusMinutes).toBe(12);
    expect(await storage.loadPeriodLog()).toEqual({ key: periodKey('daily', now), allowed: 42 });
    // nur einmal pro Tag
    expect(await updatePeriod(adapter, baseSettings, now)).toBe(0);
    expect((await storage.loadCredits())?.carry).toBe(12);
  });
});

describe('Notfallknopf', () => {
  test('Elternteil gibt Zeit mit dem Bildschirmcode', async () => {
    await storage.saveParentPassword(PW);
    const grantBonus = jest.fn(async (_p: EnforcementPlan, _m: number) => {});
    const runtime = makeRuntime({ isLimitReached: async () => true, grantBonus });
    const alert = jest.spyOn(Dialog, 'alert');
    await render(wrap(<Emergency runtime={runtime} settings={baseSettings} onClose={() => {}} />));
    await fireEvent.press(screen.getAllByText('1 Std.').at(-1)!); // Auswahl "Elternteil ist da"
    await fireEvent.press(screen.getByText('1 Std. hinzufügen'));
    await waitFor(() => expect(screen.getByText('Ein Elternteil gibt jetzt den Bildschirmcode ein.')).toBeTruthy());
    await typeCode('999999');
    await waitFor(() => expect(screen.getByText('Falscher Code. Noch 4 Versuche.')).toBeTruthy());
    expect(grantBonus).not.toHaveBeenCalled();
    await typeCode(PW);
    await waitFor(() => expect(grantBonus).toHaveBeenCalledTimes(1));
    expect(grantBonus.mock.calls[0][1]).toBe(60);
    expect(grantBonus.mock.calls[0][0].bonusMinutes).toBe(60);
    expect((await storage.loadCredits())?.minutes).toBe(60);
    await waitFor(() => expect(lastAlert(alert).title).toBe('Zeit überwiesen'));
  });

  test('kein Code nötig, solange die Zeit noch läuft: es geht gar nicht', async () => {
    await storage.saveParentPassword(PW);
    const alert = jest.spyOn(Dialog, 'alert');
    const runtime = makeRuntime({ isLimitReached: async () => false });
    await render(wrap(<Emergency runtime={runtime} settings={baseSettings} onClose={() => {}} />));
    await fireEvent.press(screen.getByText('30 Min. hinzufügen'));
    await waitFor(() => expect(lastAlert(alert).title).toBe('Die Zeit läuft noch'));
    expect(screen.queryByText('Ein Elternteil gibt jetzt den Bildschirmcode ein.')).toBeNull();
  });

  test('nach 5 falschen Versuchen ist kurz Pause', async () => {
    await storage.saveParentPassword(PW);
    const grantBonus = jest.fn(async (_p: EnforcementPlan, _m: number) => {});
    const runtime = makeRuntime({ isLimitReached: async () => true, grantBonus });
    await render(wrap(<Emergency runtime={runtime} settings={baseSettings} onClose={() => {}} />));
    await fireEvent.press(screen.getByText('30 Min. hinzufügen'));
    await waitFor(() => expect(screen.getByLabelText('Ziffer 1')).toBeTruthy());
    for (let i = 0; i < 5; i++) {
      await typeCode('000001');
      await waitFor(() => expect(screen.getByText(/Falscher Code|Zu viele Versuche/)).toBeTruthy());
    }
    await typeCode(PW);
    await waitFor(() => expect(screen.getByText(/Zu viele Versuche/)).toBeTruthy());
    expect(grantBonus).not.toHaveBeenCalled();
  });
});

function fakeRemote(initial: RemoteStatus = { pending: null, answers: [] }) {
  const state = { ...initial };
  const remote = {
    enabled: true,
    request: jest.fn(async (input: { wantedMinutes: number }) => {
      state.pending = { id: 'r1', wantedMinutes: input.wantedMinutes, createdAt: new Date().toISOString() };
    }),
    status: jest.fn(async () => ({ pending: state.pending, answers: state.answers })),
    ack: jest.fn(async (ids: string[]) => {
      state.answers = state.answers.filter((a) => !ids.includes(a.id));
    }),
  };
  return { remote, state };
}

describe('Mehr Zeit per E-Mail', () => {
  test('Kind fragt, Eltern schenken 45 Min. aus der Ferne, Zeit kommt an', async () => {
    const { remote, state } = fakeRemote();
    const grantBonus = jest.fn(async (_p: EnforcementPlan, _m: number) => {});
    const runtime = makeRuntime({ isLimitReached: async () => true, grantBonus }, remote);
    const alert = jest.spyOn(Dialog, 'alert');
    await render(wrap(<Emergency runtime={runtime} settings={baseSettings} onClose={() => {}} />));
    await waitFor(() => expect(remote.status).toHaveBeenCalled());

    await fireEvent.press(screen.getAllByText('45 Min.')[0]);
    await fireEvent.changeText(screen.getByLabelText('Nachricht (freiwillig)'), 'Mathe-Video');
    await fireEvent.press(screen.getByText('Anfrage per E-Mail senden'));
    await waitFor(() => expect(remote.request).toHaveBeenCalledTimes(1));
    const arg = remote.request.mock.calls[0][0] as Record<string, unknown>;
    expect(arg).toMatchObject({ parentEmail: 'papa@example.de', childName: 'Tom', wantedMinutes: 45, message: 'Mathe-Video' });
    expect((arg.expiresAt as Date).getTime()).toBeGreaterThan(Date.now());
    await waitFor(() => expect(lastAlert(alert).title).toBe('Anfrage verschickt'));
    expect(screen.getByText(/ist seit .* bei papa@example.de/)).toBeTruthy();

    // Eltern antworten auf der Eltern-Seite
    state.pending = null;
    state.answers = [{ id: 'r1', approved: true, minutes: 45, decidedAt: new Date().toISOString() }];
    await fireEvent.press(screen.getByText('Nach Antwort schauen'));
    await waitFor(() => expect(grantBonus).toHaveBeenCalledTimes(1));
    expect(grantBonus.mock.calls[0][1]).toBe(45);
    expect((await storage.loadCredits())?.minutes).toBe(45);
    expect(remote.ack).toHaveBeenCalledWith(['r1']);
    await waitFor(() => expect(lastAlert(alert).title).toBe('Zeit ist da'));
  });

  test('Anfrage geht nur, wenn die Zeit aufgebraucht ist', async () => {
    const { remote } = fakeRemote();
    const alert = jest.spyOn(Dialog, 'alert');
    const runtime = makeRuntime({ isLimitReached: async () => false }, remote);
    await render(wrap(<Emergency runtime={runtime} settings={baseSettings} onClose={() => {}} />));
    await fireEvent.press(screen.getByText('Anfrage per E-Mail senden'));
    await waitFor(() => expect(lastAlert(alert).title).toBe('Die Zeit läuft noch'));
    expect(remote.request).not.toHaveBeenCalled();
  });

  test('geschenkte Zeit wartet, solange die eigene Zeit noch läuft', async () => {
    const { remote } = fakeRemote({
      pending: null,
      answers: [{ id: 'r2', approved: true, minutes: 30, decidedAt: null }],
    });
    const grantBonus = jest.fn(async (_p: EnforcementPlan, _m: number) => {});
    const runtime = makeRuntime({ isLimitReached: async () => false, getUsedMinutes: async () => 5, grantBonus }, remote);
    await render(wrap(dash(runtime)));
    await waitFor(() => expect(screen.getByText(/30 Min\. von deinen Eltern warten auf dich/)).toBeTruthy());
    expect(grantBonus).not.toHaveBeenCalled();
    expect(remote.ack).not.toHaveBeenCalled();
  });

  test('Ablehnung wird angezeigt und bestätigt', async () => {
    const { remote } = fakeRemote({
      pending: null,
      answers: [{ id: 'r3', approved: false, minutes: 0, decidedAt: null }],
    });
    const alert = jest.spyOn(Dialog, 'alert');
    const runtime = makeRuntime({ isLimitReached: async () => true }, remote);
    await render(wrap(dash(runtime)));
    await waitFor(() => expect(lastAlert(alert).title).toBe('Leider nein'));
    expect(remote.ack).toHaveBeenCalledWith(['r3']);
  });

  test('Zeit zählt nie doppelt, auch wenn die Bestätigung fehlschlägt', async () => {
    const { remote } = fakeRemote({
      pending: null,
      answers: [{ id: 'r4', approved: true, minutes: 15, decidedAt: null }],
    });
    remote.ack.mockImplementation(async () => {
      throw new Error('offline');
    });
    const grantBonus = jest.fn(async (_p: EnforcementPlan, _m: number) => {});
    const runtime = makeRuntime({ isLimitReached: async () => true, grantBonus }, remote);
    const { syncRemote } = require('../remoteSync') as typeof import('../remoteSync');
    expect((await syncRemote(runtime, baseSettings))?.applied).toBe(15);
    expect((await syncRemote(runtime, baseSettings))?.applied).toBe(0);
    expect(grantBonus).toHaveBeenCalledTimes(1);
    expect((await storage.loadCredits())?.minutes).toBe(15);
  });
});

describe('Intro-Slideshow', () => {
  test('vier Folien, dann Los geht’s', async () => {
    const onDone = jest.fn();
    await render(wrap(<Intro onDone={onDone} />));
    // Breite messen lassen, damit die Folien erscheinen
    await fireEvent(screen.getByTestId('intro-slides'), 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });
    expect(screen.getByText('Deine Zeit gehört dir.')).toBeTruthy();
    for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByText('Weiter'));
    expect(screen.queryByText('Überspringen')).toBeNull();
    await fireEvent.press(screen.getByText('Los geht’s'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  test('Überspringen', async () => {
    const onDone = jest.fn();
    await render(wrap(<Intro onDone={onDone} />));
    await fireEvent.press(screen.getByText('Überspringen'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
