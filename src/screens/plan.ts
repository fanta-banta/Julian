import { bonusMinutesForPeriod, CreditState, Settings, TicketState } from '../logic/rules';
import type { EnforcementPlan } from '../platform/types';

export function makePlan(
  settings: Settings,
  tickets: TicketState | null,
  credits: CreditState | null,
  now: Date = new Date(),
): EnforcementPlan {
  return {
    mode: settings.mode,
    limitMinutes: settings.limitMinutes,
    selection: settings.selection,
    exceptions: settings.exceptions,
    bonusMinutes: bonusMinutesForPeriod(settings.mode, tickets, credits, now),
  };
}
