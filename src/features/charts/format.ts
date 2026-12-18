import type { LocalDate } from '../../domain/dates';

const shortDate = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekdayFormat = new Intl.DateTimeFormat('it-IT', { weekday: 'short', timeZone: 'UTC' });

export const utc = (d: LocalDate) => new Date(`${d}T00:00:00Z`);
/** "18 dic" */
export const fmtShort = (d: LocalDate) => shortDate.format(utc(d));
/** "ven" */
export const fmtWeekday = (d: LocalDate) => weekdayFormat.format(utc(d));
