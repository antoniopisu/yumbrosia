import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  formatLongDate,
  isLocalDate,
  parseLocalDate,
  relativeDayLabel,
  startOfWeek,
  toLocalDate,
  weekdayIndex,
  type LocalDate,
} from './dates';

const d = (s: string): LocalDate => parseLocalDate(s);

describe('date locali', () => {
  it('il fuso dei test è Europe/Rome (con ora legale)', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Europe/Rome');
  });

  it('valida solo date di calendario reali', () => {
    expect(isLocalDate('2026-12-18')).toBe(true);
    expect(isLocalDate('2028-02-29')).toBe(true);
    expect(isLocalDate('2026-02-29')).toBe(false);
    expect(isLocalDate('2026-13-01')).toBe(false);
    expect(isLocalDate('2026-1-01')).toBe(false);
    expect(isLocalDate('2026-12-18T00:00:00Z')).toBe(false);
    expect(isLocalDate(20261218)).toBe(false);
  });

  it('usa il giorno locale, non quello UTC', () => {
    // 23:30 UTC del 18 dicembre = 00:30 del 19 dicembre a Roma
    expect(toLocalDate(new Date('2026-12-18T23:30:00Z'))).toBe('2026-12-19');
    // 22:30 UTC del 30 giugno = 00:30 del 1 luglio a Roma (ora legale, UTC+2)
    expect(toLocalDate(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01');
  });

  it('somma giorni attraverso il cambio dell’ora', () => {
    // Ora legale: 29 marzo 2026 (giorno di 23 ore)
    expect(addDays(d('2026-03-28'), 1)).toBe('2026-03-29');
    expect(addDays(d('2026-03-29'), 1)).toBe('2026-03-30');
    // Ora solare: 25 ottobre 2026 (giorno di 25 ore)
    expect(addDays(d('2026-10-25'), 1)).toBe('2026-10-26');
    expect(addDays(d('2026-10-26'), -1)).toBe('2026-10-25');
    expect(daysBetween(d('2026-03-28'), d('2026-03-30'))).toBe(2);
    expect(daysBetween(d('2026-10-24'), d('2026-10-26'))).toBe(2);
  });

  it('il giorno locale è corretto subito dopo il cambio dell’ora', () => {
    // 29 marzo 2026, 03:30 ora legale = 01:30 UTC
    expect(toLocalDate(new Date('2026-03-29T01:30:00Z'))).toBe('2026-03-29');
    // 25 ottobre 2026, 02:30 ora solare (seconda volta) = 01:30 UTC
    expect(toLocalDate(new Date('2026-10-25T01:30:00Z'))).toBe('2026-10-25');
  });

  it('gestisce fine mese, fine anno e anni bisestili', () => {
    expect(addDays(d('2026-12-31'), 1)).toBe('2027-01-01');
    expect(addDays(d('2028-02-28'), 1)).toBe('2028-02-29');
    expect(addDays(d('2026-03-01'), -1)).toBe('2026-02-28');
    expect(daysBetween(d('2026-01-01'), d('2027-01-01'))).toBe(365);
  });

  it('la settimana inizia di lunedì', () => {
    expect(weekdayIndex(d('2026-12-14'))).toBe(0); // lunedì
    expect(weekdayIndex(d('2026-12-20'))).toBe(6); // domenica
    expect(startOfWeek(d('2026-12-20'))).toBe('2026-12-14');
    expect(startOfWeek(d('2026-12-14'))).toBe('2026-12-14');
    expect(startOfWeek(d('2027-01-01'))).toBe('2026-12-28');
  });

  it('formatta in italiano', () => {
    expect(formatLongDate(d('2026-12-18'), d('2026-12-18'))).toBe('venerdì 18 dicembre');
    expect(formatLongDate(d('2025-12-18'), d('2026-12-18'))).toBe('giovedì 18 dicembre 2025');
    expect(relativeDayLabel(d('2026-12-18'), d('2026-12-18'))).toBe('Oggi');
    expect(relativeDayLabel(d('2026-12-17'), d('2026-12-18'))).toBe('Ieri');
    expect(relativeDayLabel(d('2026-12-19'), d('2026-12-18'))).toBe('Domani');
    expect(relativeDayLabel(d('2026-12-14'), d('2026-12-18'))).toBe('Lunedì 14 dicembre');
  });
});
