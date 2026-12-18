import MiniSearch from 'minisearch';
import { normalizeText, type Food } from '../../domain/foods';
import type { FoodUsage } from '../../data/types';

/** Parole troppo comuni per aiutare la ricerca. */
const STOPWORDS = new Set(['di', 'del', 'della', 'dei', 'delle', 'al', 'alla', 'allo', 'con', 'e', 'in', 'la', 'il', 'lo', 'le', 'gli', 'per', 'da', 'a', 'p', 'es']);

interface Doc {
  ref: string;
  name: string;
  synonyms: string;
  brand: string;
  category: string;
}

function processTerm(term: string): string | null {
  const t = normalizeText(term);
  return t.length === 0 || STOPWORDS.has(t) ? null : t;
}

function tokenize(text: string): string[] {
  return normalizeText(text).split(' ');
}

export interface FoodIndex {
  search: (query: string, usage: ReadonlyMap<string, FoodUsage>) => Food[];
  size: number;
}

/** Peso dell'uso personale: preferiti, frequenti e recenti salgono. */
export function usageBoost(usage: FoodUsage | undefined, now: number): number {
  if (!usage) return 1;
  let boost = 1;
  if (usage.favorite) boost *= 1.6;
  if (usage.count > 0) boost *= 1 + Math.min(Math.log2(usage.count + 1) * 0.15, 0.6);
  const last = Date.parse(usage.lastUsedAt);
  if (Number.isFinite(last)) {
    const days = (now - last) / 86_400_000;
    if (days < 14) boost *= 1 + 0.3 * (1 - days / 14);
  }
  return boost;
}

/**
 * Indice di ricerca locale: ignora accenti e maiuscole, tollera piccoli errori di battitura,
 * cerca per inizio di parola e privilegia preferiti, recenti e frequenti.
 */
export function createFoodIndex(foods: readonly Food[]): FoodIndex {
  const byRef = new Map(foods.map((f) => [f.ref, f]));
  const index = new MiniSearch<Doc>({
    idField: 'ref',
    fields: ['name', 'synonyms', 'brand', 'category'],
    tokenize,
    processTerm,
    searchOptions: {
      boost: { name: 3, synonyms: 2, brand: 1.5, category: 0.3 },
      prefix: (term) => term.length >= 2,
      fuzzy: (term) => (term.length >= 5 ? 0.2 : term.length >= 4 ? 1 : false),
    },
  });
  index.addAll(
    foods.map((f) => ({
      ref: f.ref,
      name: f.name,
      synonyms: (f.synonyms ?? []).join(' '),
      brand: f.brand ?? '',
      category: (f.category ?? '').replace('/', ' '),
    })),
  );

  return {
    size: foods.length,
    search(query, usage) {
      const q = query.trim();
      if (!q) return [];
      const now = Date.now();
      const normalizedQuery = normalizeText(q);
      const options = {
        boostDocument: (ref: string) => usageBoost(usage.get(ref), now),
      };
      let results = index.search(q, { ...options, combineWith: 'AND' });
      if (results.length === 0) results = index.search(q, { ...options, combineWith: 'OR' });
      return results
        .map((r) => {
          const food = byRef.get(r.id as string);
          if (!food) return null;
          // Un nome che inizia proprio con la ricerca viene prima ("mela" → "Mela, cruda" prima di "Torta di mele").
          const starts = normalizeText(food.name).startsWith(normalizedQuery) ? 1.5 : 1;
          return { food, score: r.score * starts };
        })
        .filter((r): r is { food: Food; score: number } => r !== null)
        .sort((a, b) => b.score - a.score)
        .map((r) => r.food);
    },
  };
}
