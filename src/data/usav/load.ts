import type { Food } from '../../domain/foods';
import { NUTRIENT_KEYS, type Nutrients, type Qualifiers } from '../../domain/nutrients';
import { usavDatasetSchema, type UsavDataset, type UsavFood } from './schema';
// Il file viene emesso come asset con hash e messo in cache dal service worker (funziona offline).
import datasetUrl from './usav-data.json?url';

export function usavFoodToFood(food: UsavFood, version: string): Food {
  const nutrients = {} as Nutrients;
  NUTRIENT_KEYS.forEach((key, i) => {
    nutrients[key] = food.v[i] ?? null;
  });
  const out: Food = {
    ref: `usav:${food.id}`,
    source: 'usav',
    name: food.name,
    category: food.cat,
    basis: { unit: 'g', amount: 100 },
    nutrients,
    density: food.density,
    portions: [],
    sourceVersion: version,
  };
  if (food.syn) out.synonyms = food.syn;
  // Lo schema garantisce il formato: "tr" oppure "<numero".
  if (food.q) out.qualifiers = food.q as Qualifiers;
  return out;
}

export interface UsavData {
  source: UsavDataset['source'];
  foods: Food[];
  byRef: Map<string, Food>;
}

let cache: Promise<UsavData> | null = null;
let ready: UsavData | null = null;

/** La banca dati se è già stata caricata in questa sessione, senza attese; altrimenti null. */
export function peekUsav(): UsavData | null {
  return ready;
}

/** Carica e valida la banca dati svizzera (una sola volta per sessione). */
export function loadUsav(): Promise<UsavData> {
  cache ??= (async () => {
    const response = await fetch(datasetUrl);
    if (!response.ok) throw new Error(`Banca dati non disponibile (HTTP ${response.status})`);
    const dataset = usavDatasetSchema.parse(await response.json());
    const foods = dataset.foods.map((f) => usavFoodToFood(f, dataset.source.version));
    ready = { source: dataset.source, foods, byRef: new Map(foods.map((f) => [f.ref, f])) };
    return ready;
  })().catch((error: unknown) => {
    cache = null;
    throw error;
  });
  return cache;
}
