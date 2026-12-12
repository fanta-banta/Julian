import { describe, expect, test } from '@jest/globals';
import { removeAppLimit, upsertAppLimits, normalizeParentOptions } from '../logic/parentOptions';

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
