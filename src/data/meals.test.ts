import { describe, expect, it } from 'vitest';
import { mealChoices, mealsForDay, UNKNOWN_MEAL_NAME } from './meals';
import { DEFAULT_MEAL_SLOTS, type MealSlot } from './types';

const slots: MealSlot[] = DEFAULT_MEAL_SLOTS.map((s) => (s.id === 'spuntini' ? { ...s, archived: true } : { ...s }));

describe('pasti mostrati', () => {
  it('nasconde i pasti nascosti senza voci', () => {
    expect(mealsForDay(slots, []).map((s) => s.id)).toEqual(['colazione', 'pranzo', 'cena']);
  });

  it('mostra un pasto nascosto se quel giorno ha voci, al suo posto', () => {
    const ids = mealsForDay(slots, [{ mealId: 'spuntini' }, { mealId: 'pranzo' }]).map((s) => s.id);
    expect(ids).toEqual(['colazione', 'pranzo', 'cena', 'spuntini']);
  });

  it('le voci di un pasto sconosciuto finiscono in "Altro pasto", in fondo', () => {
    const list = mealsForDay(slots, [{ mealId: 'merenda-vecchia' }]);
    expect(list.at(-1)).toMatchObject({ id: 'merenda-vecchia', name: UNKNOWN_MEAL_NAME, archived: true });
  });

  it('nei moduli il pasto attuale resta tra le scelte anche se nascosto', () => {
    expect(mealChoices(slots, 'spuntini').map((s) => s.id)).toContain('spuntini');
    expect(mealChoices(slots).map((s) => s.id)).not.toContain('spuntini');
  });
});
