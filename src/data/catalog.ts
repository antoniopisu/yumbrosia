/**
 * Catalogo degli alimenti per la ricerca: banca dati svizzera (validata con Zod), alimenti personali,
 * prodotti Open Food Facts salvati e ricette, indicizzati con MiniSearch.
 * Modulo separato da hooks.ts: lo importano solo le schermate caricate in modo pigro (Aggiungi, ricette…),
 * così Zod e MiniSearch non pesano sull'avvio dell'app.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Food } from '../domain/foods';
import { recipeToFood } from '../domain/recipes';
import { createFoodIndex, type FoodIndex } from '../services/search/foodSearch';
import { customFoodToFood } from './customFoods';
import { useCustomFoods, useOffProducts, useRecipes } from './hooks';
import { offRowToFood } from './offFood';
import { loadUsav, type UsavData } from './usav/load';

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
  const recipes = useRecipes();
  const usavFoods = usav.status === 'ready' ? usav.data.foods : null;
  return useMemo(() => {
    const customFoods = (custom ?? []).map(customFoodToFood);
    const offFoods = (off ?? []).map(offRowToFood);
    const recipeFoods = (recipes ?? []).filter((r) => r.ingredients.length > 0).map(recipeToFood);
    const all = [...recipeFoods, ...customFoods, ...offFoods, ...(usavFoods ?? [])];
    return {
      usav,
      index: usavFoods ? createFoodIndex(all) : null,
      byRef: new Map(all.map((f) => [f.ref, f])),
    };
  }, [usav, usavFoods, custom, off, recipes]);
}
