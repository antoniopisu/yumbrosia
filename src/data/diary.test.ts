import { beforeEach, describe, expect, it } from 'vitest';
import { parseLocalDate as d } from '../domain/dates';
import { entryNutrients, totalsOf } from '../domain/diary';
import type { Food } from '../domain/foods';
import { emptyNutrients } from '../domain/nutrients';
import { customFoodToFood, deleteCustomFood, saveCustomFood } from './customFoods';
import { db } from './db';
import { addFoodEntry, addQuickEntry, copyEntries, deleteEntry, entriesForDate, restoreEntries, updateEntry } from './diary';
import { saveGoalPlan } from './profile';
import { toggleFavorite } from './usage';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

const today = d('2026-12-18');

async function yogurt(): Promise<Food> {
  const row = await saveCustomFood({
    name: 'Yogurt greco',
    basis: { unit: 'g', amount: 100 },
    nutrients: { ...emptyNutrients(), kcal: 97, protein: 9, carbs: 4, fat: 5 },
    portions: [{ label: 'vasetto', amount: 170 }],
    density: null,
  });
  return customFoodToFood(row);
}

describe('diario', () => {
  it('salva una copia dei valori: correggere l’alimento non cambia lo storico', async () => {
    const food = await yogurt();
    const entry = await addFoodEntry({ date: today, mealId: 'colazione', food, quantity: { amount: 1, unit: 'porzione', portion: { label: 'vasetto', amount: 170 } } });
    const id = food.ref.split(':')[1] ?? '';
    const row = await db.customFoods.get(id);
    await saveCustomFood({ ...row!, nutrients: { ...row!.nutrients, kcal: 500 } }, id);

    const stored = (await entriesForDate(today))[0];
    expect(stored?.id).toBe(entry.id);
    expect(entryNutrients(stored!).kcal).toBeCloseTo(164.9);

    await deleteCustomFood(id);
    expect(entryNutrients((await entriesForDate(today))[0]!).kcal).toBeCloseTo(164.9);
  });

  it('aggiunta rapida con macronutrienti non indicati: restano null', async () => {
    await addQuickEntry({ date: today, mealId: 'spuntini', label: 'Caffè al bar', nutrients: { ...emptyNutrients(), kcal: 80 } });
    const totals = totalsOf(await entriesForDate(today));
    expect(totals.kcal.value).toBe(80);
    expect(totals.protein).toEqual({ value: 0, incomplete: true, unknown: true });
  });

  it('modifica quantità e pasto', async () => {
    const food = await yogurt();
    const entry = await addFoodEntry({ date: today, mealId: 'colazione', food, quantity: { amount: 100, unit: 'g' } });
    await updateEntry(entry.id, { quantity: { amount: 250, unit: 'g' }, mealId: 'spuntini', note: 'dopo la palestra' });
    const stored = await db.diaryEntries.get(entry.id);
    expect(stored?.mealId).toBe('spuntini');
    expect(stored?.note).toBe('dopo la palestra');
    expect(entryNutrients(stored!).kcal).toBeCloseTo(242.5);
  });

  it('eliminazione con annulla', async () => {
    const food = await yogurt();
    const entry = await addFoodEntry({ date: today, mealId: 'pranzo', food, quantity: { amount: 100, unit: 'g' } });
    const removed = await deleteEntry(entry.id);
    expect(await entriesForDate(today)).toHaveLength(0);
    await restoreEntries([removed!]);
    expect(await entriesForDate(today)).toEqual([entry]);
  });

  it('copia un pasto in un altro giorno, accodandolo', async () => {
    const food = await yogurt();
    await addFoodEntry({ date: today, mealId: 'colazione', food, quantity: { amount: 100, unit: 'g' } });
    await addFoodEntry({ date: today, mealId: 'colazione', food, quantity: { amount: 50, unit: 'g' } });
    const tomorrow = d('2026-12-19');
    await addQuickEntry({ date: tomorrow, mealId: 'pranzo', label: 'x', nutrients: { ...emptyNutrients(), kcal: 10 } });

    const source = await entriesForDate(today);
    const copies = await copyEntries(source, { date: tomorrow, mealId: 'pranzo' });
    expect(copies.map((c) => c.order)).toEqual([1, 2]);
    expect(copies.every((c) => c.date === tomorrow && c.mealId === 'pranzo')).toBe(true);
    expect(new Set([...source, ...copies].map((e) => e.id)).size).toBe(4);
    expect(await entriesForDate(today)).toHaveLength(2);
    expect(await entriesForDate(tomorrow)).toHaveLength(3);
  });

  it('usare un alimento lo rende recente e frequente; i preferiti si attivano e disattivano', async () => {
    const food = await yogurt();
    await addFoodEntry({ date: today, mealId: 'pranzo', food, quantity: { amount: 100, unit: 'g' } });
    await addFoodEntry({ date: today, mealId: 'cena', food, quantity: { amount: 100, unit: 'g' } });
    expect((await db.foodUsage.get(food.ref))?.count).toBe(2);
    expect(await toggleFavorite(food.ref)).toBe(true);
    expect(await toggleFavorite(food.ref)).toBe(false);
    expect((await db.foodUsage.get(food.ref))?.count).toBe(2);
  });
});

describe('obiettivi', () => {
  it('un nuovo piano nello stesso giorno sostituisce quello precedente', async () => {
    const targets = { kcal: 2000, protein: 100, carbs: 250, fat: 70, fiber: 25, waterMl: 2000 };
    const first = await saveGoalPlan({ startDate: today, targets, weekdays: {}, origin: 'calcolato' });
    const second = await saveGoalPlan({ startDate: today, targets: { ...targets, kcal: 1900 }, weekdays: {}, origin: 'manuale' });
    expect(second.id).toBe(first.id);
    const all = await db.goalPlans.toArray();
    expect(all).toHaveLength(1);
    expect(all[0]?.targets.kcal).toBe(1900);
    await saveGoalPlan({ startDate: d('2027-01-01'), targets, weekdays: {}, origin: 'manuale' });
    expect(await db.goalPlans.count()).toBe(2);
  });
});
