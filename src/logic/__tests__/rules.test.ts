import { describe, expect, test } from '@jest/globals';
import {
  ticketConfig,
  isValidEmail,
  allowedMinutesToday,
  bonusMinutesToday,
  clampLimit,
  computeLockedUntil,
  createSettings,
  dateKey,
  formatLastLockedDayDe,
  formatMinutesDe,
  isLocked,
  isValidLimit,
  normalizeTickets,
  redeemTicket,
  startOfWeek,
  ticketsLeft,
  ticketsUsedToday,
  TicketState,
  SettingsInput,
  addCredit,
  bonusMinutesForPeriod,
  creditMinutes,
  limitedPackages,
  periodEnd,
  periodKey,
} from '../rules';

// Monat ist 0-basiert: new Date(2026, 11, 9) = Mittwoch, 9.12.2026
const wed = new Date(2026, 11, 9, 15, 30);
const sel = { count: 2, summary: 'A, B', packages: ['a', 'b'] };
const input = (over: Partial<SettingsInput> = {}): SettingsInput => ({
  mode: 'daily',
  limitMinutes: 30,
  selection: sel,
  exceptions: null,
  parentEmail: 'mama@example.de',
  childName: 'Lena',
  ...over,
});

describe('Wochen', () => {
  test('Woche beginnt am Montag', () => {
    expect(dateKey(startOfWeek(wed))).toBe('2026-12-07');
    expect(dateKey(startOfWeek(new Date(2026, 11, 7, 0, 0)))).toBe('2026-12-07'); // Montag selbst
    expect(dateKey(startOfWeek(new Date(2026, 11, 13, 23, 59)))).toBe('2026-12-07'); // Sonntag
    expect(dateKey(startOfWeek(new Date(2026, 11, 14, 0, 0)))).toBe('2026-12-14'); // nächster Montag
  });

  test('Jahreswechsel', () => {
    expect(dateKey(startOfWeek(new Date(2027, 0, 1)))).toBe('2026-12-28');
  });
});

describe('Sperrfrist', () => {
  test('endet nach dem Sonntag der folgenden Woche', () => {
    const until = computeLockedUntil(wed);
    expect(until.getFullYear()).toBe(2026);
    expect(until.getMonth()).toBe(11);
    expect(until.getDate()).toBe(21); // Montag 21.12.
    expect(until.getHours()).toBe(0);
    expect(formatLastLockedDayDe(until)).toBe('Sonntag, 20.12.2026');
  });

  test('Bestätigung am Sonntag spät abends', () => {
    const until = computeLockedUntil(new Date(2026, 11, 13, 23, 59));
    expect(dateKey(until)).toBe('2026-12-21');
  });

  test('Bestätigung am Montag früh', () => {
    const until = computeLockedUntil(new Date(2026, 11, 14, 0, 1));
    expect(dateKey(until)).toBe('2026-12-28');
  });

  test('über Zeitumstellung bleibt es 00:00 Uhr', () => {
    const until = computeLockedUntil(new Date(2026, 2, 25, 12)); // Ende März, Sommerzeit
    expect(until.getHours()).toBe(0);
    expect(until.getDay()).toBe(1);
  });

  test('isLocked', () => {
    const s = createSettings(input(), wed);
    expect(isLocked(s, wed)).toBe(true);
    expect(isLocked(s, new Date(2026, 11, 20, 23, 59, 59))).toBe(true);
    expect(isLocked(s, new Date(2026, 11, 21, 0, 0, 0))).toBe(false);
  });
});

describe('Einstellungen', () => {
  test('Limit-Validierung', () => {
    expect(isValidLimit(30)).toBe(true);
    expect(isValidLimit(4)).toBe(false);
    expect(isValidLimit(721)).toBe(false);
    expect(isValidLimit(12.5)).toBe(false);
    expect(clampLimit(0)).toBe(5);
    expect(clampLimit(10000)).toBe(720);
  });

  test('ohne Apps nicht bestätigbar', () => {
    expect(() => createSettings(input({ selection: { count: 0, summary: '' } }), wed)).toThrow();
    expect(() => createSettings(input({ limitMinutes: 2 }), wed)).toThrow();
  });

  test('Eltern-E-Mail ist Pflicht und wird vereinheitlicht', () => {
    expect(() => createSettings(input({ parentEmail: '' }), wed)).toThrow();
    expect(() => createSettings(input({ parentEmail: 'mama@' }), wed)).toThrow();
    expect(isValidEmail(' papa@gmx.de ')).toBe(true);
    const s = createSettings(input({ parentEmail: ' Papa@GMX.de ', childName: '  Tom   Lukas ' }), wed);
    expect(s.parentEmail).toBe('papa@gmx.de');
    expect(s.childName).toBe('Tom Lukas');
  });

  test('Wochenguthaben hat eigene Grenzen', () => {
    expect(isValidLimit(600, 'weekly')).toBe(true);
    expect(isValidLimit(600, 'daily')).toBe(true);
    expect(isValidLimit(1000, 'daily')).toBe(false);
    expect(isValidLimit(1000, 'weekly')).toBe(true);
    expect(isValidLimit(10, 'weekly')).toBe(false);
  });

  test('Ausnahme-Apps werden nicht begrenzt', () => {
    const all = { count: 3, summary: '', packages: ['a', 'b', 'c'] };
    expect(limitedPackages(all, { count: 1, summary: 'b', packages: ['b'] })).toEqual(['a', 'c']);
    expect(limitedPackages(all, null)).toEqual(['a', 'b', 'c']);
    const s = createSettings(input({ exceptions: { count: 0, summary: '' } }), wed);
    expect(s.exceptions).toBeNull();
  });
});

describe('Tickets', () => {
  test('3 Tickets pro Woche, je +10 Minuten', () => {
    let state: TicketState | null = null;
    expect(ticketsLeft(state, wed)).toBe(3);

    for (let i = 0; i < 3; i++) {
      const r = redeemTicket(state, wed, true);
      expect(r.ok).toBe(true);
      if (r.ok) state = r.state;
    }
    expect(ticketsLeft(state, wed)).toBe(0);
    expect(ticketsUsedToday(state, wed)).toBe(3);
    expect(bonusMinutesToday(state, wed)).toBe(30);
    expect(allowedMinutesToday(60, state, wed)).toBe(90);

    const fourth = redeemTicket(state, wed, true);
    expect(fourth).toEqual({ ok: false, reason: 'none-left' });
  });

  test('nur einlösbar, wenn das Limit erreicht ist', () => {
    expect(redeemTicket(null, wed, false)).toEqual({ ok: false, reason: 'limit-not-reached' });
  });

  test('Bonus gilt nur für den Tag der Einlösung', () => {
    const r = redeemTicket(null, wed, true);
    if (!r.ok) throw new Error('erwartet ok');
    const thu = new Date(2026, 11, 10, 9);
    expect(bonusMinutesToday(r.state, thu)).toBe(0);
    expect(allowedMinutesToday(60, r.state, thu)).toBe(60);
    expect(ticketsLeft(r.state, thu)).toBe(2);
  });

  test('neue Woche = wieder 3 Tickets', () => {
    const state: TicketState = { weekKey: '2026-12-07', usedOn: ['2026-12-08', '2026-12-09', '2026-12-13'] };
    expect(ticketsLeft(state, new Date(2026, 11, 13, 23, 59))).toBe(0);
    const mon = new Date(2026, 11, 14, 0, 0);
    expect(ticketsLeft(state, mon)).toBe(3);
    expect(normalizeTickets(state, mon)).toEqual({ weekKey: '2026-12-14', usedOn: [], minutes: [] });
  });
});

describe('Eigene Ticket-Einstellung', () => {
  const cfg = { perWeek: 5, minutes: 15 };

  test('Anzahl und Minuten werden gespeichert und geprüft', () => {
    const s = createSettings(input({ ticketsPerWeek: 5, ticketMinutes: 15 }), wed);
    expect(ticketConfig(s)).toEqual(cfg);
    expect(() => createSettings(input({ ticketsPerWeek: 0 }), wed)).toThrow();
    expect(() => createSettings(input({ ticketMinutes: 7 }), wed)).toThrow();
    // Alte Einstellungen ohne Angabe: 3 × 10 Min.
    expect(ticketConfig({})).toEqual({ perWeek: 3, minutes: 10 });
  });

  test('5 Tickets à 15 Minuten', () => {
    let state: TicketState | null = null;
    for (let i = 0; i < 5; i++) {
      const r = redeemTicket(state, wed, true, cfg);
      expect(r.ok).toBe(true);
      if (r.ok) state = r.state;
    }
    expect(ticketsLeft(state, wed, 5)).toBe(0);
    expect(redeemTicket(state, wed, true, cfg)).toEqual({ ok: false, reason: 'none-left' });
    expect(bonusMinutesForPeriod('daily', state, null, wed)).toBe(75);
    expect(bonusMinutesForPeriod('weekly', state, null, wed)).toBe(75);
  });

  test('ältere Ticket-Daten ohne Minuten zählen 10 Minuten', () => {
    const old: TicketState = { weekKey: '2026-12-07', usedOn: ['2026-12-09'] };
    expect(bonusMinutesForPeriod('daily', old, null, wed)).toBe(10);
    const r = redeemTicket(old, wed, true, cfg);
    expect(r.ok && r.state.minutes).toEqual([10, 15]);
    expect(r.ok && bonusMinutesForPeriod('daily', r.state, null, wed)).toBe(25);
  });
});

describe('Formatierung', () => {
  test('Minuten', () => {
    expect(formatMinutesDe(45)).toBe('45 Min.');
    expect(formatMinutesDe(60)).toBe('1 Std.');
    expect(formatMinutesDe(95)).toBe('1 Std. 35 Min.');
  });
});

describe('Zeiträume und Eltern-Guthaben', () => {
  test('Zeitraum-Schlüssel und Ende', () => {
    expect(periodKey('daily', wed)).toBe('2026-12-09');
    expect(periodKey('weekly', wed)).toBe('2026-12-07');
    expect(dateKey(periodEnd('daily', wed))).toBe('2026-12-10');
    expect(dateKey(periodEnd('weekly', wed))).toBe('2026-12-14');
  });

  test('Guthaben gilt bis Tagesende (Tagesmodus)', () => {
    let c = addCredit('daily', null, 30, wed);
    c = addCredit('daily', c, 15, wed);
    expect(creditMinutes('daily', c, wed)).toBe(45);
    expect(creditMinutes('daily', c, new Date(2026, 11, 10, 8))).toBe(0);
  });

  test('Guthaben gilt bis Wochenende (Wochenmodus)', () => {
    const c = addCredit('weekly', null, 60, wed);
    expect(creditMinutes('weekly', c, new Date(2026, 11, 13, 22))).toBe(60);
    expect(creditMinutes('weekly', c, new Date(2026, 11, 14, 0))).toBe(0);
  });

  test('Bonus = Tickets + Eltern-Zeit', () => {
    const tickets: TicketState = { weekKey: '2026-12-07', usedOn: ['2026-12-08', '2026-12-09'] };
    const credits = addCredit('daily', null, 30, wed);
    expect(bonusMinutesForPeriod('daily', tickets, credits, wed)).toBe(10 + 30);
    const weeklyCredits = addCredit('weekly', null, 30, wed);
    expect(bonusMinutesForPeriod('weekly', tickets, weeklyCredits, wed)).toBe(20 + 30);
  });
});

describe('Zeit sparen (Übertrag)', () => {
  const { computeCarry, previousPeriodKey, setCarry, addCredit, bonusMinutesForPeriod, periodKey } =
    require('../rules') as typeof import('../rules');
  test('Rest von gestern, höchstens ein ganzes Limit', () => {
    expect(computeCarry(60, 45, 60)).toBe(15);
    expect(computeCarry(60, 70, 60)).toBe(0);
    expect(computeCarry(150, 0, 60)).toBe(60);
  });
  test('vorheriger Zeitraum', () => {
    const mon = new Date(2026, 11, 14, 9);
    expect(previousPeriodKey('daily', mon)).toBe(periodKey('daily', new Date(2026, 11, 13, 9)));
    expect(previousPeriodKey('weekly', mon)).toBe(periodKey('weekly', new Date(2026, 11, 7, 9)));
  });
  test('Übertrag und Eltern-Zeit zählen zusammen', () => {
    const now = new Date(2026, 11, 14, 9);
    let c = setCarry('daily', null, 12, now);
    c = addCredit('daily', c, 30, now);
    expect(c).toEqual({ periodKey: periodKey('daily', now), minutes: 30, carry: 12 });
    expect(bonusMinutesForPeriod('daily', null, c, now)).toBe(42);
    expect(bonusMinutesForPeriod('daily', null, c, new Date(2026, 11, 15, 9))).toBe(0);
  });
});
