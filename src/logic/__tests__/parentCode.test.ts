import { describe, expect, test } from '@jest/globals';
import {
  isAttemptLocked,
  isValidCode,
  MAX_FAILED_ATTEMPTS,
  normalizeCode,
  registerFailedAttempt,
  remainingAttempts,
} from '../parentCode';

describe('Bildschirmcode', () => {
  test('4 bis 8 Ziffern, nicht überall dieselbe', () => {
    expect(isValidCode('482915')).toBe(true);
    expect(isValidCode('4829')).toBe(true);
    expect(isValidCode('48291573')).toBe(true);
    expect(isValidCode('482')).toBe(false);
    expect(isValidCode('482915731')).toBe(false);
    expect(isValidCode('12345', 6)).toBe(false);
    expect(isValidCode('1234567', 6)).toBe(false);
    expect(isValidCode('1111')).toBe(false);
    expect(isValidCode('12a456')).toBe(false);
    expect(isValidCode('777777')).toBe(false);
    expect(normalizeCode(' 48 29-15 ')).toBe('482915');
  });

  test('zählt verbleibende Versuche', () => {
    const t0 = 1_000_000;
    expect(remainingAttempts(null, t0)).toBe(5);
    expect(remainingAttempts(registerFailedAttempt(null, t0), t0)).toBe(4);
  });

  test('nach 5 Fehlversuchen 15 Minuten Pause', () => {
    let s = null as ReturnType<typeof registerFailedAttempt> | null;
    const t0 = 1_000_000;
    for (let i = 0; i < MAX_FAILED_ATTEMPTS - 1; i++) {
      s = registerFailedAttempt(s, t0);
      expect(isAttemptLocked(s, t0)).toBe(false);
    }
    s = registerFailedAttempt(s, t0);
    expect(isAttemptLocked(s, t0)).toBe(true);
    expect(isAttemptLocked(s, t0 + 14 * 60_000)).toBe(true);
    expect(isAttemptLocked(s, t0 + 15 * 60_000)).toBe(false);
    // danach wieder 5 Versuche
    s = registerFailedAttempt(s, t0 + 16 * 60_000);
    expect(s.failed).toBe(1);
  });

});
