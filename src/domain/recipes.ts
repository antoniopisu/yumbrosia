import { formatNumber } from './format';
import { nutrientsFor, toBaseAmount, type Food, type FoodSnapshot, type Quantity } from './foods';
import { emptyNutrients, NUTRIENT_INFO, NUTRIENT_KEYS, scaleNutrients, sumNutrients, type NutrientKey, type NutrientTotals, type Nutrients } from './nutrients';

/**
 * Ricette. Gli ingredienti si pesano di solito CRUDI; il piatto pronto pesa diversamente
 * (l'acqua evapora o viene assorbita). Per questo:
 * - ogni ingrediente dichiara se è crudo o cotto (e la banca dati ha voci distinte, es. "Riso, crudo" / "Riso, cotto");
 * - il peso finale da cotto serve a calcolare i valori per 100 g del piatto pronto;
 * - i valori per porzione = totale ÷ numero di porzioni.
 */
export type CookState = 'crudo' | 'cotto' | 'altro';

export const COOK_STATE_LABEL: Record<CookState, string> = { crudo: 'crudo', cotto: 'cotto', altro: 'non indicato' };

/** Nella banca dati svizzera riso, pasta e legumi non cotti sono "secchi": per una ricetta contano come crudi. */

export interface RecipeIngredient {
  id: string;
  /** Copia dei valori dell'alimento al momento dell'aggiunta. */
  food: FoodSnapshot;
  quantity: Quantity;
  state: CookState;
}

export interface Recipe {
  id: string;
  name: string;
  ingredients: RecipeIngredient[];
  servings: number;
  /** Peso del piatto pronto (g), se pesato. */
  cookedWeightG: number | null;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

const COOKED = /\b(cott[oaie]|bollit[oaie]|less[oaie]|lessat[oaie]|arrost[oaie]?|grigliat[oaie]|fritt[oaie]|stufat[oaie]|al vapore|al forno|saltat[oaie]|brasat[oaie]|preparat[oaie]|in scatola|sgocciolat[oaie])\b/i;
const RAW = /\b(crud[oaie]|secc(?:o|a|hi|he)|essiccat[oaie])\b/i;

/** Stato suggerito dal nome dell'alimento (la banca dati svizzera lo scrive quasi sempre). */
export function detectCookState(name: string): CookState {
  if (RAW.test(name)) return 'crudo';
  if (COOKED.test(name)) return 'cotto';
  return 'altro';
}

export function ingredientNutrients(ingredient: RecipeIngredient): Nutrients {
  return nutrientsFor(ingredient.food, ingredient.quantity);
}

/** Peso dell'ingrediente in grammi, se si può sapere (g, oppure ml con densità nota). */
export function ingredientGrams(ingredient: RecipeIngredient): number | null {
  const base = toBaseAmount(ingredient.food, ingredient.quantity);
  if (base === null) return null;
  if (ingredient.food.basis.unit === 'g') return base;
  if (ingredient.food.basis.unit === 'ml' && ingredient.food.density) return base * ingredient.food.density;
  return null;
}

/** Totale → valori: un nutriente mancante in qualche ingrediente resta mancante (mai sottostimato in silenzio). */
function totalsToNutrients(totals: NutrientTotals): Nutrients {
  const out = emptyNutrients();
  for (const key of NUTRIENT_KEYS) {
    const t = totals[key];
    out[key] = t.incomplete || t.unknown ? null : t.value;
  }
  return out;
}

export interface RecipeSummary {
  totals: NutrientTotals;
  /** Valori dell'intera ricetta (null dove manca il dato di almeno un ingrediente). */
  total: Nutrients;
  perPortion: Nutrients;
  /** Per 100 g del piatto pronto, solo se c'è il peso da cotto. */
  per100g: Nutrients | null;
  portionWeightG: number | null;
  /** Somma dei pesi degli ingredienti (null se qualcuno non è convertibile in grammi). */
  ingredientsWeightG: number | null;
  /** Per ogni nutriente mancante, gli ingredienti che non lo hanno. */
  missing: { key: NutrientKey; ingredients: string[] }[];
  mixedStates: boolean;
}

export function summarizeRecipe(recipe: Pick<Recipe, 'ingredients' | 'servings' | 'cookedWeightG'>): RecipeSummary {
  const list = recipe.ingredients.map(ingredientNutrients);
  const totals = sumNutrients(list);
  const total = recipe.ingredients.length > 0 ? totalsToNutrients(totals) : emptyNutrients();
  const servings = recipe.servings > 0 ? recipe.servings : 1;
  const cooked = recipe.cookedWeightG !== null && recipe.cookedWeightG > 0 ? recipe.cookedWeightG : null;
  const grams = recipe.ingredients.map(ingredientGrams);
  const missing = NUTRIENT_KEYS.map((key) => ({
    key,
    ingredients: recipe.ingredients.filter((_, i) => list[i]?.[key] === null).map((ing) => ing.food.name),
  })).filter((m) => m.ingredients.length > 0);
  const states = new Set(recipe.ingredients.map((i) => i.state).filter((s) => s !== 'altro'));
  return {
    totals,
    total,
    perPortion: scaleNutrients(total, 1 / servings),
    per100g: cooked ? scaleNutrients(total, 100 / cooked) : null,
    portionWeightG: cooked ? cooked / servings : null,
    ingredientsWeightG: grams.length > 0 && grams.every((g) => g !== null) ? grams.reduce((a, g) => a + g, 0) : null,
    missing,
    mixedStates: states.size > 1,
  };
}

/**
 * La ricetta come alimento: con il peso da cotto, valori per 100 g e porzione in grammi;
 * senza, valori per porzione.
 */
export function recipeToFood(recipe: Recipe): Food {
  const s = summarizeRecipe(recipe);
  const base = {
    ref: `recipe:${recipe.id}`,
    source: 'recipe' as const,
    name: recipe.name,
    density: null,
    sourceVersion: `del ${recipe.updatedAt.slice(0, 10).split('-').reverse().join('/')}`,
  };
  if (s.per100g && s.portionWeightG !== null) {
    return {
      ...base,
      basis: { unit: 'g', amount: 100 },
      nutrients: s.per100g,
      portions: [{ label: 'porzione', amount: s.portionWeightG }],
    };
  }
  return { ...base, basis: { unit: 'porzione', amount: 1 }, nutrients: s.perPortion, portions: [] };
}

/** Testo breve dei dati mancanti, per l'avviso nell'editor. */
export function describeMissing(missing: RecipeSummary['missing']): string {
  return missing.map((m) => `${NUTRIENT_INFO[m.key].label.toLowerCase()} (${m.ingredients.join(', ')})`).join('; ');
}

export function describeWeight(grams: number | null): string {
  return grams === null ? '—' : `${formatNumber(grams, 0)} g`;
}
