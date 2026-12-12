import { describe, expect, jest, test } from '@jest/globals';
import { DEFAULT_SCHOOL } from '../../logic/school';
import type { ScreenTimeAdapter } from '../../platform/types';
import { storage } from '../../storage';
import { syncSchool } from '../schoolSync';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}));

function makeAdapter() {
  const setSchoolBlocks = jest.fn(async (_b: { start: number; end: number }[]) => {});
  return { adapter: { setSchoolBlocks } as unknown as ScreenTimeAdapter, setSchoolBlocks };
}

describe('Stundenplan abgleichen', () => {
  test('aus: keine Sperrzeiten', async () => {
    await storage.saveSchool(DEFAULT_SCHOOL);
    const { adapter, setSchoolBlocks } = makeAdapter();
    const r = await syncSchool(adapter, new Date(2026, 11, 14, 7, 0));
    expect(r.blocks).toEqual([]);
    expect(setSchoolBlocks).toHaveBeenCalledWith([]);
  });

  test('WebUntis-Link: lädt, merkt sich den Plan und lädt nicht ständig neu', async () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'DTSTART:20261214T070000Z',
      'DTEND:20261214T120000Z',
      'SUMMARY:Unterricht',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');
    const fetchMock = jest.fn(async (_url: string, _init?: unknown) => ({ ok: true, status: 200, text: async () => ics }));
    (globalThis as any).fetch = fetchMock;
    await storage.saveSchool({ ...DEFAULT_SCHOOL, enabled: true, icalUrl: 'webcal://schule.webuntis.com/ical?k=1' });
    const { adapter, setSchoolBlocks } = makeAdapter();
    const now = new Date(Date.UTC(2026, 11, 14, 6, 0));
    const r = await syncSchool(adapter, now);
    expect(fetchMock).toHaveBeenCalledWith('https://schule.webuntis.com/ical?k=1', expect.anything());
    expect(r.blocks).toEqual([{ start: Date.UTC(2026, 11, 14, 7), end: Date.UTC(2026, 11, 14, 12) }]);
    expect(setSchoolBlocks).toHaveBeenLastCalledWith(r.blocks);
    // 10 Minuten später: aus dem Speicher, kein neuer Abruf
    await syncSchool(adapter, new Date(now.getTime() + 10 * 60_000));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('ohne Internet gelten die zuletzt geladenen Zeiten weiter', async () => {
    const block = { start: Date.UTC(2026, 11, 15, 7), end: Date.UTC(2026, 11, 15, 12) };
    await storage.saveSchoolPlan({ fetchedAt: Date.UTC(2026, 11, 14, 6), lessons: 1, cancelled: 0, blocks: [block] });
    (globalThis as any).fetch = jest.fn(async () => {
      throw new Error('offline');
    });
    const { adapter } = makeAdapter();
    const r = await syncSchool(adapter, new Date(Date.UTC(2026, 11, 15, 5)));
    expect(r.blocks).toEqual([block]);
    expect(r.cache?.error).toContain('offline');
  });

  test('feste Schulzeiten', async () => {
    await storage.saveSchool({ ...DEFAULT_SCHOOL, enabled: true, source: 'fixed' });
    const { adapter } = makeAdapter();
    const r = await syncSchool(adapter, new Date(2026, 11, 12, 9, 0));
    expect(r.blocks.length).toBe(10);
  });

  test('geplante Änderung gilt erst ab Montag', async () => {
    await storage.saveSchool({ ...DEFAULT_SCHOOL, enabled: true, source: 'fixed' });
    const from = new Date(2026, 11, 14).getTime();
    await storage.savePendingSchool({ school: { ...DEFAULT_SCHOOL, enabled: false }, from });
    const { adapter, setSchoolBlocks } = makeAdapter();
    // Samstag: noch der alte Stand
    let r = await syncSchool(adapter, new Date(2026, 11, 12, 9, 0));
    expect(r.school.enabled).toBe(true);
    expect(r.blocks.length).toBeGreaterThan(0);
    // Montag: Änderung gilt
    r = await syncSchool(adapter, new Date(2026, 11, 14, 0, 1));
    expect(r.school.enabled).toBe(false);
    expect(setSchoolBlocks).toHaveBeenLastCalledWith([]);
    expect(await storage.loadPendingSchool()).toBeNull();
  });
});
