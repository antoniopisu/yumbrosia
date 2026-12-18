import type { MealSlot } from './types';

/** Nome mostrato per le voci di un pasto che non esiste più (es. arrivate da un backup unito). */
export const UNKNOWN_MEAL_NAME = 'Altro pasto';

/**
 * Pasti da mostrare per un giorno: quelli visibili, più quelli nascosti (o sconosciuti) che hanno
 * voci in quel giorno. Una voce che conta nei totali non deve mai sparire dalla vista.
 * `all` comprende anche i pasti nascosti.
 */
export function mealsForDay(all: readonly MealSlot[], entries: readonly { mealId: string }[]): MealSlot[] {
  const used = new Set(entries.map((e) => e.mealId));
  const known = new Set(all.map((s) => s.id));
  const shown = all.filter((s) => !s.archived || used.has(s.id));
  const unknown: MealSlot[] = [...used]
    .filter((id) => !known.has(id))
    .map((id) => ({ id, name: UNKNOWN_MEAL_NAME, order: Number.MAX_SAFE_INTEGER, archived: true }));
  return [...shown, ...unknown].sort((a, b) => a.order - b.order);
}

/** Pasti tra cui scegliere in un modulo: quelli visibili, più quello attuale della voce se è nascosto. */
export function mealChoices(all: readonly MealSlot[], currentId?: string): MealSlot[] {
  return mealsForDay(all, currentId ? [{ mealId: currentId }] : []);
}
