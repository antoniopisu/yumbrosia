import type { Food } from '../domain/foods';
import { db, newId, nowIso } from './db';
import type { CustomFood } from './types';

export function customFoodToFood(row: CustomFood): Food {
  const food: Food = {
    ref: `custom:${row.id}`,
    source: 'custom',
    name: row.name,
    basis: row.basis,
    nutrients: row.nutrients,
    density: row.density,
    portions: row.portions,
  };
  if (row.brand) food.brand = row.brand;
  return food;
}

export type CustomFoodInput = Omit<CustomFood, 'id' | 'createdAt' | 'updatedAt'>;

export async function saveCustomFood(input: CustomFoodInput, id?: string): Promise<CustomFood> {
  const now = nowIso();
  const existing = id ? await db.customFoods.get(id) : undefined;
  const row: CustomFood = { ...input, id: existing?.id ?? newId(), createdAt: existing?.createdAt ?? now, updatedAt: now };
  await db.customFoods.put(row);
  return row;
}

/** Elimina l'alimento. Le voci del diario già registrate restano (contengono una copia dei valori). */
export async function deleteCustomFood(id: string): Promise<void> {
  await db.transaction('rw', db.customFoods, db.foodUsage, async () => {
    await db.customFoods.delete(id);
    await db.foodUsage.delete(`custom:${id}`);
  });
}
