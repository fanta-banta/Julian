import { describe, expect, test } from '@jest/globals';
import { addAppExtra, appExtraToday, effectiveAppLimits, removeAppLimit, upsertAppLimits, normalizeParentOptions } from '../logic/parentOptions';

describe('Einzel-Limits', () => {
  test('hinzufügen, ersetzen, entfernen', () => {
    let l = upsertAppLimits([], [{ id: 'yt', label: 'YouTube' }, { id: 'ig', label: 'Instagram' }], 30);
    expect(l.map((x) => x.label)).toEqual(['Instagram', 'YouTube']);
    l = upsertAppLimits(l, [{ id: 'yt', label: 'YouTube' }], 60);
    expect(l.find((x) => x.id === 'yt')?.minutes).toBe(60);
    expect(l).toHaveLength(2);
    expect(removeAppLimit(l, 'ig').map((x) => x.id)).toEqual(['yt']);
    expect(normalizeParentOptions(null)).toEqual({ rollover: false, appLimits: [] });
  });
});

describe('Eigene App-Zeit verlängern', () => {
  test('gilt nur heute und zählt zusammen', () => {
    const today = new Date(2026, 11, 12, 15);
    const tomorrow = new Date(2026, 11, 13, 9);
    let o = normalizeParentOptions({ appLimits: [{ id: 'yt', label: 'YouTube', minutes: 30 }] });
    o = addAppExtra(o, 'yt', 15, today);
    o = addAppExtra(o, 'yt', 30, today);
    expect(appExtraToday(o, 'yt', today)).toBe(45);
    expect(effectiveAppLimits(o, today)).toEqual([{ id: 'yt', label: 'YouTube', minutes: 30, extraToday: 45 }]);
    expect(appExtraToday(o, 'yt', tomorrow)).toBe(0);
    expect(appExtraToday(addAppExtra(o, 'yt', 15, tomorrow), 'yt', tomorrow)).toBe(15);
    expect(normalizeParentOptions(JSON.parse(JSON.stringify(o))).appExtra).toEqual(o.appExtra);
  });
});
