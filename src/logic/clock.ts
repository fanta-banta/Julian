/** Spielraum, bevor eine zurückgestellte Uhr als Trick gilt (Uhr-Korrekturen sind meist Sekunden) */
export const CLOCK_TOLERANCE_MS = 5 * 60_000;

/**
 * true, wenn die Uhr hinter die späteste je gesehene Zeit zurückgestellt wurde
 * (z. B. auf „nach der Schule“, damit die Sperre endet).
 */
export function clockWentBack(lastSeenMs: number | null | undefined, now: Date): boolean {
  return lastSeenMs != null && now.getTime() < lastSeenMs - CLOCK_TOLERANCE_MS;
}

const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** z. B. "Samstag, 12. Dezember" */
export function formatTodayDe(d: Date): string {
  return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
}
