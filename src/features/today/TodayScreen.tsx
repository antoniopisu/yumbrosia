import { Droplet } from 'lucide-react';
import { formatLongDate, todayLocal } from '../../domain/dates';
import { Ring } from '../../ui/Ring';
import { Screen } from '../../ui/Screen';

const MACROS = [
  { key: 'protein', label: 'Proteine' },
  { key: 'carbs', label: 'Carboidrati' },
  { key: 'fat', label: 'Grassi' },
] as const;

export function TodayScreen() {
  const today = todayLocal();
  const dateLabel = formatLongDate(today);
  return (
    <Screen title="Oggi" subtitle={dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}>
      <section aria-labelledby="budget-title" className="flex flex-col items-center rounded-2xl bg-surface px-4 pt-6 pb-5">
        <h2 id="budget-title" className="sr-only">
          Calorie
        </h2>
        <Ring progress={null} label="Calorie rimanenti non ancora disponibili: manca il profilo">
          <span className="font-rounded text-[2.5rem] leading-none font-bold tabular">—</span>
          <span className="mt-1 text-footnote text-text-2">kcal rimanenti</span>
        </Ring>
        <p className="mt-4 max-w-xs text-center text-subhead text-text-2">
          Con il profilo e gli obiettivi (prossimo aggiornamento) qui vedrai quanto ti resta per oggi.
        </p>
        <dl className="mt-5 grid w-full grid-cols-3 gap-2">
          {MACROS.map((m) => (
            <div key={m.key} className="rounded-xl bg-surface-2 px-2 py-2.5 text-center">
              <dt className="text-footnote text-text-2">{m.label}</dt>
              <dd className="font-semibold tabular">— g</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="water-title" className="flex items-center gap-3 rounded-2xl bg-surface p-4">
        <span className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-accent-on-soft" aria-hidden="true">
          <Droplet className="size-5" />
        </span>
        <div>
          <h2 id="water-title" className="font-semibold">
            Acqua
          </h2>
          <p className="text-subhead text-text-2">In arrivo con il diario.</p>
        </div>
      </section>
    </Screen>
  );
}
