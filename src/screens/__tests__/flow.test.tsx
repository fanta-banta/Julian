import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { changeStart, DEFAULT_SCHOOL } from '../../logic/school';
import { Dialog } from '../../dialog';
import { getRuntime, Runtime } from '../../platform/runtime';
import type { LessonBlock, ScreenTimeAdapter } from '../../platform/types';
import { storage } from '../../storage';
import { Dashboard } from '../Dashboard';
import { Intro } from '../Intro';
import { Onboarding } from '../Onboarding';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (el: React.ReactElement) => <SafeAreaProvider initialMetrics={metrics}>{el}</SafeAreaProvider>;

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
    const onDone = jest.fn<() => void>();
    const runtime = getRuntime(true);
    const setSchoolBlocks = jest.spyOn(runtime.adapter, 'setSchoolBlocks');
    await render(wrap(<Onboarding runtime={runtime} onDone={onDone} />));
    expect(screen.getByText('Erst die Erlaubnis')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Zugriff auf Bildschirmzeit (Vorschau)')).toBeTruthy());
    await fireEvent.press(screen.getByText('Weiter'));
    await waitFor(() => expect(screen.getByText('Wann ist Unterricht?')).toBeTruthy());
    await fireEvent.press(screen.getByText('Vorschau: Beispiel-Stundenplan'));
    await fireEvent.press(screen.getByText('Stundenplan laden'));
    await waitFor(() => expect(screen.getByText('Nächste Sperrzeiten')).toBeTruthy());
    expect((await storage.loadSchool()).enabled).toBe(true);
    await fireEvent.press(screen.getByText('Weiter'));
    await waitFor(() => expect(screen.getByText('Alles bereit')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('Stundenplan aus WebUntis')).toBeTruthy());
    await fireEvent.press(screen.getByText('Schul-Modus starten'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(setSchoolBlocks).toHaveBeenCalled();
  });

  test('feste Schulzeiten gelten sofort', async () => {
    const onDone = jest.fn<() => void>();
    const setSchoolBlocks = jest.fn(async (_b: LessonBlock[]) => {});
    await render(wrap(<Onboarding runtime={makeRuntime({ setSchoolBlocks })} onDone={onDone} />));
    await waitFor(() => expect(screen.getByText('Zugriff auf Bildschirmzeit (Vorschau)')).toBeTruthy());
    await fireEvent.press(screen.getByText('Weiter'));
    await waitFor(() => expect(screen.getByText('Feste Schulzeiten')).toBeTruthy());
    await fireEvent.press(screen.getByText('Feste Schulzeiten'));
    await waitFor(() => expect(screen.getByText('Nächste Sperrzeiten')).toBeTruthy());
    const blocks = setSchoolBlocks.mock.calls[setSchoolBlocks.mock.calls.length - 1][0];
    expect(new Date(blocks[0].start).getHours()).toBe(8);
    await fireEvent.press(screen.getByText('Weiter'));
    await waitFor(() => expect(screen.getByText('Feste Schulzeiten')).toBeTruthy());
    await fireEvent.press(screen.getByText('Schul-Modus starten'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });
});

const allDay = {
  ...DEFAULT_SCHOOL,
  enabled: true,
  source: 'fixed' as const,
  fixedDays: [1, 2, 3, 4, 5, 6, 7],
  fixedStart: 0,
  fixedEnd: 23 * 60 + 59,
};

describe('Übersicht', () => {
  test('während des Unterrichts: gesperrt bis Schulschluss', async () => {
    await storage.saveSchool(allDay);
    await render(wrap(<Dashboard runtime={makeRuntime()} />));
    await waitFor(() => expect(screen.getByText('Unterricht.')).toBeTruthy());
    expect(screen.getByText('Bis 23:59 Uhr sind alle Apps gesperrt. Telefon und Notruf gehen immer.')).toBeTruthy();
    expect(screen.queryByText('Eltern-Bereich öffnen')).toBeNull();
  });

  test('Ausschalten gilt erst nach der folgenden Woche und lässt sich zurücknehmen', async () => {
    jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
    await storage.saveSchool(allDay);
    const setSchoolBlocks = jest.fn(async (_b: LessonBlock[]) => {});
    await render(wrap(<Dashboard runtime={makeRuntime({ setSchoolBlocks })} />));
    await waitFor(() => expect(screen.getByText('Unterricht.')).toBeTruthy());
    await fireEvent.press(screen.getByText('Zeiten ändern'));
    await waitFor(() => expect(screen.getByLabelText('Schul-Modus an')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Schul-Modus an'));
    await fireEvent.press(screen.getByText(/übernehmen$/));
    await waitFor(() => expect(screen.getByText('Unterricht.')).toBeTruthy());
    // Heute bleibt alles gesperrt
    expect(setSchoolBlocks.mock.calls[setSchoolBlocks.mock.calls.length - 1][0].length).toBeGreaterThan(0);
    const pending = await storage.loadPendingSchool();
    expect(pending?.school.enabled).toBe(false);
    expect(pending?.from).toBe(changeStart(new Date()));
    expect(screen.getByText(/Der Schul-Modus ist ab/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Änderung zurücknehmen'));
    await waitFor(() => expect(screen.queryByText(/Der Schul-Modus ist ab/)).toBeNull());
    expect(await storage.loadPendingSchool()).toBeNull();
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
