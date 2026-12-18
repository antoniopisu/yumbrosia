/**
 * Date "di calendario" locali nel formato YYYY-MM-DD.
 *
 * Il giorno del diario è quello che vede l'utente sul suo orologio, non un istante UTC.
 * Per questo l'aritmetica sui giorni lavora su anno/mese/giorno con Date.UTC
 * (dove non esiste l'ora legale) e non sommando 24 ore a un timestamp.
 */

declare const localDateBrand: unique symbol;
export type LocalDate = string & { readonly [localDateBrand]: true };

const PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

interface Parts {
  y: number;
  m: number;
  d: number;
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

function fromParts({ y, m, d }: Parts): LocalDate {
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}` as LocalDate;
}

function toParts(date: LocalDate): Parts {
  const match = PATTERN.exec(date);
  if (!match) throw new Error(`Data non valida: ${date}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

/** Mezzanotte UTC del giorno: usata solo per l'aritmetica e la formattazione con timeZone UTC. */
function utcMidnight(date: LocalDate): Date {
  const { y, m, d } = toParts(date);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtcMidnight(utc: Date): LocalDate {
  return fromParts({ y: utc.getUTCFullYear(), m: utc.getUTCMonth() + 1, d: utc.getUTCDate() });
}

export function isLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== 'string') return false;
  const match = PATTERN.exec(value);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
}

export function parseLocalDate(value: string): LocalDate {
  if (!isLocalDate(value)) throw new Error(`Data non valida: ${value}`);
  return value;
}

/** Il giorno di calendario locale in cui cade un istante (di default: adesso). */
export function toLocalDate(instant: Date = new Date()): LocalDate {
  return fromParts({ y: instant.getFullYear(), m: instant.getMonth() + 1, d: instant.getDate() });
}

export function todayLocal(): LocalDate {
  return toLocalDate(new Date());
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const utc = utcMidnight(date);
  utc.setUTCDate(utc.getUTCDate() + days);
  return fromUtcMidnight(utc);
}

/** Differenza in giorni di calendario: b - a. */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((utcMidnight(b).getTime() - utcMidnight(a).getTime()) / 86_400_000);
}

/** 0 = lunedì … 6 = domenica (settimana italiana). */
export function weekdayIndex(date: LocalDate): number {
  return (utcMidnight(date).getUTCDay() + 6) % 7;
}

/** Il lunedì della settimana che contiene la data. */
export function startOfWeek(date: LocalDate): LocalDate {
  return addDays(date, -weekdayIndex(date));
}

export function compareLocalDates(a: LocalDate, b: LocalDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const longFormatter = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

const longWithYearFormatter = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "giovedì 18 dicembre" (con l'anno se diverso da quello di riferimento). */
export function formatLongDate(date: LocalDate, reference: LocalDate = todayLocal()): string {
  const sameYear = date.slice(0, 4) === reference.slice(0, 4);
  return (sameYear ? longFormatter : longWithYearFormatter).format(utcMidnight(date));
}

/** "Oggi", "Ieri", "Domani" oppure la data estesa. */
export function relativeDayLabel(date: LocalDate, today: LocalDate = todayLocal()): string {
  const diff = daysBetween(today, date);
  if (diff === 0) return 'Oggi';
  if (diff === -1) return 'Ieri';
  if (diff === 1) return 'Domani';
  const label = formatLongDate(date, today);
  return label.charAt(0).toUpperCase() + label.slice(1);
}
