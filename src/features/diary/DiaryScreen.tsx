import { BookmarkPlus, ChevronLeft, ChevronRight, Copy, Plus, StickyNote } from 'lucide-react';
import { ActivitySection } from '../progress/Trackers';
import { SaveMealSheet } from '../savedMeals/SavedMeals';
import { useState } from 'react';
import { Link, useParams } from 'wouter';
import { copyEntries, deleteEntry, setDayNote, setDayPartial } from '../../data/diary';
import { useActivities, useDayNote, useDayPartial, useEntries, useGoalPlans, useMealSlots, useSettings } from '../../data/hooks';
import { targetsForDate } from '../../domain/goals';
import { kcalBudget } from '../../domain/progress';
import type { DiaryEntry, MealSlot } from '../../data/types';
import { addDays, isLocalDate, relativeDayLabel, type LocalDate } from '../../domain/dates';
import { mealsForDay } from '../../data/meals';
import { useToday } from '../../services/clock';
import { entryLabel, entryNutrients, totalsOf } from '../../domain/diary';
import { formatNumber } from '../../domain/format';
import { describeQuantity, type FoodSnapshot, type Quantity } from '../../domain/foods';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { Button } from '../../ui/Button';
import { Select, TextField } from '../../ui/fields';
import { FoodIcon } from '../../ui/FoodIcon';
import { MealIcon } from '../../ui/MealIcon';
import { totalText } from '../../ui/nutrition';
import { Screen } from '../../ui/Screen';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/toast';
import { QuickAddSheet } from '../add/QuickAddSheet';
import { FoodSheet } from '../foods/FoodSheet';

function diaryHref(date: LocalDate, today: LocalDate): string {
  return date === today ? '/diario' : `/diario/${date}`;
}

const navButton = 'flex size-11 items-center justify-center rounded-full bg-surface text-accent active:bg-surface-2';

function isFoodEntry(e: DiaryEntry): e is DiaryEntry & { food: FoodSnapshot; quantity: Quantity } {
  return e.kind === 'food' && e.food !== undefined && e.quantity !== undefined;
}

function EntryRow({ entry, onOpen }: { entry: DiaryEntry; onOpen: (e: DiaryEntry) => void }) {
  const n = entryNutrients(entry);
  const quantity = isFoodEntry(entry) ? describeQuantity(entry.quantity, entry.food.basis.unit, (x) => formatNumber(x, 1)) : 'Aggiunta rapida';
  return (
    <li>
      <button type="button" onClick={() => onOpen(entry)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2">
        <FoodIcon category={entry.food?.category} source={entry.kind === 'quick' ? 'quick' : entry.food?.source} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{entryLabel(entry)}</span>
          <span className="block truncate text-footnote text-text-2">
            {quantity}
            {entry.note ? ` · ${entry.note}` : ''}
          </span>
        </span>
        <span className="shrink-0 text-right tabular">
          <span className="block font-medium">{n.kcal === null ? 'n.d.' : formatNumber(n.kcal)}</span>
          <span className="block text-footnote text-text-2">kcal</span>
        </span>
      </button>
    </li>
  );
}

interface CopyTarget {
  entries: DiaryEntry[];
  label: string;
  keepMeal: boolean;
}

function CopySheet({ target, meals, fromDate, onClose }: { target: CopyTarget; meals: MealSlot[]; fromDate: LocalDate; onClose: () => void }) {
  const [date, setDate] = useState<string>(addDays(fromDate, 1));
  const first = target.entries[0]?.mealId;
  const [mealId, setMealId] = useState(meals.some((m) => m.id === first) ? (first ?? '') : (meals[0]?.id ?? ''));
  const valid = isLocalDate(date);
  const copy = async () => {
    if (!valid) return;
    const copies = await copyEntries(target.entries, target.keepMeal ? { date } : { date, mealId });
    onClose();
    const what = copies.length === 1 ? 'Copiata 1 voce' : `Copiate ${copies.length} voci`;
    showToast(`${what} in ${relativeDayLabel(date).toLowerCase()}`, {
      label: 'Annulla',
      run: () => void Promise.all(copies.map((c) => deleteEntry(c.id))),
    });
  };
  return (
    <Sheet open onClose={onClose} title={`Copia ${target.label}`} footer={<Button block disabled={!valid} onClick={() => void copy()}>Copia</Button>}>
      <div className="flex flex-col gap-4">
        <TextField label="Nel giorno" type="date" value={date} onChange={setDate} />
        {!target.keepMeal ? (
          <label className="flex flex-col gap-1">
            <span className="text-subhead font-medium">Nel pasto</span>
            <Select value={mealId} onChange={(e) => setMealId(e.target.value)}>
              {meals.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
        <p className="text-footnote text-text-2">Le voci vengono aggiunte a quelle già presenti, con gli stessi valori.</p>
      </div>
    </Sheet>
  );
}

function DayPartialToggle({ date }: { date: LocalDate }) {
  const partial = useDayPartial(date);
  const id = `parziale-${date}`;
  if (partial === undefined) return null;
  return (
    <div className="flex min-h-11 items-center gap-3 rounded-2xl bg-surface px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block cursor-pointer">
          Giornata registrata solo in parte
        </label>
        <p id={`${id}-desc`} className="text-footnote text-text-2">
          Esclusa da medie, aderenza e stima del fabbisogno.
        </p>
      </div>
      <input
        id={id}
        aria-describedby={`${id}-desc`}
        type="checkbox"
        role="switch"
        checked={partial}
        onChange={(e) => void setDayPartial(date, e.target.checked)}
        className="h-8 w-13 shrink-0 cursor-pointer appearance-none rounded-full bg-separator transition-colors before:block before:size-7 before:translate-x-0.5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-accent checked:before:translate-x-5.5"
      />
    </div>
  );
}

function DayNote({ date }: { date: LocalDate }) {
  const saved = useDayNote(date);
  const [draft, setDraft] = useState<string | null>(null);
  useEditingGuard(draft !== null && draft !== saved);
  if (saved === undefined) return null;
  const value = draft ?? saved;
  return (
    <section className="rounded-2xl bg-surface p-4">
      <label className="flex flex-col gap-1">
        <span className="flex items-center gap-1.5 text-subhead font-medium">
          <StickyNote className="size-4 text-accent" aria-hidden="true" /> Nota del giorno
        </span>
        <textarea
          value={value}
          rows={2}
          placeholder="Come è andata, cosa vuoi ricordare…"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (draft !== null && draft !== saved) void setDayNote(date, draft).then(() => setDraft(null));
          }}
          className="rounded-xl bg-surface-2 px-3 py-2 text-text"
        />
      </label>
    </section>
  );
}

export function DiaryScreen() {
  const params = useParams<{ date?: string }>();
  const today = useToday();
  const date: LocalDate = params.date && isLocalDate(params.date) ? params.date : today;
  const allMeals = useMealSlots(true);
  const entries = useEntries(date);
  const meals = allMeals && entries ? mealsForDay(allMeals, entries) : undefined;
  const visibleMeals = allMeals?.filter((m) => !m.archived);
  const plans = useGoalPlans();
  const settings = useSettings();
  const activities = useActivities(date);
  const targets = plans ? targetsForDate(plans, date) : null;
  const activityKcal = (activities ?? []).reduce((t, a) => t + a.kcal, 0);
  const dayTarget = targets ? kcalBudget(targets.kcal, activityKcal, settings?.activityInBudget ?? false) : null;
  const [open, setOpen] = useState<DiaryEntry | null>(null);
  const [copyTarget, setCopyTarget] = useState<CopyTarget | null>(null);
  const [saveTarget, setSaveTarget] = useState<{ entries: DiaryEntry[]; name: string } | null>(null);

  const prev = addDays(date, -1);
  const next = addDays(date, 1);
  const totals = entries ? totalsOf(entries) : null;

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

      {totals && entries && entries.length > 0 ? (
        <section aria-label="Totale del giorno" className="rounded-2xl bg-surface px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-subhead text-text-2">Totale</span>
            <span className="font-semibold tabular">
              {totalText('kcal', totals.kcal)}
              {dayTarget !== null ? <span className="font-normal text-text-2"> di {formatNumber(dayTarget)}</span> : null}
            </span>
          </div>
          {dayTarget !== null && dayTarget > 0 ? (
            <div
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"
              role="progressbar"
              aria-label="Calorie rispetto all’obiettivo"
              aria-valuemin={0}
              aria-valuemax={Math.round(dayTarget)}
              aria-valuenow={Math.round(totals.kcal.value)}
            >
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{
                  width: `${Math.min(totals.kcal.value / dayTarget, 1) * 100}%`,
                  background: totals.kcal.value > dayTarget ? 'var(--chart-above)' : 'var(--accent)',
                }}
              />
            </div>
          ) : null}
          <p className="mt-2 text-footnote text-text-2 tabular">
            P {totalText('protein', totals.protein)} · C {totalText('carbs', totals.carbs)} · G {totalText('fat', totals.fat)}
          </p>
        </section>
      ) : null}

      {/* I pasti arrivano dal database in pochi millisecondi: nessun "Caricamento…" che lampeggia. */}
      {meals === undefined || entries === undefined ? null : (
        <ul className="flex flex-col gap-3" aria-label="Pasti">
          {meals.map((meal) => {
            const items = entries.filter((e) => e.mealId === meal.id);
            const mealTotals = totalsOf(items);
            return (
              <li key={meal.id} className="overflow-hidden rounded-2xl bg-surface">
                <div className="flex items-center gap-3 py-2 pr-1 pl-4">
                  <MealIcon mealId={meal.id} muted={items.length === 0} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{meal.name}</h2>
                    <p className="truncate text-footnote text-text-2 tabular">
                      {items.length > 0 ? totalText('kcal', mealTotals.kcal) : 'Ancora niente'}
                      {meal.archived ? ' · pasto nascosto' : ''}
                    </p>
                  </div>
                  {items.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSaveTarget({ entries: items, name: meal.name })}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-2 active:bg-surface-2"
                      aria-label={`Salva ${meal.name} come pasto`}
                    >
                      <BookmarkPlus className="size-5" aria-hidden="true" />
                    </button>
                  ) : null}
                  {items.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setCopyTarget({ entries: items, label: meal.name.toLowerCase(), keepMeal: false })}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-2 active:bg-surface-2"
                      aria-label={`Copia ${meal.name}`}
                    >
                      <Copy className="size-5" aria-hidden="true" />
                    </button>
                  ) : null}
                  {meal.archived ? null : (
                    <Link
                      href={`/aggiungi/${meal.id}/${date}`}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full text-accent active:bg-surface-2"
                      aria-label={`Aggiungi a ${meal.name}`}
                    >
                      <Plus className="size-6" aria-hidden="true" />
                    </Link>
                  )}
                </div>
                {items.length > 0 ? (
                  <ul className="divide-y divide-separator border-t border-separator">
                    {items.map((e) => (
                      <EntryRow key={e.id} entry={e} onOpen={setOpen} />
                    ))}
                  </ul>
                ) : null}
                {items.length > 0 ? (
                  <p className="border-t border-separator px-4 py-2 text-footnote text-text-2">
                    P {totalText('protein', mealTotals.protein)} · C {totalText('carbs', mealTotals.carbs)} · G {totalText('fat', mealTotals.fat)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {entries && entries.length > 0 && meals ? (
        <Button variant="secondary" onClick={() => setCopyTarget({ entries, label: 'la giornata', keepMeal: true })}>
          <Copy className="size-5" aria-hidden="true" /> Copia la giornata
        </Button>
      ) : null}

      <ActivitySection date={date} />

      {entries && entries.length > 0 ? <DayPartialToggle date={date} /> : null}

      <DayNote key={date} date={date} />

      {open && isFoodEntry(open) ? <FoodSheet mode={{ kind: 'edit', entry: open }} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'quick' ? <QuickAddSheet mode={{ kind: 'edit', entry: open }} onClose={() => setOpen(null)} /> : null}
      {saveTarget ? <SaveMealSheet entries={saveTarget.entries} defaultName={saveTarget.name} onClose={() => setSaveTarget(null)} /> : null}
      {copyTarget && visibleMeals ? <CopySheet target={copyTarget} meals={visibleMeals} fromDate={date} onClose={() => setCopyTarget(null)} /> : null}
    </Screen>
  );
}
