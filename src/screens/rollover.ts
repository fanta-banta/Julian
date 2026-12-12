import { computeCarry, normalizeTickets, periodKey, previousPeriodKey, setCarry, Settings } from '../logic/rules';
import type { ScreenTimeAdapter } from '../platform/types';
import { storage } from '../storage';
import { makePlan } from './plan';

/**
 * Beim Wechsel auf einen neuen Tag (bzw. eine neue Woche):
 * Haben die Eltern den Übertrag erlaubt, wird die ungenutzte Zeit des letzten Zeitraums
 * dem Zeit-Konto gutgeschrieben. Danach wird festgehalten, wie viel jetzt erlaubt ist.
 * Gibt die übertragenen Minuten zurück (0, wenn nichts übertragen wurde).
 */
export async function updatePeriod(adapter: ScreenTimeAdapter, settings: Settings, now = new Date()): Promise<number> {
  const key = periodKey(settings.mode, now);
  const [log, options, rawTickets] = await Promise.all([
    storage.loadPeriodLog(),
    storage.loadParentOptions(),
    storage.loadTickets(),
  ]);
  const tickets = normalizeTickets(rawTickets, now);
  let credits = await storage.loadCredits();
  let carried = 0;

  if (log && log.key !== key && options.rollover && adapter.supportsAppDetails) {
    // War die App im letzten Zeitraum nie offen, gab es dort auch keine Tickets: dann galt nur das Limit.
    const prevAllowed = log.key === previousPeriodKey(settings.mode, now) ? log.allowed : settings.limitMinutes;
    const plan = makePlan(settings, tickets, credits, now);
    const prevUsed = await adapter.getPreviousPeriodUsedMinutes(plan);
    if (prevUsed != null) {
      carried = computeCarry(prevAllowed, prevUsed, settings.limitMinutes);
      if (carried > 0) {
        credits = setCarry(settings.mode, credits, carried, now);
        await storage.saveCredits(credits);
        await adapter.ensureRunning(makePlan(settings, tickets, credits, now));
      }
    }
  }

  const plan = makePlan(settings, tickets, credits, now);
  const allowed = plan.limitMinutes + plan.bonusMinutes;
  if (!log || log.key !== key || log.allowed !== allowed) await storage.savePeriodLog({ key, allowed });
  return carried;
}
