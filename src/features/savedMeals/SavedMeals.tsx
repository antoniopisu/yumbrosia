import { Bookmark, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { deleteEntry } from '../../data/diary';
import { useMealSlots, useSavedMeals } from '../../data/hooks';
import { addSavedMealToDiary, deleteSavedMeal, renameSavedMeal, saveMeal } from '../../data/phase5';
import type { DiaryEntry, SavedMeal, SavedMealItem } from '../../data/types';
import { relativeDayLabel, type LocalDate } from '../../domain/dates';
import { entryNutrients } from '../../domain/diary';
import { formatNumber } from '../../domain/format';
import { describeQuantity, nutrientsFor } from '../../domain/foods';
import { sumNutrients, type Nutrients } from '../../domain/nutrients';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { TextField } from '../../ui/fields';
import { FoodIcon } from '../../ui/FoodIcon';
import { totalText } from '../../ui/nutrition';
import { Screen } from '../../ui/Screen';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/toast';

export function itemNutrients(item: SavedMealItem): Nutrients {
  return item.kind === 'food' ? nutrientsFor(item.food, item.quantity) : item.nutrients;
}

export function savedMealKcal(meal: SavedMeal): string {
  return totalText('kcal', sumNutrients(meal.items.map(itemNutrients)).kcal);
}

/** Salva le voci di un pasto del diario come "pasto salvato". */
export function SaveMealSheet({ entries, defaultName, onClose }: { entries: DiaryEntry[]; defaultName: string; onClose: () => void }) {
  const [name, setName] = useState(defaultName);
  useEditingGuard(true);
  return (
    <Sheet
      open
      onClose={onClose}
      title="Salva come pasto"
      footer={
        <Button
          block
          disabled={!name.trim()}
          onClick={() => {
            void saveMeal(name, entries).then(() => {
              showToast(`Pasto “${name.trim()}” salvato: lo trovi in Aggiungi`);
              onClose();
            });
          }}
        >
          Salva
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <TextField label="Nome del pasto" value={name} onChange={setName} autoFocus />
        <p className="text-subhead text-text-2">
          {entries.length} {entries.length === 1 ? 'voce' : 'voci'}, {totalText('kcal', sumNutrients(entries.map(entryNutrients)).kcal)}. Le quantità e i valori vengono copiati così come sono.
        </p>
      </div>
    </Sheet>
  );
}

/** Anteprima di un pasto salvato e aggiunta al diario. */
export function SavedMealSheet({ meal, date, mealId, onClose }: { meal: SavedMeal; date: LocalDate; mealId: string; onClose: () => void }) {
  const meals = useMealSlots();
  const target = meals?.find((m) => m.id === mealId)?.name ?? '';
  return (
    <Sheet
      open
      onClose={onClose}
      title={meal.name}
      footer={
        <Button
          block
          onClick={() => {
            void addSavedMealToDiary(meal, { date, mealId }).then((added) => {
              onClose();
              showToast(`Aggiunto a ${target}`, { label: 'Annulla', run: () => void Promise.all(added.map((e) => deleteEntry(e.id))) });
            });
          }}
        >
          Aggiungi a {target} · {relativeDayLabel(date).toLowerCase()}
        </Button>
      }
    >
      <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
        {meal.items.map((item, i) => {
          const n = itemNutrients(item);
          return (
            <li key={i} className="flex items-center gap-3 px-4 py-2.5">
              <FoodIcon category={item.kind === 'food' ? item.food.category : undefined} source={item.kind === 'food' ? item.food.source : 'quick'} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{item.kind === 'food' ? item.food.name : item.label}</span>
                <span className="block text-footnote text-text-2">
                  {item.kind === 'food' ? describeQuantity(item.quantity, item.food.basis.unit, (x) => formatNumber(x, 1)) : 'Aggiunta rapida'}
                </span>
              </span>
              <span className="shrink-0 text-subhead tabular">{n.kcal === null ? 'n.d.' : `${formatNumber(n.kcal)} kcal`}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-right text-subhead font-semibold tabular">Totale {savedMealKcal(meal)}</p>
    </Sheet>
  );
}

export function SavedMealsList({ onSelect }: { onSelect: (meal: SavedMeal) => void }) {
  const saved = useSavedMeals();
  if (!saved || saved.length === 0) return null;
  return (
    <section>
      <h2 className="mb-1.5 px-4 text-footnote font-medium text-text-2 uppercase">Pasti salvati</h2>
      <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
        {saved.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => onSelect(m)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-on-soft" aria-hidden="true">
                <Bookmark className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{m.name}</span>
                <span className="block text-footnote text-text-2">
                  {m.items.length} {m.items.length === 1 ? 'voce' : 'voci'} · {savedMealKcal(m)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SavedMealsScreen() {
  const saved = useSavedMeals();
  if (!saved) return null;
  return (
    <Screen title="Pasti salvati" leading={<BackLink href="/profilo" label="Profilo" />}>
      {saved.length === 0 ? (
        <EmptyState icon={<Bookmark className="size-7" />} title="Nessun pasto salvato">
          Nel Diario tocca l’icona del segnalibro accanto a un pasto per salvarlo e riaggiungerlo con un tocco.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
          {saved.map((m) => (
            <li key={m.id} className="flex items-center gap-1 py-1 pr-1 pl-4">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{m.name}</span>
                <span className="block text-footnote text-text-2">
                  {m.items.length} voci · {savedMealKcal(m)}
                </span>
              </span>
              <Button
                variant="plain"
                aria-label={`Rinomina ${m.name}`}
                onClick={() => {
                  const name = window.prompt('Nuovo nome', m.name);
                  if (name?.trim()) void renameSavedMeal(m.id, name);
                }}
              >
                <Pencil className="size-5" aria-hidden="true" />
              </Button>
              <Button
                variant="plain"
                aria-label={`Elimina ${m.name}`}
                onClick={() => {
                  if (window.confirm(`Eliminare il pasto salvato “${m.name}”? Il diario non cambia.`)) void deleteSavedMeal(m.id);
                }}
              >
                <Trash2 className="size-5" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
