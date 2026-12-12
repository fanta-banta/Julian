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
    setSchoolBlocks: jest.fn(),
    startEnforcement: jest.fn(),
    stopEnforcement: jest.fn(),
  },
}));

import { screenTime } from '../screenTime.android';

const mockNative = (require('../../../modules/screen-time-android') as { default: any }).default;

describe('Android-Adapter', () => {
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
    expect(warnings.map((w) => w.kind)).toEqual(['clock', 'protection']);
  });

  test('Unterrichtszeiten gehen an den Dienst; ohne Zeiten wird er beendet', async () => {
    await screenTime.setSchoolBlocks([{ start: 1000, end: 5000 }]);
    expect(mockNative.setSchoolBlocks).toHaveBeenCalledWith([1000], [5000]);
    expect(mockNative.startEnforcement).toHaveBeenCalled();
    await screenTime.setSchoolBlocks([]);
    expect(mockNative.stopEnforcement).toHaveBeenCalled();
  });
});
