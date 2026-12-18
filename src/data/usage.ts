import { db, nowIso } from './db';
import type { FoodUsage } from './types';

/** Registra l'uso di un alimento (per recenti e frequenti). Da chiamare dentro una transazione su foodUsage. */
export async function recordUse(ref: string): Promise<void> {
  const current = await db.foodUsage.get(ref);
  await db.foodUsage.put({
    ref,
    favorite: current?.favorite ?? false,
    count: (current?.count ?? 0) + 1,
    lastUsedAt: nowIso(),
  });
}

export async function toggleFavorite(ref: string): Promise<boolean> {
  return db.transaction('rw', db.foodUsage, async () => {
    const current = await db.foodUsage.get(ref);
    const favorite = !(current?.favorite ?? false);
    const row: FoodUsage = { ref, favorite, count: current?.count ?? 0, lastUsedAt: current?.lastUsedAt ?? '' };
    await db.foodUsage.put(row);
    return favorite;
  });
}
