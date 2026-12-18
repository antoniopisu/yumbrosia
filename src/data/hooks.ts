import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import type { LocalDate } from '../domain/dates';
import type { Food } from '../domain/foods';
import { createFoodIndex, type FoodIndex } from '../services/search/foodSearch';
import { customFoodToFood } from './customFoods';
import { db } from './db';
import { entriesForDate } from './diary';
import type { CustomFood, DiaryEntry, FoodUsage, GoalPlan, MealSlot, Profile, WeightGoal } from './types';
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

/** Catalogo unificato: banca dati svizzera + alimenti personali (poi prodotti e ricette). */
export function useFoodCatalog(): FoodCatalog {
  const usav = useUsav();
  const custom = useCustomFoods();
  const usavFoods = usav.status === 'ready' ? usav.data.foods : null;
  return useMemo(() => {
    const customFoods = (custom ?? []).map(customFoodToFood);
    const all = [...customFoods, ...(usavFoods ?? [])];
    return {
      usav,
      index: usavFoods ? createFoodIndex(all) : null,
      byRef: new Map(all.map((f) => [f.ref, f])),
    };
  }, [usav, usavFoods, custom]);
}
