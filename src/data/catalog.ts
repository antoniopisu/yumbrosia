/**
 * Catalogo degli alimenti per la ricerca: banca dati svizzera (validata con Zod), alimenti personali,
 * prodotti Open Food Facts salvati e ricette, indicizzati con MiniSearch.
 * Modulo separato da hooks.ts: lo importano solo le schermate caricate in modo pigro (Aggiungi, ricette…),
 * così Zod e MiniSearch non pesano sull'avvio dell'app.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Food } from '../domain/foods';
import { recipeToFood, type Recipe } from '../domain/recipes';
import { createFoodIndex, type FoodIndex } from '../services/search/foodSearch';
import { customFoodToFood } from './customFoods';
import { queryCustomFoods, queryOffProducts, queryRecipes, useCustomFoods, useOffProducts, useRecipes } from './hooks';
import { offRowToFood } from './offFood';
import type { CustomFood, OffProductRow } from './types';
import { loadUsav, peekUsav, type UsavData } from './usav/load';

export type UsavState = { status: 'loading' } | { status: 'error'; message: string; retry: () => void } | { status: 'ready'; data: UsavData };

export function useUsav(): UsavState {
  // Già caricata in questa sessione: pronta dal primo disegno, senza passare da "caricamento".
  const [state, setState] = useState<UsavState>(() => {
    const data = peekUsav();
    return data ? { status: 'ready', data } : { status: 'loading' };
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadUsav().then(
      (data) => {
        // Già pronta dal primo disegno: stesso stato, nessun disegno in più.
        if (!cancelled) setState((prev) => (prev.status === 'ready' && prev.data === data ? prev : { status: 'ready', data }));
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

interface BuiltCatalog {
  key: string;
  usav: UsavData;
  index: FoodIndex;
  byRef: Map<string, Food>;
}

/**
 * Ultimo catalogo costruito. L'indice di 1.200 alimenti si ricostruisce solo quando cambiano i dati
 * (un alimento personale, un prodotto o una ricetta), non a ogni apertura di Aggiungi.
 */
let built: BuiltCatalog | null = null;

/** Impronta dei dati che entrano nell'indice: uguale = stesso indice. */
export function catalogKey(custom: readonly CustomFood[], off: readonly OffProductRow[], recipes: readonly Recipe[]): string {
  return [
    custom.map((f) => `${f.id}@${f.updatedAt}`).join(','),
    off.map((r) => `${r.barcode}@${r.fetchedAt}@${r.overrides?.updatedAt ?? ''}`).join(','),
    recipes.map((r) => `${r.id}@${r.updatedAt}`).join(','),
  ].join('|');
}

function buildCatalog(usav: UsavData, custom: readonly CustomFood[], off: readonly OffProductRow[], recipes: readonly Recipe[]): BuiltCatalog {
  const key = catalogKey(custom, off, recipes);
  if (built?.key === key && built.usav === usav) return built;
  const recipeFoods = recipes.filter((r) => r.ingredients.length > 0).map(recipeToFood);
  const all = [...recipeFoods, ...custom.map(customFoodToFood), ...off.map(offRowToFood), ...usav.foods];
  built = { key, usav, index: createFoodIndex(all), byRef: new Map(all.map((f) => [f.ref, f])) };
  return built;
}

/** In sottofondo dopo l'avvio: banca dati e indice pronti prima della prima ricerca. */
export async function warmFoodCatalog(): Promise<void> {
  const [usav, custom, off, recipes] = await Promise.all([loadUsav(), queryCustomFoods(), queryOffProducts(), queryRecipes()]);
  buildCatalog(usav, custom, off, recipes);
}

const NO_FOODS = new Map<string, Food>();

/** Catalogo unificato: ricette, alimenti personali, prodotti Open Food Facts salvati e banca dati svizzera. */
export function useFoodCatalog(): FoodCatalog {
  const usav = useUsav();
  const custom = useCustomFoods();
  const off = useOffProducts();
  const recipes = useRecipes();
  const usavData = usav.status === 'ready' ? usav.data : null;
  return useMemo(() => {
    if (!usavData || !custom || !off || !recipes) {
      // Mentre i dati arrivano dal database (pochi millisecondi) vale l'ultimo catalogo: niente elenco che sparisce.
      return { usav, index: built?.index ?? null, byRef: built?.byRef ?? NO_FOODS };
    }
    const catalog = buildCatalog(usavData, custom, off, recipes);
    return { usav, index: catalog.index, byRef: catalog.byRef };
  }, [usav, usavData, custom, off, recipes]);
}
