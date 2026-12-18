import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useParams } from 'wouter';
import { db } from '../../data/db';
import { addDays, isLocalDate, relativeDayLabel, todayLocal, type LocalDate } from '../../domain/dates';
import { Screen } from '../../ui/Screen';

function diaryHref(date: LocalDate, today: LocalDate): string {
  return date === today ? '/diario' : `/diario/${date}`;
}

const navButton =
  'flex size-11 items-center justify-center rounded-full bg-surface text-accent active:bg-surface-2';

export function DiaryScreen() {
  const params = useParams<{ date?: string }>();
  const today = todayLocal();
  const date: LocalDate = params.date && isLocalDate(params.date) ? params.date : today;
  const slots = useLiveQuery(() => db.mealSlots.orderBy('order').filter((s) => !s.archived).toArray(), []);

  const prev = addDays(date, -1);
  const next = addDays(date, 1);

  return (
    <Screen
      title="Diario"
      subtitle={relativeDayLabel(date, today)}
      actions={
        <>
          <Link href={diaryHref(prev, today)} className={navButton} aria-label={`Giorno precedente: ${relativeDayLabel(prev, today)}`}>
            <ChevronLeft className="size-6" aria-hidden="true" />
          </Link>
          <Link href={diaryHref(next, today)} className={navButton} aria-label={`Giorno successivo: ${relativeDayLabel(next, today)}`}>
            <ChevronRight className="size-6" aria-hidden="true" />
          </Link>
        </>
      }
    >
      {date !== today ? (
        <Link href="/diario" className="-mt-3 self-start rounded-full bg-accent-soft px-4 py-2.5 text-subhead font-semibold text-accent-on-soft">
          Torna a oggi
        </Link>
      ) : null}

      {slots === undefined ? (
        <p className="text-text-2" role="status">
          Caricamento…
        </p>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Pasti">
          {slots.map((slot) => (
            <li key={slot.id} className="rounded-2xl bg-surface p-4">
              <h2 className="font-semibold">{slot.name}</h2>
              <p className="text-subhead text-text-2">Ancora niente.</p>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
