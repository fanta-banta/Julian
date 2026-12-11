/**
 * Bildschirmcode der Eltern: 6 Ziffern, die ein Elternteil bei der Einrichtung festlegt.
 * Ohne diesen Code kann auf dem Handy keine Zeit hinzugefügt und nichts verstellt werden.
 * Schutz gegen Durchprobieren: nach 5 Fehlversuchen 15 Minuten Pause.
 */

export const PARENT_MINUTE_OPTIONS = [10, 15, 30, 45, 60, 90, 120];
export const CODE_LENGTH = 6;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;

export function normalizeCode(code: string): string {
  return code.replace(/\D/g, '');
}

/** Genau 6 Ziffern, aber nicht sechsmal dieselbe Ziffer (zu leicht zu erraten) */
export function isValidCode(code: string): boolean {
  return /^\d{6}$/.test(code) && !/^(\d)\1{5}$/.test(code);
}

/** Schutz gegen Durchprobieren */
export type AttemptState = { failed: number; lockedUntil: number | null };

export function isAttemptLocked(state: AttemptState | null | undefined, now: number): boolean {
  return !!state?.lockedUntil && now < state.lockedUntil;
}

export function registerFailedAttempt(state: AttemptState | null | undefined, now: number): AttemptState {
  const failed = (state && !isAttemptExpired(state, now) ? state.failed : 0) + 1;
  if (failed >= MAX_FAILED_ATTEMPTS) {
    return { failed: 0, lockedUntil: now + LOCKOUT_MINUTES * 60_000 };
  }
  return { failed, lockedUntil: null };
}

export function remainingAttempts(state: AttemptState | null | undefined, now: number): number {
  if (!state || isAttemptExpired(state, now)) return MAX_FAILED_ATTEMPTS;
  return MAX_FAILED_ATTEMPTS - state.failed;
}

function isAttemptExpired(state: AttemptState, now: number): boolean {
  return !!state.lockedUntil && now >= state.lockedUntil;
}
