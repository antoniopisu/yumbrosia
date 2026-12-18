import { Star, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addFoodEntry, deleteEntry, restoreEntries, updateEntry } from '../../data/diary';
import { useFoodUsage, useMealSlots, useOffProduct } from '../../data/hooks';
import { offRowToFood } from '../../data/offFood';
import { OffProductPanel } from '../off/OffProductPanel';
import type { DiaryEntry } from '../../data/types';
import { toggleFavorite } from '../../data/usage';
import type { LocalDate } from '../../domain/dates';
import { relativeDayLabel } from '../../domain/dates';
import { formatNumber } from '../../domain/format';
import { nutrientsFor, SOURCE_LABEL, unitOptions, type Food, type FoodSnapshot, type Quantity } from '../../domain/foods';
import { estimateKcal } from '../../domain/nutrients';
import { mealChoices } from '../../data/meals';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { Button } from '../../ui/Button';
import { NumberField, Select } from '../../ui/fields';
import { FoodIcon } from '../../ui/FoodIcon';
import { NutrientTable } from '../../ui/nutrition';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/toast';

type Mode = { kind: 'add'; food: Food; date: LocalDate; mealId: string } | { kind: 'edit'; entry: DiaryEntry & { food: FoodSnapshot; quantity: Quantity } };

function unitKeyOf(food: FoodSnapshot, quantity: Quantity): string {
  if (quantity.unit !== 'porzione' || !quantity.portion) return quantity.unit;
  const i = food.portions.findIndex((p) => p.label === quantity.portion?.label && p.amount === quantity.portion.amount);
  return i >= 0 ? `porzione:${i}` : quantity.unit;
}

export function basisText(food: FoodSnapshot): string {
  const b = food.basis;
  if (b.unit === 'porzione') return 'valori per porzione';
  const base = `valori per ${formatNumber(b.amount, 1)} ${b.unit}`;
  return food.source === 'usav' ? `${base} di parte edibile` : base;
}

/** Scelta della quantità con anteprima immediata dei valori, per aggiungere o modificare una voce. */
export function FoodSheet({ mode, onClose, onAdded }: { mode: Mode; onClose: () => void; onAdded?: (entry: DiaryEntry) => void }) {
  // Per i prodotti Open Food Facts si usa la copia salvata, così le correzioni locali si vedono subito.
  const offBarcode = mode.kind === 'add' && mode.food.source === 'off' ? mode.food.ref.slice(4) : null;
  const offRow = useOffProduct(offBarcode);
  const addFood: Food | null = mode.kind === 'add' ? (offRow ? offRowToFood(offRow) : mode.food) : null;
  const food: FoodSnapshot = addFood ?? (mode.kind === 'edit' ? mode.entry.food : mode.food);
  const options = useMemo(() => unitOptions(food), [food]);
  const initialQuantity = mode.kind === 'edit' ? mode.entry.quantity : null;
  const [unitKey, setUnitKey] = useState(() => (initialQuantity ? unitKeyOf(food, initialQuantity) : (options[0]?.key ?? 'g')));
  const option = options.find((o) => o.key === unitKey) ?? options[0];
  const [amount, setAmount] = useState<number | null>(initialQuantity?.amount ?? option?.defaultAmount ?? 100);
  const [mealId, setMealId] = useState(mode.kind === 'add' ? mode.mealId : mode.entry.mealId);
  const [note, setNote] = useState(mode.kind === 'edit' ? (mode.entry.note ?? '') : '');
  const [saving, setSaving] = useState(false);
  const allMeals = useMealSlots(true);
  const meals = allMeals ? mealChoices(allMeals, mode.kind === 'edit' ? mode.entry.mealId : mode.mealId) : undefined;
  const usage = useFoodUsage();
  const favorite = usage?.get(food.ref)?.favorite ?? false;
  useEditingGuard(true);

  const quantity: Quantity | null = option && amount !== null && amount > 0 ? option.quantity(amount) : null;
  const preview = quantity ? nutrientsFor(food, quantity) : null;
  const estimated = estimateKcal(food.nutrients);
  const date = mode.kind === 'add' ? mode.date : mode.entry.date;

  const save = async () => {
    if (!quantity) return;
    setSaving(true);
    try {
      if (mode.kind === 'add') {
        const entry = await addFoodEntry({ date: mode.date, mealId, food: addFood ?? mode.food, quantity });
        const meal = meals?.find((m) => m.id === mealId)?.name ?? 'diario';
        showToast(`Aggiunto a ${meal}`, {
          label: 'Annulla',
          run: () => void deleteEntry(entry.id),
        });
        onAdded?.(entry);
      } else {
        const changes: Parameters<typeof updateEntry>[1] = { quantity, mealId };
        changes.note = note.trim() || undefined;
        await updateEntry(mode.entry.id, changes);
        showToast('Voce aggiornata');
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (mode.kind !== 'edit') return;
    const removed = await deleteEntry(mode.entry.id);
    onClose();
    if (removed) showToast(`Eliminato: ${food.name}`, { label: 'Annulla', run: () => void restoreEntries([removed]) });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={mode.kind === 'add' ? 'Aggiungi al diario' : 'Modifica voce'}
      footer={
        <div className="flex gap-2">
          {mode.kind === 'edit' ? (
            <Button variant="secondary" onClick={() => void remove()} aria-label="Elimina voce">
              <Trash2 className="size-5" aria-hidden="true" />
            </Button>
          ) : null}
          <Button block disabled={!quantity || saving} onClick={() => void save()}>
            {mode.kind === 'add' ? 'Aggiungi' : 'Salva'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <FoodIcon category={food.category} source={food.source} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{food.name}</p>
            <p className="text-footnote text-text-2">
              {food.brand ? `${food.brand} · ` : ''}
              {SOURCE_LABEL[food.source]}
              {food.sourceVersion ? ` ${food.sourceVersion}` : ''} · {basisText(food)}
            </p>
          </div>
          {mode.kind === 'add' ? (
            <button
              type="button"
              onClick={() => void toggleFavorite(food.ref)}
              aria-pressed={favorite}
              aria-label={favorite ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-accent active:bg-surface-2"
            >
              <Star className="size-6" fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="flex items-end gap-2">
          <div className="w-32 shrink-0">
            <NumberField label="Quantità" value={amount} onChange={setAmount} min={0} decimals={2} autoFocus={mode.kind === 'add'} />
          </div>
          <div className="min-w-0 flex-1">
            <label className="flex flex-col gap-1">
              <span className="text-subhead font-medium">Unità</span>
              <Select
                value={unitKey}
                onChange={(e) => {
                  const next = options.find((o) => o.key === e.target.value);
                  setUnitKey(e.target.value);
                  if (next) setAmount(next.defaultAmount);
                }}
              >
                {options.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.key.startsWith('porzione:') ? `${o.label} (${formatNumber(food.portions[Number(o.key.split(':')[1])]?.amount ?? 0, 1)} ${food.basis.unit})` : o.label}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </div>

        {food.density === null && food.basis.unit === 'g' ? (
          <p className="-mt-3 text-footnote text-text-2">Senza densità nota si può inserire solo in grammi o porzioni.</p>
        ) : null}

        <section aria-label="Anteprima dei valori" className="rounded-2xl bg-surface p-4">
          <p className="text-footnote text-text-2">Per la quantità scelta</p>
          <p className="font-rounded text-[2rem] leading-tight font-bold tabular" aria-live="polite">
            {preview?.kcal === null || !preview ? '—' : formatNumber(preview.kcal)} <span className="text-body font-semibold">kcal</span>
          </p>
          {preview ? <NutrientTable nutrients={preview} /> : <p className="text-subhead text-text-2">Inserisci una quantità.</p>}
        </section>

        {meals ? (
          <label className="flex flex-col gap-1">
            <span className="text-subhead font-medium">Pasto · {relativeDayLabel(date)}</span>
            <Select value={mealId} onChange={(e) => setMealId(e.target.value)}>
              {meals.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}

        {mode.kind === 'edit' ? (
          <label className="flex flex-col gap-1">
            <span className="text-subhead font-medium">Nota</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              className="rounded-xl bg-surface-2 px-3 py-2 text-text"
              placeholder="Facoltativa"
            />
          </label>
        ) : null}

        <details className="rounded-2xl bg-surface p-4 text-subhead">
          <summary className="min-h-11 cursor-pointer content-center font-medium">Valori della fonte ({basisText(food)})</summary>
          <NutrientTable nutrients={food.nutrients} qualifiers={food.qualifiers} />
          {estimated !== null && food.nutrients.kcal !== null ? (
            <p className="mt-2 text-footnote text-text-2">
              Stima dai macronutrienti (fattori UE): {formatNumber(estimated)} kcal.
              {mode.kind === 'edit' ? ' Questa voce conserva i valori del momento in cui è stata registrata.' : ''}
            </p>
          ) : null}
        </details>
        {offBarcode ? <OffProductPanel barcode={offBarcode} /> : null}
      </div>
    </Sheet>
  );
}
