import { addCredit, normalizeTickets, Settings } from '../logic/rules';
import type { Runtime } from '../platform/runtime';
import type { RemoteStatus } from '../remote';
import { storage } from '../storage';
import { makePlan } from './plan';

export type SyncResult = {
  pending: RemoteStatus['pending'];
  /** Gerade gutgeschriebene Minuten */
  applied: number;
  /** Eltern haben abgelehnt */
  denied: number;
  /** Geschenkt, wird frei, sobald die Zeit aufgebraucht ist */
  waiting: number;
};

let running: Promise<SyncResult | null> | null = null;

/**
 * Holt die Antworten der Eltern ab und schreibt geschenkte Zeit gut.
 * Zeit wird erst freigeschaltet, wenn die eigene Zeit aufgebraucht ist (wie bei Tickets),
 * vorher wartet sie auf dem Server.
 */
export function syncRemote(runtime: Runtime, settings: Settings): Promise<SyncResult | null> {
  if (!running) {
    running = doSync(runtime, settings).finally(() => {
      running = null;
    });
  }
  return running;
}

async function doSync(runtime: Runtime, settings: Settings): Promise<SyncResult | null> {
  if (!runtime.remote.enabled || !settings.parentEmail) return null;
  const st = await runtime.remote.status(settings.parentEmail, settings.childName ?? '');
  const appliedIds = await storage.loadAppliedIds();
  const fresh = st.answers.filter((a) => !appliedIds.includes(a.id));
  const already = st.answers.filter((a) => appliedIds.includes(a.id)).map((a) => a.id);

  const denied = fresh.filter((a) => !a.approved);
  const approved = fresh.filter((a) => a.approved && a.minutes > 0);
  const total = approved.reduce((sum, a) => sum + a.minutes, 0);
  let applied = 0;
  let waiting = 0;

  if (total > 0) {
    const date = new Date();
    const tickets = normalizeTickets(await storage.loadTickets(), date);
    const credits = await storage.loadCredits();
    if (await runtime.adapter.isLimitReached(makePlan(settings, tickets, credits, date))) {
      const newCredits = addCredit(settings.mode, credits, total, date);
      await runtime.adapter.grantBonus(makePlan(settings, tickets, newCredits, date), total);
      await storage.saveCredits(newCredits);
      await storage.saveAppliedIds([...appliedIds, ...approved.map((a) => a.id)]);
      applied = total;
    } else {
      waiting = total;
    }
  }

  const toAck = [...already, ...denied.map((a) => a.id), ...(applied > 0 ? approved.map((a) => a.id) : [])];
  if (toAck.length > 0) {
    // Fehler beim Bestätigen ist nicht schlimm: die Antworten sind lokal als erledigt gemerkt.
    await runtime.remote.ack(toAck).catch(() => {});
  }
  return { pending: st.pending, applied, denied: denied.length, waiting };
}
