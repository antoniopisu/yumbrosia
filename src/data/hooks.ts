import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import type { LocalDate } from '../domain/dates';
import type { Food } from '../domain/foods';
import { createFoodIndex, type FoodIndex } from '../services/search/foodSearch';
import { customFoodToFood } from './customFoods';
import { offRowToFood } from './offProducts';
import { db } from './db';
import { entriesForDate } from './diary';
import { DEFAULT_SETTINGS, type AppSettings, type CustomFood, type DiaryEntry, type FoodUsage, type GoalPlan, type MealSlot, type OffProductRow, type Profile, type WeightGoal } from './types';
import { loadUsav, type UsavData } from './usav/load';

/** undefined = in caricamento. */
export function useMealSlots(includeArchived = false): MealSlot[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.mealSlots.orderBy('order').toArray();
    return includeArchived ? all : all.filter((s) => !s.archived);
  }, [includeArchived]);
}

/** undefined = in caricamento; null = profilo non ancora creato. */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => (await db.profile.get('me')) ?? null, []);
}

export function useGoalPlans(): GoalPlan[] | undefined {
  return useLiveQuery(() => db.goalPlans.orderBy('startDate').toArray(), []);
}

export function useWeightGoal(): WeightGoal | null | undefined {
  return useLiveQuery(async () => (await db.weightGoals.orderBy('startDate').last()) ?? null, []);
}

export function useEntries(date: LocalDate): DiaryEntry[] | undefined {
  return useLiveQuery(() => entriesForDate(date), [date]);
}

export function useDayNote(date: LocalDate): string | undefined {
  return useLiveQuery(async () => (await db.dayInfo.get(date))?.note ?? '', [date]);
}

export function useFoodUsage(): Map<string, FoodUsage> | undefined {
  return useLiveQuery(async () => new Map((await db.foodUsage.toArray()).map((u) => [u.ref, u])), []);
}

export function useCustomFoods(): CustomFood[] | undefined {
  return useLiveQuery(async () => (await db.customFoods.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'it')), []);
}

export function useOffProducts(): OffProductRow[] | undefined {
  return useLiveQuery(() => db.offProducts.orderBy('fetchedAt').reverse().toArray(), []);
}

export function useOffProduct(barcode: string | null): OffProductRow | null | undefined {
  return useLiveQuery(async () => (barcode ? ((await db.offProducts.get(barcode)) ?? null) : null), [barcode]);
}

export function useSettings(): AppSettings | undefined {
  return useLiveQuery(async () => ({ ...DEFAULT_SETTINGS, ...((await db.meta.get('settings'))?.value as Partial<AppSettings> | undefined) }), []);
}

export type UsavState = { status: 'loading' } | { status: 'error'; message: string; retry: () => void } | { status: 'ready'; data: UsavData };

export function useUsav(): UsavState {
  const [state, setState] = useState<UsavState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadUsav().then(
      (data) => {
        if (!cancelled) setState({ status: 'ready', data });
      },
      (error: unknown) => {
        if (!cancelled)
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : 'Errore sconosciuto',
            retry: () => {
              setState({ status: 'loading' });
              setAttempt((n) => n + 1);
            },
          });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  return state;
}

export interface FoodCatalog {
  usav: UsavState;
  index: FoodIndex | null;
  /** Tutti gli alimenti per riferimento ("fonte:id"). */
  byRef: Map<string, Food>;
}

/** Catalogo unificato: alimenti personali, prodotti Open Food Facts salvati e banca dati svizzera (poi ricette). */
export function useFoodCatalog(): FoodCatalog {
  const usav = useUsav();
  const custom = useCustomFoods();
  const off = useOffProducts();
  const usavFoods = usav.status === 'ready' ? usav.data.foods : null;
  return useMemo(() => {
    const customFoods = (custom ?? []).map(customFoodToFood);
    const offFoods = (off ?? []).map(offRowToFood);
    const all = [...customFoods, ...offFoods, ...(usavFoods ?? [])];
    return {
      usav,
      index: usavFoods ? createFoodIndex(all) : null,
      byRef: new Map(all.map((f) => [f.ref, f])),
    };
  }, [usav, usavFoods, custom, off]);
}
