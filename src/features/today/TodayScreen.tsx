import { Droplet, Plus } from 'lucide-react';
import { Link } from 'wouter';
import { useEntries, useGoalPlans, useMealSlots } from '../../data/hooks';
import { formatLongDate, todayLocal } from '../../domain/dates';
import { dayBudget, totalsOf, type Remaining } from '../../domain/diary';
import { formatNumber } from '../../domain/format';
import { targetsForDate } from '../../domain/goals';
import { totalText } from '../../ui/nutrition';
import { Ring } from '../../ui/Ring';
import { Screen } from '../../ui/Screen';
import { BackupReminder } from '../backup/BackupReminder';

function MacroBar({ label, budget, incomplete }: { label: string; budget: Remaining; incomplete: boolean }) {
  const pct = Math.min(budget.progress, 1) * 100;
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-1">
        <span className="text-footnote text-text-2">{label}</span>
      </div>
      <p className="font-semibold tabular">
        {incomplete ? '≥ ' : ''}
        {formatNumber(budget.eaten)}
        <span className="text-footnote font-normal text-text-2"> / {formatNumber(budget.target)} g</span>
      </p>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-separator"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={budget.target}
        aria-valuenow={Math.round(budget.eaten)}
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function TodayScreen() {
  const today = todayLocal();
  const dateLabel = formatLongDate(today);
  const plans = useGoalPlans();
  const entries = useEntries(today);
  const meals = useMealSlots();
  const targets = plans ? targetsForDate(plans, today) : null;
  const totals = entries ? totalsOf(entries) : null;
  const budget = targets && totals ? dayBudget(targets, totals) : null;

  const remaining = budget?.kcal.remaining ?? null;
  const over = remaining !== null && remaining < 0;

  return (
    <Screen title="Oggi" subtitle={dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}>
      <BackupReminder />
      <section aria-labelledby="budget-title" className="flex flex-col items-center rounded-2xl bg-surface px-4 pt-6 pb-5">
        <h2 id="budget-title" className="sr-only">
          Calorie di oggi
        </h2>
        <Ring
          progress={budget ? budget.kcal.progress : null}
          label={
            budget
              ? `${over ? 'Oltre l’obiettivo di' : 'Rimangono'} ${formatNumber(Math.abs(budget.kcal.remaining))} kcal su ${formatNumber(budget.kcal.target)}`
              : 'Calorie rimanenti non disponibili: manca un obiettivo'
          }
        >
          <span className="font-rounded text-[2.5rem] leading-none font-bold tabular">
            {remaining === null ? '—' : formatNumber(Math.abs(remaining))}
          </span>
          <span className="mt-1 text-footnote text-text-2">{over ? 'kcal oltre l’obiettivo' : 'kcal rimanenti'}</span>
        </Ring>
        {budget && totals ? (
          <p className="mt-3 text-subhead text-text-2 tabular">
            {totalText('kcal', totals.kcal)} mangiate · obiettivo {formatNumber(budget.kcal.target)} kcal
          </p>
        ) : (
          <p className="mt-4 max-w-xs text-center text-subhead text-text-2">
            Imposta gli obiettivi dal{' '}
            <Link href="/profilo/obiettivi" className="text-accent underline">
              Profilo
            </Link>{' '}
            per vedere quanto ti resta.
          </p>
        )}
        {budget && totals ? (
          <div className="mt-5 grid w-full grid-cols-3 gap-2">
            <MacroBar label="Proteine" budget={budget.protein} incomplete={totals.protein.incomplete} />
            <MacroBar label="Carboidrati" budget={budget.carbs} incomplete={totals.carbs.incomplete} />
            <MacroBar label="Grassi" budget={budget.fat} incomplete={totals.fat.incomplete} />
          </div>
        ) : null}
      </section>

      <section aria-labelledby="meals-title">
        <h2 id="meals-title" className="mb-1.5 px-4 text-footnote font-medium text-text-2 uppercase">
          Pasti di oggi
        </h2>
        <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
          {(meals ?? []).map((meal) => {
            const items = (entries ?? []).filter((e) => e.mealId === meal.id);
            const t = totalsOf(items);
            return (
              <li key={meal.id} className="flex items-center">
                <Link href="/diario" className="flex min-h-14 min-w-0 flex-1 flex-col justify-center px-4 py-2 active:bg-surface-2">
                  <span className="font-medium">{meal.name}</span>
                  <span className="text-footnote text-text-2">
                    {items.length === 0 ? 'Ancora niente' : `${items.length} ${items.length === 1 ? 'voce' : 'voci'} · ${totalText('kcal', t.kcal)}`}
                  </span>
                </Link>
                <Link
                  href={`/aggiungi/${meal.id}/${today}`}
                  className="mr-1 flex size-11 items-center justify-center rounded-full text-accent active:bg-surface-2"
                  aria-label={`Aggiungi a ${meal.name}`}
                >
                  <Plus className="size-6" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="water-title" className="flex items-center gap-3 rounded-2xl bg-surface p-4">
        <span className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-accent-on-soft" aria-hidden="true">
          <Droplet className="size-5" />
        </span>
        <div>
          <h2 id="water-title" className="font-semibold">
            Acqua
          </h2>
          <p className="text-subhead text-text-2">
            {targets?.waterMl ? `Obiettivo ${formatNumber(targets.waterMl / 1000, 1)} L. ` : ''}La registrazione arriva con un prossimo aggiornamento.
          </p>
        </div>
      </section>
    </Screen>
  );
}
