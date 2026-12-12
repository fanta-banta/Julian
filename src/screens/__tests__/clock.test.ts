import { describe, expect, jest, test } from '@jest/globals';
import { clockWentBack } from '../../logic/clock';
import type { ScreenTimeAdapter } from '../../platform/types';
import { storage } from '../../storage';
import { clockWarnings, isClockSuspicious } from '../clock';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}));

const adapter = {} as ScreenTimeAdapter;
const at = (iso: string) => new Date(iso);

describe('Uhrzeit-Schutz', () => {
  test('clockWentBack: kleine Korrekturen sind erlaubt', () => {
    const seen = at('2026-12-12T12:00:00').getTime();
    expect(clockWentBack(null, at('2026-12-12T12:00:00'))).toBe(false);
    expect(clockWentBack(seen, at('2026-12-12T11:57:00'))).toBe(false);
    expect(clockWentBack(seen, at('2026-12-12T11:50:00'))).toBe(true);
  });

  test('Uhr vorstellen und zurückstellen bringt keine neuen Tickets', async () => {
    await storage.saveLastSeen(0);
    expect(await isClockSuspicious(adapter, at('2026-12-12T12:00:00'))).toBe(false);
    // Trick: eine Woche vor ...
    expect(await isClockSuspicious(adapter, at('2026-12-19T12:00:00'))).toBe(false);
    // ... und wieder zurück: wird erkannt, bis die echte Zeit aufgeholt hat
    expect(await isClockSuspicious(adapter, at('2026-12-12T12:05:00'))).toBe(true);
    expect(await isClockSuspicious(adapter, at('2026-12-19T12:01:00'))).toBe(false);
  });

  test('Meldung vom Handy wird übernommen und die Zeit nicht gemerkt', async () => {
    await storage.saveLastSeen(0);
    const android = {
      getTamperWarnings: async () => [{ kind: 'clock' as const, text: 'verstellt' }],
    } as unknown as ScreenTimeAdapter;
    const w = await clockWarnings(android, at('2027-01-01T00:00:00'));
    expect(w.map((x) => x.kind)).toEqual(['clock']);
    expect(await storage.loadLastSeen()).toBe(0);
  });
});
