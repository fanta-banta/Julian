import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DEFAULT_SCHOOL } from '../../logic/school';
import { getRuntime, Runtime } from '../../platform/runtime';
import type { LessonBlock, ScreenTimeAdapter } from '../../platform/types';
import { storage } from '../../storage';
import { Dashboard } from '../Dashboard';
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

const PW = '482915';

/** Tippt einen Code ins Zahlenfeld */
async function typeCode(code: string) {
  for (const d of code) await fireEvent.press(screen.getByLabelText(`Ziffer ${d}`));
}

beforeEach(async () => {
  jest.restoreAllMocks();
  await storage.clearAll();
});

function makeRuntime(overrides: Partial<ScreenTimeAdapter> = {}): Runtime {
  const base = getRuntime(true);
  return { ...base, demo: false, adapter: { ...base.adapter, ...overrides } };
}

describe('Einrichtung', () => {
  test('Vorschau: ohne Eingaben bis zum Start, mit Beispiel-Stundenplan', async () => {
    const onDone = jest.fn<(code: string) => void>();
    const runtime = getRuntime(true);
    const setSchoolBlocks = jest.spyOn(runtime.adapter, 'setSchoolBlocks');
    await render(wrap(<Onboarding runtime={runtime} onDone={onDone} />));
    expect(screen.getByText('Erst die Erlaubnis')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Zugriff auf Bildschirmzeit (Vorschau)')).toBeTruthy());
    await fireEvent.press(screen.getByText('Weiter'));
    expect(screen.getByText('Ein Elternteil legt den Code fest')).toBeTruthy();
    await fireEvent.press(screen.getByText('Weiter')); // Code ist in der Vorschau festgelegt
    await waitFor(() => expect(screen.getByText('Wann ist Unterricht?')).toBeTruthy());
    // ohne Zeiten geht es nicht weiter
    expect(screen.getByText('Weiter').parent?.props.accessibilityState?.disabled ?? true).toBeTruthy();
    await fireEvent.press(screen.getByText('Vorschau: Beispiel-Stundenplan'));
    await fireEvent.press(screen.getByText('Stundenplan laden'));
    await waitFor(() => expect(screen.getByText('Nächste Sperrzeiten')).toBeTruthy());
    expect((await storage.loadSchool()).enabled).toBe(true);
    await fireEvent.press(screen.getByText('Weiter'));
    await waitFor(() => expect(screen.getByText('Alles bereit')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('Stundenplan aus WebUntis')).toBeTruthy());
    await fireEvent.press(screen.getByText('Schul-Modus starten'));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('123456'));
    expect(setSchoolBlocks).toHaveBeenCalled();
  });

  test('Eltern-Code muss wiederholt werden, feste Schulzeiten', async () => {
    const onDone = jest.fn<(code: string) => void>();
    const setSchoolBlocks = jest.fn(async (_b: LessonBlock[]) => {});
    await render(wrap(<Onboarding runtime={makeRuntime({ setSchoolBlocks })} onDone={onDone} />));
    await waitFor(() => expect(screen.getByText('Zugriff auf Bildschirmzeit (Vorschau)')).toBeTruthy());
    await fireEvent.press(screen.getByText('Weiter'));
    await typeCode(PW);
    expect(screen.getByText('Code wiederholen')).toBeTruthy();
    await typeCode('111111');
    await waitFor(() => expect(screen.getByText('Die Codes stimmen nicht überein. Bitte noch einmal.')).toBeTruthy());
    await typeCode(PW);
    await typeCode(PW);
    await waitFor(() => expect(screen.getByText('Code ist festgelegt')).toBeTruthy());
    await fireEvent.press(screen.getByText('Weiter'));
    await waitFor(() => expect(screen.getByText('Feste Schulzeiten')).toBeTruthy());
    await fireEvent.press(screen.getByText('Feste Schulzeiten'));
    await waitFor(() => expect(screen.getByText('Nächste Sperrzeiten')).toBeTruthy());
    const blocks = setSchoolBlocks.mock.calls[setSchoolBlocks.mock.calls.length - 1][0];
    expect(new Date(blocks[0].start).getHours()).toBe(8);
    await fireEvent.press(screen.getByText('Weiter'));
    await waitFor(() => expect(screen.getByText('Feste Schulzeiten')).toBeTruthy());
    await fireEvent.press(screen.getByText('Schul-Modus starten'));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(PW));
  });
});

describe('Übersicht', () => {
  test('während des Unterrichts: gesperrt bis Schulschluss', async () => {
    const now = new Date();
    await storage.saveSchool({
      ...DEFAULT_SCHOOL,
      enabled: true,
      source: 'fixed',
      fixedDays: [1, 2, 3, 4, 5, 6, 7],
      fixedStart: 0,
      fixedEnd: 23 * 60 + 59,
    });
    await render(wrap(<Dashboard runtime={makeRuntime()} />));
    await waitFor(() => expect(screen.getByText('Unterricht.')).toBeTruthy());
    expect(screen.getByText('Bis 23:59 Uhr sind alle Apps gesperrt. Telefon und Notruf gehen immer.')).toBeTruthy();
    expect(now).toBeTruthy();
  });

  test('Eltern-Bereich: heute aussetzen und ausschalten nur mit Code', async () => {
    await storage.saveParentPassword(PW);
    await storage.saveSchool({
      ...DEFAULT_SCHOOL,
      enabled: true,
      source: 'fixed',
      fixedDays: [1, 2, 3, 4, 5, 6, 7],
      fixedStart: 0,
      fixedEnd: 23 * 60 + 59,
    });
    const setSchoolBlocks = jest.fn(async (_b: LessonBlock[]) => {});
    await render(wrap(<Dashboard runtime={makeRuntime({ setSchoolBlocks })} />));
    await waitFor(() => expect(screen.getByText('Unterricht.')).toBeTruthy());
    await fireEvent.press(screen.getByText('Eltern-Bereich öffnen'));
    await typeCode('000001');
    await waitFor(() => expect(screen.getByText('Falscher Code. Noch 4 Versuche.')).toBeTruthy());
    await typeCode(PW);
    await waitFor(() => expect(screen.getByText('Für heute aussetzen')).toBeTruthy());
    await fireEvent.press(screen.getByText('Für heute aussetzen'));
    await waitFor(() => expect(screen.getByText('Heute doch wieder sperren')).toBeTruthy());
    // heute keine Sperre mehr, morgen wieder
    const blocks = setSchoolBlocks.mock.calls[setSchoolBlocks.mock.calls.length - 1][0];
    expect(blocks.every((b) => b.start >= new Date().setHours(24, 0, 0, 0))).toBe(true);
    await fireEvent.press(screen.getByText('Fertig'));
    await waitFor(() => expect(screen.getByText('Ausgesetzt.')).toBeTruthy());

    await fireEvent.press(screen.getByText('Eltern-Bereich öffnen'));
    await typeCode(PW);
    await waitFor(() => expect(screen.getByLabelText('Schul-Modus einschalten')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Schul-Modus einschalten'));
    await waitFor(() => expect(setSchoolBlocks).toHaveBeenLastCalledWith([]));
    await fireEvent.press(screen.getByText('Fertig'));
    await waitFor(() => expect(screen.getByText('Aus.')).toBeTruthy());
  });

  test('Warnung bei verstellter Uhr', async () => {
    await storage.saveSchool({ ...DEFAULT_SCHOOL, enabled: true, source: 'fixed' });
    const runtime = makeRuntime({
      getTamperWarnings: async () => [{ kind: 'clock', text: 'Die Uhrzeit wurde verstellt.' }],
    });
    await render(wrap(<Dashboard runtime={runtime} />));
    await waitFor(() => expect(screen.getByText('Uhrzeit verstellt')).toBeTruthy());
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
    expect(screen.getByText('Unterricht ist handyfrei.')).toBeTruthy();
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
