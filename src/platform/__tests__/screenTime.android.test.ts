import { describe, expect, jest, test } from '@jest/globals';

jest.mock('../../../modules/screen-time-android', () => ({
  __esModule: true,
  default: {
    hasUsageAccess: jest.fn(() => true),
    hasOverlayPermission: jest.fn(() => false),
    openUsageAccessSettings: jest.fn(),
    openOverlaySettings: jest.fn(),
    isProtectionActive: jest.fn(() => false),
    wasProtectionRemoved: jest.fn(() => true),
    openProtectionSettings: jest.fn(),
    isClockTampered: jest.fn(() => true),
    getInstalledApps: jest.fn(async () => []),
    getUsedMinutes: jest.fn(async (_p: string[], _period: string) => 50),
    setRules: jest.fn(),
    setBonus: jest.fn(),
    startEnforcement: jest.fn(),
    stopEnforcement: jest.fn(),
    getUsageByApp: jest.fn(async () => [
      { packageName: 'com.a', label: 'a-system', minutes: 5 },
      { packageName: 'com.c', label: 'C-System', minutes: 20 },
    ]),
    getUsedMinutesBetween: jest.fn(async () => 33),
    setAppLimits: jest.fn(),
    setSchoolBlocks: jest.fn(),
  },
}));

import { periodKey } from '../../logic/rules';
import { previousPeriod, screenTime } from '../screenTime.android';
import type { EnforcementPlan } from '../types';

const mockNative = (require('../../../modules/screen-time-android') as { default: any }).default;

const plan: EnforcementPlan = {
  mode: 'daily',
  limitMinutes: 45,
  selection: { count: 3, summary: 'A, B, C', packages: ['com.a', 'com.b', 'com.c'] },
  exceptions: { count: 1, summary: 'B', packages: ['com.b'] },
  bonusMinutes: 10,
};

describe('Android', () => {
  test('Regeln: Ausnahmen werden nicht gesperrt, Bonus gilt für heute, Dienst startet', async () => {
    await screenTime.applyRules(plan);
    expect(mockNative.setRules).toHaveBeenCalledWith(['com.a', 'com.c'], 45, 'day');
    expect(mockNative.setBonus).toHaveBeenCalledWith(periodKey('daily', new Date()), 10);
    expect(mockNative.startEnforcement).toHaveBeenCalled();
  });

  test('Wochenguthaben nutzt den Wochen-Zeitraum', async () => {
    await screenTime.grantBonus({ ...plan, mode: 'weekly', bonusMinutes: 40 }, 30);
    expect(mockNative.setRules).toHaveBeenLastCalledWith(['com.a', 'com.c'], 45, 'week');
    expect(mockNative.setBonus).toHaveBeenLastCalledWith(periodKey('weekly', new Date()), 40);
  });

  test('Limit erreicht erst bei Limit + Bonus', async () => {
    mockNative.getUsedMinutes.mockResolvedValueOnce(54);
    expect(await screenTime.isLimitReached(plan)).toBe(false);
    mockNative.getUsedMinutes.mockResolvedValueOnce(55);
    expect(await screenTime.isLimitReached(plan)).toBe(true);
    mockNative.getUsedMinutes.mockResolvedValueOnce(-1); // kein Nutzungszugriff
    expect(await screenTime.getUsedMinutes(plan)).toBeNull();
  });

  test('Berechtigungen', async () => {
    const steps = await screenTime.getPermissionSteps();
    expect(steps.map((s) => [s.key, s.granted])).toEqual([
      ['usage', true],
      ['overlay', false],
      ['admin', false],
    ]);
    await screenTime.requestPermission('overlay');
    expect(mockNative.openOverlaySettings).toHaveBeenCalled();
    await screenTime.requestPermission('admin');
    expect(mockNative.openProtectionSettings).toHaveBeenCalled();
  });

  test('Warnungen bei verstellter Uhr und ausgeschaltetem Schutz', async () => {
    const warnings = await screenTime.getTamperWarnings!();
    expect(warnings).toHaveLength(2);
    expect(warnings.map((w) => w.kind)).toEqual(['clock', 'protection']);
    expect(warnings[0].text).toContain('Uhrzeit');
  });

  test('Zeit pro App, gestern und Einzel-Limits', async () => {
    const p = { ...plan, selection: { ...plan.selection, labels: ['A', 'B', 'C'] } };
    expect(await screenTime.getUsageByApp(p)).toEqual([
      { id: 'com.c', label: 'C', minutes: 20 },
      { id: 'com.a', label: 'A', minutes: 5 },
    ]);
    expect(mockNative.getUsageByApp).toHaveBeenCalledWith(['com.a', 'com.c'], 'day');
    expect(await screenTime.getPreviousPeriodUsedMinutes(plan)).toBe(33);
    const [, start, end] = mockNative.getUsedMinutesBetween.mock.calls[0] as [string[], number, number];
    expect(end - start).toBeGreaterThan(22 * 3600000);
    await screenTime.setAppLimits([
      { id: 'com.x', label: 'X', minutes: 30, extraToday: 15 },
      { id: 'com.y', label: 'Y', minutes: 60 },
    ]);
    expect(mockNative.setAppLimits).toHaveBeenCalledWith(['com.x', 'com.y'], [30, 60], periodKey('daily', new Date()), [15, 0]);
  });

  test('vorheriger Zeitraum: gestern bzw. letzte Woche', () => {
    const now = new Date(2026, 11, 16, 15); // Mittwoch
    expect(previousPeriod({ mode: 'daily' }, now)).toEqual({ start: new Date(2026, 11, 15), end: new Date(2026, 11, 16) });
    expect(previousPeriod({ mode: 'weekly' }, now)).toEqual({ start: new Date(2026, 11, 7), end: new Date(2026, 11, 14) });
  });

  test('Schul-Modus: Unterrichtszeiten gehen an den Dienst', async () => {
    await screenTime.setSchoolBlocks([{ start: 1000, end: 5000 }]);
    expect(mockNative.setSchoolBlocks).toHaveBeenCalledWith([1000], [5000]);
    expect(mockNative.startEnforcement).toHaveBeenCalled();
  });
});
