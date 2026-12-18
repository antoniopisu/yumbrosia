import type { LocalDate } from './dates';
import { nutrientsFor, type FoodSnapshot, type Quantity } from './foods';
import type { GoalTargets } from './goals';
import { sumNutrients, type NutrientTotals, type Nutrients } from './nutrients';

/** Voce del diario. Contiene una COPIA dei valori: correggere l'alimento non cambia lo storico. */
export interface DiaryEntry {
  id: string;
  date: LocalDate;
  mealId: string;
  /** Ordine all'interno del pasto. */
  order: number;
  createdAt: string;
  updatedAt: string;
  kind: 'food' | 'quick';
  food?: FoodSnapshot;
  quantity?: Quantity;
  /** Aggiunta rapida: nome libero e valori inseriti a mano. */
  quick?: { label: string; nutrients: Nutrients };
  note?: string;
}

export function entryNutrients(entry: DiaryEntry): Nutrients {
  if (entry.kind === 'quick' && entry.quick) return entry.quick.nutrients;
  if (entry.food && entry.quantity) return nutrientsFor(entry.food, entry.quantity);
  throw new Error(`Voce del diario incompleta: ${entry.id}`);
}

export function entryLabel(entry: DiaryEntry): string {
  return entry.kind === 'quick' ? (entry.quick?.label ?? 'Aggiunta rapida') : (entry.food?.name ?? '');
}

export function totalsOf(entries: readonly DiaryEntry[]): NutrientTotals {
  return sumNutrients(entries.map(entryNutrients));
}

export interface Remaining {
  target: number;
  eaten: number;
  /** target − mangiato; negativo se si è oltre l'obiettivo. */
  remaining: number;
  /** Frazione mangiata, da 0 in su (può superare 1). */
  progress: number;
}

export function remainingFor(target: number, eaten: number): Remaining {
  return { target, eaten, remaining: target - eaten, progress: target > 0 ? eaten / target : 0 };
}

export function dayBudget(targets: GoalTargets, totals: NutrientTotals) {
  return {
    kcal: remainingFor(targets.kcal, totals.kcal.value),
    protein: remainingFor(targets.protein, totals.protein.value),
    carbs: remainingFor(targets.carbs, totals.carbs.value),
    fat: remainingFor(targets.fat, totals.fat.value),
  };
}

/** Pasto suggerito in base all'ora (per l'aggiunta dalla barra inferiore). */
export function suggestedMealId(now: Date, available: readonly string[]): string {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const guess = minutes < 10 * 60 + 30 ? 'colazione' : minutes < 15 * 60 ? 'pranzo' : minutes < 18 * 60 + 30 ? 'spuntini' : 'cena';
  return available.includes(guess) ? guess : (available[0] ?? guess);
}
