import { clockWentBack } from '../logic/rules';
import type { ScreenTimeAdapter, TamperWarning } from '../platform/types';
import { storage } from '../storage';

const BACK_TEXT =
  'Die Uhrzeit auf dem Handy wurde zurückgestellt. Tickets und gesparte Zeit gibt es erst wieder, wenn die Uhr stimmt (automatische Uhrzeit einschalten).';

/**
 * Prüft, ob die Uhr verstellt wurde: Android erkennt das selbst (auch vorgestellt),
 * auf allen Geräten merkt sich die App die späteste je gesehene Zeit (zurückgestellt).
 */
export async function clockWarnings(adapter: ScreenTimeAdapter, now: Date): Promise<TamperWarning[]> {
  const out = [...((await adapter.getTamperWarnings?.()) ?? [])];
  const lastSeen = await storage.loadLastSeen();
  if (clockWentBack(lastSeen, now)) {
    if (!out.some((w) => w.kind === 'clock')) out.push({ kind: 'clock', text: BACK_TEXT });
  } else if (lastSeen == null || now.getTime() > lastSeen) {
    // Nur übernehmen, wenn das Handy selbst nichts Verdächtiges meldet
    if (!out.some((w) => w.kind === 'clock')) await storage.saveLastSeen(now.getTime());
  }
  return out;
}

export async function isClockSuspicious(adapter: ScreenTimeAdapter, now: Date): Promise<boolean> {
  return (await clockWarnings(adapter, now)).some((w) => w.kind === 'clock');
}
