import { daysBetween, toLocalDate, type LocalDate } from './dates';

export const BACKUP_REMINDER_DAYS = 7;

/**
 * Il promemoria compare se ci sono dati da proteggere e l'ultimo backup manca
 * o ha più di 7 giorni, a meno che sia stato rimandato.
 */
export function needsBackupReminder(input: {
  hasData: boolean;
  lastBackupAt: string | undefined;
  snoozeUntil: LocalDate | undefined;
  now: Date;
}): boolean {
  if (!input.hasData) return false;
  const today = toLocalDate(input.now);
  if (input.snoozeUntil && today < input.snoozeUntil) return false;
  if (!input.lastBackupAt) return true;
  const last = new Date(input.lastBackupAt);
  if (Number.isNaN(last.getTime())) return true;
  return daysBetween(toLocalDate(last), today) > BACKUP_REMINDER_DAYS;
}

/** "oggi", "ieri", "3 giorni fa". */
export function daysAgoLabel(iso: string, now: Date): string {
  const days = daysBetween(toLocalDate(new Date(iso)), toLocalDate(now));
  if (days <= 0) return 'oggi';
  if (days === 1) return 'ieri';
  return `${days} giorni fa`;
}
