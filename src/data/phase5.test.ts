import { beforeEach, describe, expect, it } from 'vitest';
import { parseLocalDate as d } from '../domain/dates';
import { entryNutrients } from '../domain/diary';
import { emptyNutrients } from '../domain/nutrients';
import { recipeToFood } from '../domain/recipes';
import { applyBackup, createBackup } from './backup/backup';
import { db } from './db';
import { addFoodEntry, addQuickEntry, entriesForDate } from './diary';
import {
  addSavedMealToDiary,
  addWater,
  deleteRecipe,
  removeLastWater,
  saveActivity,
  saveMeal,
  saveMeasurements,
  saveRecipe,
  saveWeight,
} from './phase5';
import { DEFAULT_MEAL_SLOTS } from './types';

const day = d('2026-12-18');

beforeEach(async () => {
  if (!db.isOpen()) await db.open();
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.mealSlots.bulkAdd([...DEFAULT_MEAL_SLOTS]);
});

const riso = {
  ref: 'usav:riso',
  source: 'usav' as const,
  name: 'Riso di prova, crudo',
  basis: { unit: 'g' as const, amount: 100 },
  nutrients: { ...emptyNutrients(), kcal: 350, protein: 7, carbs: 78, fat: 1 },
  density: null,
  portions: [],
};

describe('ricette, pasti salvati e progressi', () => {
  it('la ricetta nel diario conserva i valori anche se poi cambia o viene eliminata', async () => {
    const recipe = await saveRecipe({
      name: 'Riso in bianco',
      ingredients: [{ id: 'a', food: riso, quantity: { amount: 200, unit: 'g' }, state: 'crudo' }],
      servings: 2,
      cookedWeightG: 500,
    });
    const food = recipeToFood(recipe);
    const entry = await addFoodEntry({ date: day, mealId: 'pranzo', food, quantity: { amount: 250, unit: 'g' } });
    expect(entryNutrients(entry).kcal).toBeCloseTo(350); // metà ricetta = 700/2

    await saveRecipe({ ...recipe, servings: 4, ingredients: [{ ...recipe.ingredients[0]!, quantity: { amount: 400, unit: 'g' } }] }, recipe.id);
    await deleteRecipe(recipe.id);
    const [stored] = await entriesForDate(day);
    expect(entryNutrients(stored!).kcal).toBeCloseTo(350);
  });

  it('pasto salvato: si riaggiunge in un altro giorno con gli stessi valori', async () => {
    await addFoodEntry({ date: day, mealId: 'colazione', food: riso, quantity: { amount: 50, unit: 'g' } });
    await addQuickEntry({ date: day, mealId: 'colazione', label: 'Caffè', nutrients: { ...emptyNutrients(), kcal: 20 } });
    const meal = await saveMeal('  Colazione tipo ', await entriesForDate(day));
    expect(meal.name).toBe('Colazione tipo');
    expect(meal.items.map((i) => i.kind)).toEqual(['food', 'quick']);

    const tomorrow = d('2026-12-19');
    const added = await addSavedMealToDiary(meal, { date: tomorrow, mealId: 'spuntini' });
    expect(added).toHaveLength(2);
    const entries = await entriesForDate(tomorrow);
    expect(entries.map((e) => e.mealId)).toEqual(['spuntini', 'spuntini']);
    expect(entries.reduce((t, e) => t + (entryNutrients(e).kcal ?? 0), 0)).toBeCloseTo(175 + 20);
  });

  it('una pesata al giorno, misure per tipo, acqua con annulla', async () => {
    await saveWeight(day, 80.4);
    await saveWeight(day, 80.2);
    expect(await db.weights.toArray()).toMatchObject([{ id: '2026-12-18', kg: 80.2 }]);

    await saveMeasurements(day, { vita: 88, fianchi: 100 });
    await saveMeasurements(day, { vita: 87.5, fianchi: null });
    expect((await db.measurements.toArray()).map((m) => [m.id, m.cm])).toEqual([['vita:2026-12-18', 87.5]]);

    await addWater(day, 250);
    await addWater(day, 500);
    expect((await removeLastWater(day))?.ml).toBe(500);
    expect((await db.water.toArray()).map((w) => w.ml)).toEqual([250]);
  });

  it('tutto finisce nel backup e torna identico', async () => {
    await saveRecipe({ name: 'R', ingredients: [{ id: 'a', food: riso, quantity: { amount: 100, unit: 'g' }, state: 'crudo' }], servings: 1, cookedWeightG: null });
    await saveMeal('M', [await addQuickEntry({ date: day, mealId: 'cena', label: 'x', nutrients: { ...emptyNutrients(), kcal: 1 } })]);
    await saveWeight(day, 80);
    await saveMeasurements(day, { vita: 90 });
    await addWater(day, 300);
    await saveActivity({ date: day, name: 'Camminata', minutes: 45, kcal: 180 });

    const before = await createBackup();
    for (const t of ['recipes', 'savedMeals', 'weights', 'measurements', 'water', 'activities'] as const) expect(before.data[t]).toHaveLength(1);
    await Promise.all(db.tables.map((t) => t.clear()));
    await applyBackup(before.data, 'replace');
    expect((await createBackup()).data).toEqual(before.data);
  });
});
