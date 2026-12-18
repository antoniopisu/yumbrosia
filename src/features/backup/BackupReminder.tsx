import { useLiveQuery } from 'dexie-react-hooks';
import { ShieldAlert } from 'lucide-react';
import { Link } from 'wouter';
import { db } from '../../data/db';
import { setMeta } from '../../data/meta';
import type { MetaValues } from '../../data/types';
import { BACKUP_REMINDER_DAYS, daysAgoLabel, needsBackupReminder } from '../../domain/backupReminder';
import { addDays, isLocalDate, todayLocal } from '../../domain/dates';
import { Button } from '../../ui/Button';

/** Promemoria in Home quando l'ultimo backup ha più di 7 giorni (o non c'è). */
export function BackupReminder() {
  const state = useLiveQuery(async () => {
    const [last, snooze, entries, foods] = await Promise.all([
      db.meta.get('lastBackup'),
      db.meta.get('backupSnooze'),
      db.diaryEntries.count(),
      db.customFoods.count(),
    ]);
    return {
      last: last?.value as MetaValues['lastBackup'] | undefined,
      snooze: snooze?.value as MetaValues['backupSnooze'] | undefined,
      hasData: entries + foods > 0,
    };
  }, []);
  if (!state) return null;
  const now = new Date();
  const snoozeUntil = state.snooze && isLocalDate(state.snooze.until) ? state.snooze.until : undefined;
  if (!needsBackupReminder({ hasData: state.hasData, lastBackupAt: state.last?.at, snoozeUntil, now })) return null;

  return (
    <section aria-labelledby="backup-reminder" className="flex gap-3 rounded-2xl bg-accent-soft p-4 text-accent-on-soft">
      <ShieldAlert className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <h2 id="backup-reminder" className="font-semibold">
          {state.last ? `Ultimo backup ${daysAgoLabel(state.last.at, now)}` : 'Non hai ancora un backup'}
        </h2>
        <p className="text-subhead">
          I dati stanno solo su questo iPhone: conviene salvarne una copia almeno ogni {BACKUP_REMINDER_DAYS} giorni.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href="/profilo/backup" className="inline-flex min-h-11 items-center rounded-xl bg-accent px-4 font-semibold text-accent-text">
            Fai il backup
          </Link>
          <Button variant="plain" onClick={() => void setMeta('backupSnooze', { until: addDays(todayLocal(), 1) })}>
            Domani
          </Button>
        </div>
      </div>
    </section>
  );
}
