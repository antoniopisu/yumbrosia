import { Plus } from 'lucide-react';
import { Link } from 'wouter';
import { useActivities, useEntries, useGoalPlans, useMealSlots, useSettings } from '../../data/hooks';
import { kcalBudget } from '../../domain/progress';
import { WaterCard } from '../progress/Trackers';
import { formatLongDate } from '../../domain/dates';
import { mealsForDay } from '../../data/meals';
import { useToday } from '../../services/clock';
import { dayBudget, totalsOf, type Remaining } from '../../domain/diary';
import { formatNumber } from '../../domain/format';
import { targetsForDate } from '../../domain/goals';
import { totalText } from '../../ui/nutrition';
import { MealIcon } from '../../ui/MealIcon';
import { Ring } from '../../ui/Ring';
import { Screen } from '../../ui/Screen';
import { BackupReminder } from '../backup/BackupReminder';

/** Colori dei macronutrienti: gli stessi del grafico "Macronutrienti al giorno" in Progressi. */
const MACRO_COLOR = { protein: 'var(--chart-1)', carbs: 'var(--chart-2)', fat: 'var(--chart-3)' } as const;

function MacroBar({ label, color, budget, incomplete }: { label: string; color: string; budget: Remaining; incomplete: boolean }) {
  const pct = Math.min(budget.progress, 1) * 100;
  return (
    <div className="rounded-xl bg-surface-2 px-2.5 py-2.5">
      <span className="flex items-center gap-1.5 text-footnote text-text-2">
        <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      {/* Le parti non si spezzano: se manca spazio va a capo l'obiettivo intero, mai la sola "g". */}
      <p className="mt-0.5 font-semibold tabular">
        <span className="whitespace-nowrap">
          {incomplete ? <span className="text-footnote font-normal text-text-2">≥ </span> : null}
          {formatNumber(budget.eaten)}
        </span>
        <span className="text-footnote font-normal whitespace-nowrap text-text-2"> / {formatNumber(budget.target)} g</span>
      </p>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-separator"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={budget.target}
        aria-valuenow={Math.round(budget.eaten)}
      >
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function TodayScreen() {
  const today = useToday();
  const dateLabel = formatLongDate(today, today);
  const plans = useGoalPlans();
  const entries = useEntries(today);
  const allMeals = useMealSlots(true);
  const targets = plans ? targetsForDate(plans, today) : null;
  const totals = entries ? totalsOf(entries) : null;
  const meals = allMeals && entries ? mealsForDay(allMeals, entries) : undefined;
  const activities = useActivities(today);
  const settings = useSettings();
  const activityKcal = (activities ?? []).reduce((t, a) => t + a.kcal, 0);
  const includeActivity = settings?.activityInBudget ?? false;
  const dayTargets = targets ? { ...targets, kcal: kcalBudget(targets.kcal, activityKcal, includeActivity) } : null;
  const budget = dayTargets && totals ? dayBudget(dayTargets, totals) : null;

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
            {includeActivity && activityKcal > 0 ? ` (con ${formatNumber(activityKcal)} di attività)` : ''}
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
            <MacroBar label="Proteine" color={MACRO_COLOR.protein} budget={budget.protein} incomplete={totals.protein.incomplete} />
            <MacroBar label="Carboidrati" color={MACRO_COLOR.carbs} budget={budget.carbs} incomplete={totals.carbs.incomplete} />
            <MacroBar label="Grassi" color={MACRO_COLOR.fat} budget={budget.fat} incomplete={totals.fat.incomplete} />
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
                <Link href="/diario" className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 pl-4 active:bg-surface-2">
                  <MealIcon mealId={meal.id} muted={items.length === 0} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{meal.name}</span>
                    <span className="block text-footnote text-text-2 tabular">
                      {items.length === 0 ? 'Ancora niente' : `${items.length} ${items.length === 1 ? 'voce' : 'voci'} · ${totalText('kcal', t.kcal)}`}
                    </span>
                  </span>
                </Link>
                {meal.archived ? null : (
                  <Link
                    href={`/aggiungi/${meal.id}/${today}`}
                    className="mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-accent active:bg-surface-2"
                    aria-label={`Aggiungi a ${meal.name}`}
                  >
                    <Plus className="size-6" aria-hidden="true" />
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <WaterCard date={today} targetMl={targets?.waterMl ?? null} />
    </Screen>
  );
}
