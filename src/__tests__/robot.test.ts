import { describe, expect, test } from '@jest/globals';
import { removeAppLimit, upsertAppLimits, normalizeParentOptions } from '../logic/parentOptions';
import { robotMessage } from '../robot';

const base = { name: 'Lena', weekly: false, limitReached: false, remaining: 25, konto: 0, ticketsLeft: 3, carry: 0, allowed: 60 };

describe('Roboter', () => {
  test('Restzeit, Zeit-Konto und Gespartes', () => {
    expect(robotMessage(base)).toBe('Hi Lena! Du hast heute noch 25 Min.');
    expect(robotMessage({ ...base, konto: 10, carry: 5, weekly: true })).toBe(
      'Hi Lena! Du hast diese Woche noch 25 Min. Davon 10 Min. auf deinem Zeit-Konto. Gespart vom letzten Mal: 5 Min.',
    );
  });
  test('nur noch Zeit-Konto übrig', () => {
    expect(robotMessage({ ...base, remaining: 10, konto: 10 })).toBe(
      'Hi Lena! Auf deinem Zeit-Konto sind noch 10 Min. Sie laufen nur, solange eine begrenzte App offen ist.',
    );
  });
  test('Zeit aufgebraucht', () => {
    expect(robotMessage({ ...base, limitReached: true, ticketsLeft: 1 })).toBe(
      'Hi Lena! Deine Zeit für heute ist aufgebraucht. Du hast noch 1 Ticket.',
    );
    expect(robotMessage({ ...base, limitReached: true, ticketsLeft: 0, weekly: true })).toBe(
      'Hi Lena! Deine Zeit für diese Woche ist aufgebraucht. Am Montag geht es weiter.',
    );
  });
  test('iPhone ohne Minuten und ohne Namen', () => {
    expect(robotMessage({ ...base, name: ' ', remaining: null })).toBe('Hi! Deine Zeit läuft noch. Du hast heute 1 Std. insgesamt.');
  });
});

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
