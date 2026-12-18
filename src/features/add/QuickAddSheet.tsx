import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { addQuickEntry, deleteEntry, restoreEntries, updateEntry } from '../../data/diary';
import { useMealSlots } from '../../data/hooks';
import type { DiaryEntry } from '../../data/types';
import type { LocalDate } from '../../domain/dates';
import { relativeDayLabel } from '../../domain/dates';
import { emptyNutrients } from '../../domain/nutrients';
import { mealChoices } from '../../data/meals';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { Button } from '../../ui/Button';
import { NumberField, Select, TextField } from '../../ui/fields';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/toast';

type Mode = { kind: 'add'; date: LocalDate; mealId: string } | { kind: 'edit'; entry: DiaryEntry };

/** Aggiunta rapida: solo calorie (e, se si vuole, macronutrienti), senza scegliere un alimento. */
export function QuickAddSheet({ mode, onClose }: { mode: Mode; onClose: () => void }) {
  const initial = mode.kind === 'edit' ? mode.entry.quick : undefined;
  const [label, setLabel] = useState(initial?.label ?? '');
  const [kcal, setKcal] = useState<number | null>(initial?.nutrients.kcal ?? null);
  const [protein, setProtein] = useState<number | null>(initial?.nutrients.protein ?? null);
  const [carbs, setCarbs] = useState<number | null>(initial?.nutrients.carbs ?? null);
  const [fat, setFat] = useState<number | null>(initial?.nutrients.fat ?? null);
  const [mealId, setMealId] = useState(mode.kind === 'add' ? mode.mealId : mode.entry.mealId);
  const allMeals = useMealSlots(true);
  const meals = allMeals ? mealChoices(allMeals, mode.kind === 'edit' ? mode.entry.mealId : mode.mealId) : undefined;
  useEditingGuard(true);
  const date = mode.kind === 'add' ? mode.date : mode.entry.date;
  const valid = kcal !== null && kcal >= 0;

  const save = async () => {
    if (!valid) return;
    const nutrients = { ...emptyNutrients(), kcal, protein, carbs, fat };
    const name = label.trim() || 'Aggiunta rapida';
    if (mode.kind === 'add') {
      const entry = await addQuickEntry({ date: mode.date, mealId, label: name, nutrients });
      showToast('Calorie aggiunte', { label: 'Annulla', run: () => void deleteEntry(entry.id) });
    } else {
      await updateEntry(mode.entry.id, { mealId, quick: { label: name, nutrients } });
      showToast('Voce aggiornata');
    }
    onClose();
  };

  const remove = async () => {
    if (mode.kind !== 'edit') return;
    const removed = await deleteEntry(mode.entry.id);
    onClose();
    if (removed) showToast('Voce eliminata', { label: 'Annulla', run: () => void restoreEntries([removed]) });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={mode.kind === 'add' ? 'Aggiunta rapida' : 'Modifica aggiunta rapida'}
      footer={
        <div className="flex gap-2">
          {mode.kind === 'edit' ? (
            <Button variant="secondary" onClick={() => void remove()} aria-label="Elimina voce">
              <Trash2 className="size-5" aria-hidden="true" />
            </Button>
          ) : null}
          <Button block disabled={!valid} onClick={() => void save()}>
            {mode.kind === 'add' ? 'Aggiungi' : 'Salva'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <NumberField label="Calorie" value={kcal} onChange={setKcal} suffix="kcal" min={0} decimals={0} required autoFocus={mode.kind === 'add'} />
        <TextField label="Descrizione" value={label} onChange={setLabel} placeholder="Aggiunta rapida" />
        <fieldset>
          <legend className="mb-1.5 text-subhead font-medium">Macronutrienti (facoltativi)</legend>
          <div className="grid grid-cols-3 gap-2">
            <NumberField label="Proteine" value={protein} onChange={setProtein} suffix="g" min={0} />
            <NumberField label="Carboidrati" value={carbs} onChange={setCarbs} suffix="g" min={0} />
            <NumberField label="Grassi" value={fat} onChange={setFat} suffix="g" min={0} />
          </div>
          <p className="mt-1.5 text-footnote text-text-2">Se li lasci vuoti restano “non indicati”, non zero.</p>
        </fieldset>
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
      </div>
    </Sheet>
  );
}
