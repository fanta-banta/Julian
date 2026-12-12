import { describe, expect, test } from '@jest/globals';
import {
  activeBlock,
  DEFAULT_SCHOOL,
  fixedBlocks,
  isValidIcalUrl,
  lessonsToBlocks,
  nextBlock,
  nextMonday,
  changeStart,
  normalizeIcalUrl,
  parseIcs,
  sampleIcs,
  upcomingBlocks,
} from '../school';

const local = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi).getTime();

const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Berlin:20261214T075500',
  'DTEND;TZID=Europe/Berlin:20261214T084000',
  'SUMMARY:Mathe',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Berlin:20261214T084500',
  'DTEND;TZID=Europe/Berlin:20261214T093000',
  'SUMMARY:Deutsch mit einem sehr langen Titel, der in der Datei',
  '  umgebrochen ist',
  'END:VEVENT',
  // Freistunde, dann 11:40
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Berlin:20261214T114000',
  'DTEND;TZID=Europe/Berlin:20261214T122500',
  'SUMMARY:Bio',
  'END:VEVENT',
  // Dienstag: 1. Stunde fällt aus
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Berlin:20261215T075500',
  'DTEND;TZID=Europe/Berlin:20261215T084000',
  'SUMMARY:Englisch',
  'STATUS:CANCELLED',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Berlin:20261215T084500',
  'DTEND;TZID=Europe/Berlin:20261215T093000',
  'SUMMARY:Sport',
  'END:VEVENT',
  // Ganztags-Termin (Ferien) wird ignoriert
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261221',
  'DTEND;VALUE=DATE:20261222',
  'SUMMARY:Ferien',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('Schul-Modus', () => {
  test('liest Stunden aus dem WebUntis-Kalender', () => {
    const lessons = parseIcs(ICS);
    expect(lessons).toHaveLength(5);
    expect(lessons[0]).toEqual({ start: local(2026, 12, 14, 7, 55), end: local(2026, 12, 14, 8, 40), title: 'Mathe', cancelled: false });
    expect(lessons[1].title).toBe('Deutsch mit einem sehr langen Titel, der in der Datei umgebrochen ist');
    expect(lessons[3].cancelled).toBe(true);
  });

  test('UTC-Zeiten und Ausfall im Text', () => {
    const l = parseIcs(
      'BEGIN:VEVENT\nDTSTART:20261214T070000Z\nDTEND:20261214T074500Z\nSUMMARY:Physik (entfällt)\nEND:VEVENT',
    );
    expect(l[0].start).toBe(Date.UTC(2026, 11, 14, 7, 0));
    expect(l[0].cancelled).toBe(true);
  });

  test('Pausen bleiben gesperrt, Freistunden und Ausfälle sind frei', () => {
    const blocks = lessonsToBlocks(parseIcs(ICS));
    expect(blocks).toEqual([
      { start: local(2026, 12, 14, 7, 55), end: local(2026, 12, 14, 9, 30) },
      { start: local(2026, 12, 14, 11, 40), end: local(2026, 12, 14, 12, 25) },
      // Dienstag beginnt erst zur 2. Stunde
      { start: local(2026, 12, 15, 8, 45), end: local(2026, 12, 15, 9, 30) },
    ]);
  });

  test('gerade Unterricht / nächster Unterricht', () => {
    const blocks = lessonsToBlocks(parseIcs(ICS));
    expect(activeBlock(blocks, new Date(local(2026, 12, 14, 8, 42)))?.end).toBe(local(2026, 12, 14, 9, 30));
    expect(activeBlock(blocks, new Date(local(2026, 12, 14, 10, 0)))).toBeNull();
    expect(nextBlock(blocks, new Date(local(2026, 12, 14, 10, 0)))?.start).toBe(local(2026, 12, 14, 11, 40));
    expect(upcomingBlocks(blocks, new Date(local(2026, 12, 14, 10, 0)))).toHaveLength(2);
  });

  test('feste Schulzeiten nur an Schultagen', () => {
    // Samstag, 12.12.2026
    const blocks = fixedBlocks(DEFAULT_SCHOOL, new Date(2026, 11, 12, 9, 0), 7);
    expect(blocks).toHaveLength(5);
    expect(blocks[0]).toEqual({ start: local(2026, 12, 14, 8, 0), end: local(2026, 12, 14, 13, 15) });
  });

  test('Kalender-Link', () => {
    expect(normalizeIcalUrl(' webcal://schule.webuntis.com/ical?x=1 ')).toBe('https://schule.webuntis.com/ical?x=1');
    expect(isValidIcalUrl('webcal://schule.webuntis.com/ical?x=1')).toBe(true);
    expect(isValidIcalUrl('http://schule.de/ical')).toBe(false);
    expect(isValidIcalUrl('hallo')).toBe(false);
  });

  test('Beispielplan ergibt jeden Schultag einen Vormittag', () => {
    const now = new Date(2026, 11, 14, 6, 0);
    const blocks = lessonsToBlocks(parseIcs(sampleIcs(now)));
    // Mo + Mi haben Nachmittagsunterricht nach langer Mittagspause -> 2 Blöcke
    expect(blocks.filter((b) => new Date(b.start).getDate() === 14)).toHaveLength(2);
    expect(blocks.filter((b) => new Date(b.start).getDate() === 15)).toHaveLength(1);
  });

  test('nächster Montag', () => {
    expect(nextMonday(new Date(2026, 11, 12, 15, 0))).toBe(local(2026, 12, 14, 0, 0)); // Samstag
    expect(nextMonday(new Date(2026, 11, 14, 8, 0))).toBe(local(2026, 12, 21, 0, 0)); // Montag -> eine Woche
    expect(nextMonday(new Date(2026, 11, 13, 23, 0))).toBe(local(2026, 12, 14, 0, 0)); // Sonntag
  });

  test('Änderungen erst nach Ablauf der folgenden Woche', () => {
    expect(changeStart(new Date(2026, 11, 12, 15, 0))).toBe(local(2026, 12, 21, 0, 0)); // Samstag
    expect(changeStart(new Date(2026, 11, 13, 23, 0))).toBe(local(2026, 12, 21, 0, 0)); // Sonntagabend
    expect(changeStart(new Date(2026, 11, 14, 8, 0))).toBe(local(2026, 12, 28, 0, 0)); // Montag
  });
});
