import type { LocalDate } from '../domain/dates';
import type { Recipe } from '../domain/recipes';
import { db, newId, nowIso } from './db';
import { copyEntries } from './diary';
import type { Activity, DiaryEntry, Measurement, MeasurementKind, SavedMeal, SavedMealItem, WaterEntry, WeightEntry } from './types';

// ——— Ricette ———

export async function saveRecipe(input: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>, id?: string): Promise<Recipe> {
  const now = nowIso();
  const existing = id ? await db.recipes.get(id) : undefined;
  const recipe: Recipe = { ...structuredClone(input), id: existing?.id ?? newId(), createdAt: existing?.createdAt ?? now, updatedAt: now };
  await db.recipes.put(recipe);
  return recipe;
}

/** Le voci del diario già registrate con la ricetta restano (contengono una copia dei valori). */
export async function deleteRecipe(id: string): Promise<void> {
  await db.transaction('rw', db.recipes, db.foodUsage, async () => {
    await db.recipes.delete(id);
    await db.foodUsage.delete(`recipe:${id}`);
  });
}

// ——— Pasti salvati ———

export function entriesToSavedItems(entries: readonly DiaryEntry[]): SavedMealItem[] {
  return entries.flatMap((e): SavedMealItem[] => {
    if (e.kind === 'quick' && e.quick) return [{ kind: 'quick', label: e.quick.label, nutrients: { ...e.quick.nutrients } }];
    if (e.food && e.quantity) return [{ kind: 'food', food: structuredClone(e.food), quantity: structuredClone(e.quantity) }];
    return [];
  });
}

export async function saveMeal(name: string, entries: readonly DiaryEntry[]): Promise<SavedMeal> {
  const now = nowIso();
  const meal: SavedMeal = { id: newId(), name: name.trim(), items: entriesToSavedItems(entries), createdAt: now, updatedAt: now };
  await db.savedMeals.add(meal);
  return meal;
}

export async function renameSavedMeal(id: string, name: string): Promise<void> {
  await db.savedMeals.update(id, { name: name.trim(), updatedAt: nowIso() });
}

export async function deleteSavedMeal(id: string): Promise<void> {
  await db.savedMeals.delete(id);
}

/** Aggiunge le voci di un pasto salvato al diario (nuove voci, con le copie dei valori salvate). */
export async function addSavedMealToDiary(meal: SavedMeal, target: { date: LocalDate; mealId: string }): Promise<DiaryEntry[]> {
  const now = nowIso();
  const templates: DiaryEntry[] = meal.items.map((item, i) => ({
    id: `tmp-${i}`,
    date: target.date,
    mealId: target.mealId,
    order: i,
    createdAt: now,
    updatedAt: now,
    ...(item.kind === 'food'
      ? { kind: 'food' as const, food: item.food, quantity: item.quantity }
      : { kind: 'quick' as const, quick: { label: item.label, nutrients: item.nutrients } }),
  }));
  return copyEntries(templates, target);
}

// ——— Peso e misure ———

export async function saveWeight(date: LocalDate, kg: number): Promise<void> {
  const existing = await db.weights.get(date);
  const now = nowIso();
  await db.weights.put({ id: date, date, kg, createdAt: existing?.createdAt ?? now, updatedAt: now });
}

export async function deleteWeight(id: string): Promise<WeightEntry | undefined> {
  const row = await db.weights.get(id);
  await db.weights.delete(id);
  return row;
}

export async function saveMeasurements(date: LocalDate, values: Partial<Record<MeasurementKind, number | null>>): Promise<void> {
  const now = nowIso();
  await db.transaction('rw', db.measurements, async () => {
    for (const [kind, cm] of Object.entries(values) as [MeasurementKind, number | null][]) {
      const id = `${kind}:${date}`;
      if (cm === null) {
        await db.measurements.delete(id);
        continue;
      }
      const existing = await db.measurements.get(id);
      const row: Measurement = { id, date, kind, cm, createdAt: existing?.createdAt ?? now, updatedAt: now };
      await db.measurements.put(row);
    }
  });
}

// ——— Acqua ———

export async function addWater(date: LocalDate, ml: number): Promise<WaterEntry> {
  const row: WaterEntry = { id: newId(), date, ml, createdAt: nowIso() };
  await db.water.add(row);
  return row;
}

/** Toglie l'ultima aggiunta d'acqua del giorno. */
export async function removeLastWater(date: LocalDate): Promise<WaterEntry | undefined> {
  const rows = await db.water.where('date').equals(date).toArray();
  const last = rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).pop();
  if (last) await db.water.delete(last.id);
  return last;
}

// ——— Attività ———

export async function saveActivity(input: Omit<Activity, 'id' | 'createdAt' | 'updatedAt'>, id?: string): Promise<void> {
  const now = nowIso();
  const existing = id ? await db.activities.get(id) : undefined;
  await db.activities.put({ ...input, id: existing?.id ?? newId(), createdAt: existing?.createdAt ?? now, updatedAt: now });
}

export async function deleteActivity(id: string): Promise<Activity | undefined> {
  const row = await db.activities.get(id);
  await db.activities.delete(id);
  return row;
}
