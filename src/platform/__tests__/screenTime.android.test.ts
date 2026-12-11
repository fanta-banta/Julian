import { describe, expect, jest, test } from '@jest/globals';

jest.mock('../../../modules/screen-time-android', () => ({
  __esModule: true,
  default: {
    hasUsageAccess: jest.fn(() => true),
    hasOverlayPermission: jest.fn(() => false),
    openUsageAccessSettings: jest.fn(),
    openOverlaySettings: jest.fn(),
    getInstalledApps: jest.fn(async () => []),
    getUsedMinutes: jest.fn(async (_p: string[], _period: string) => 50),
    setRules: jest.fn(),
    setBonus: jest.fn(),
    startEnforcement: jest.fn(),
    stopEnforcement: jest.fn(),
  },
}));

import { periodKey } from '../../logic/rules';
import { screenTime } from '../screenTime.android';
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
    ]);
    await screenTime.requestPermission('overlay');
    expect(mockNative.openOverlaySettings).toHaveBeenCalled();
  });
});
