import { describe, expect, it } from 'vitest';
import { parseLocalDate as d } from './dates';
import type { FoodSnapshot } from './foods';
import { emptyNutrients, type Nutrients } from './nutrients';
import { kcalBudget, movingAverage, weightTrend } from './progress';
import { detectCookState, recipeToFood, summarizeRecipe, type Recipe, type RecipeIngredient } from './recipes';
import { nutrientsFor } from './foods';

function food(name: string, n: Partial<Nutrients>, extra: Partial<FoodSnapshot> = {}): FoodSnapshot {
  return { ref: `usav:${name}`, source: 'usav', name, basis: { unit: 'g', amount: 100 }, nutrients: { ...emptyNutrients(), ...n }, density: null, portions: [], ...extra };
}

// Valori di prova (non presi da nessuna fonte): servono solo a verificare i calcoli.
const pasta = food('Pasta di prova, cruda', { kcal: 350, protein: 12, carbs: 70, fat: 1.5, fiber: 3, sugars: 3, satFat: 0.3, salt: 0 });
const sugo = food('Sugo di prova, preparato', { kcal: 50, protein: 1.5, carbs: 7, fat: 2, fiber: 1.5, sugars: 5, satFat: 0.3, salt: 0.8 });
const olio = food('Olio di prova', { kcal: 900, protein: 0, carbs: 0, fat: 100, fiber: 0, sugars: 0, satFat: 14, salt: 0 }, { basis: { unit: 'ml', amount: 100 }, density: 0.92 });

function ing(f: FoodSnapshot, amount: number, unit: 'g' | 'ml' = 'g'): RecipeIngredient {
  return { id: f.name, food: f, quantity: { amount, unit }, state: detectCookState(f.name) };
}

const recipe: Recipe = {
  id: 'r1',
  name: 'Pasta al sugo',
  ingredients: [ing(pasta, 320), ing(sugo, 400), ing(olio, 20, 'ml')],
  servings: 4,
  cookedWeightG: 1100,
  createdAt: '2026-12-18T10:00:00.000Z',
  updatedAt: '2026-12-18T10:00:00.000Z',
};

describe('ricette', () => {
  it('riconosce crudo e cotto dal nome', () => {
    expect(detectCookState('Riso, crudo')).toBe('crudo');
    expect(detectCookState('Riso, cotto')).toBe('cotto');
    expect(detectCookState('Zucchine, al vapore (senza aggiunta di sale)')).toBe('cotto');
    expect(detectCookState('Ceci, in scatola, sgocciolati')).toBe('cotto');
    expect(detectCookState('Olio d’oliva')).toBe('altro');
    expect(detectCookState('Crudo di Parma')).toBe('crudo');
    expect(detectCookState('Riso tipo parboiled, secco')).toBe('crudo');
    expect(detectCookState('Lenticchie, secche')).toBe('crudo');
    expect(detectCookState('Riso tipo parboiled, bollito in acqua salata (sale non iodato)')).toBe('cotto');
  });

  it('totali, valori per porzione e per 100 g del piatto pronto', () => {
    const s = summarizeRecipe(recipe);
    const total = 350 * 3.2 + 50 * 4 + 900 * 0.2; // 1120 + 200 + 180 kcal
    expect(s.total.kcal).toBeCloseTo(total);
    expect(s.perPortion.kcal).toBeCloseTo(total / 4);
    expect(s.per100g?.kcal).toBeCloseTo((total / 1100) * 100);
    expect(s.portionWeightG).toBe(275);
    expect(s.ingredientsWeightG).toBeCloseTo(320 + 400 + 20 * 0.92);
    expect(s.mixedStates).toBe(true);
  });

  it('come alimento: 100 g del cotto e una porzione da 275 g', () => {
    const f = recipeToFood(recipe);
    expect(f.basis).toEqual({ unit: 'g', amount: 100 });
    expect(f.portions).toEqual([{ label: 'porzione', amount: 275 }]);
    const oneServing = nutrientsFor(f, { amount: 1, unit: 'porzione', portion: { label: 'porzione', amount: 275 } });
    expect(oneServing.kcal).toBeCloseTo(summarizeRecipe(recipe).perPortion.kcal ?? 0);
  });

  it('senza peso da cotto: valori per porzione', () => {
    const f = recipeToFood({ ...recipe, cookedWeightG: null });
    expect(f.basis).toEqual({ unit: 'porzione', amount: 1 });
    expect(nutrientsFor(f, { amount: 2, unit: 'porzione' }).kcal).toBeCloseTo(((350 * 3.2 + 200 + 180) / 4) * 2);
  });

  it('un dato mancante in un ingrediente resta mancante nella ricetta', () => {
    const senzaFibre = food('Formaggio di prova', { kcal: 400, protein: 25, carbs: 0, fat: 33 });
    const s = summarizeRecipe({ ...recipe, ingredients: [...recipe.ingredients, ing(senzaFibre, 50)] });
    expect(s.total.fiber).toBeNull();
    expect(s.totals.fiber.incomplete).toBe(true);
    expect(s.missing.find((m) => m.key === 'fiber')?.ingredients).toEqual(['Formaggio di prova']);
    expect(s.total.kcal).not.toBeNull();
  });

  it('ricetta vuota', () => {
    const s = summarizeRecipe({ ingredients: [], servings: 2, cookedWeightG: null });
    expect(s.total.kcal).toBeNull();
    expect(s.ingredientsWeightG).toBeNull();
  });
});

describe('peso e budget', () => {
  it('media mobile a 7 giorni di calendario, senza contare i giorni mancanti', () => {
    const points = [
      { date: d('2026-03-25'), value: 80 },
      { date: d('2026-03-27'), value: 79.6 },
      { date: d('2026-03-29'), value: 79.4 }, // cambio dell'ora
      { date: d('2026-04-01'), value: 79 },
      { date: d('2026-04-02'), value: 78.8 },
    ];
    const avg = movingAverage(points);
    expect(avg[2]?.average).toBeCloseTo((80 + 79.6 + 79.4) / 3);
    expect(avg[3]?.count).toBe(3); // 26/3 – 1/4: dentro 27, 29, 1
    expect(avg[4]?.average).toBeCloseTo((79.6 + 79.4 + 79 + 78.8) / 4); // finestra 27/3–2/4: 7 giorni, 4 pesate
    expect(avg[4]?.count).toBe(4);
  });

  it('tendenza: ultimo valore, media e variazione settimanale', () => {
    const points = Array.from({ length: 15 }, (_, i) => ({ date: d(`2026-12-${String(i + 1).padStart(2, '0')}`), value: 80 - i * 0.1 }));
    const t = weightTrend(points);
    expect(t?.latest.value).toBeCloseTo(78.6);
    expect(t?.weeklyChange).toBeCloseTo(-0.7);
    expect(weightTrend([])).toBeNull();
  });

  it('nessuna variazione "in una settimana" se la pesata di confronto è di molte settimane prima', () => {
    const t = weightTrend([
      { date: d('2026-10-01'), value: 84 },
      { date: d('2026-12-01'), value: 80 },
    ]);
    expect(t?.weeklyChange).toBeNull();
    const ok = weightTrend([
      { date: d('2026-11-20'), value: 81 },
      { date: d('2026-12-01'), value: 80 },
    ]);
    expect(ok?.weeklyChange).toBeCloseTo(-1);
  });

  it('le calorie dell’attività entrano nel budget solo se l’opzione è attiva', () => {
    expect(kcalBudget(2000, 300, false)).toBe(2000);
    expect(kcalBudget(2000, 300, true)).toBe(2300);
    expect(kcalBudget(2000, -50, true)).toBe(2000);
  });
});
