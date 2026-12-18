import { describe, expect, it } from 'vitest';
import { parseLocalDate as d } from './dates';
import { planForDate, targetsForDate, type GoalPlan } from './goals';

function plan(id: string, startDate: string, kcal: number, extra: Partial<GoalPlan> = {}): GoalPlan {
  return {
    id,
    startDate: d(startDate),
    createdAt: `${startDate}T08:00:00.000Z`,
    targets: { kcal, protein: 100, carbs: 250, fat: 70, fiber: 25, waterMl: 2000 },
    weekdays: {},
    origin: 'manuale',
    ...extra,
  };
}

describe('storico degli obiettivi', () => {
  const plans = [plan('a', '2026-01-01', 2200), plan('b', '2026-03-01', 2000), plan('c', '2026-06-01', 1900)];

  it('ogni giorno usa il piano in vigore quel giorno', () => {
    expect(planForDate(plans, d('2025-12-31'))).toBeNull();
    expect(planForDate(plans, d('2026-01-01'))?.id).toBe('a');
    expect(planForDate(plans, d('2026-02-28'))?.id).toBe('a');
    expect(planForDate(plans, d('2026-03-01'))?.id).toBe('b');
    expect(planForDate(plans, d('2026-12-18'))?.id).toBe('c');
  });

  it('aggiungere un piano nuovo non cambia i giorni passati', () => {
    const before = targetsForDate(plans, d('2026-04-10'));
    const after = targetsForDate([...plans, plan('d', '2026-12-18', 1700)], d('2026-04-10'));
    expect(after).toEqual(before);
    expect(targetsForDate([...plans, plan('d', '2026-12-18', 1700)], d('2026-12-18'))?.kcal).toBe(1700);
  });

  it('a parità di data vince il piano creato per ultimo', () => {
    const later = { ...plan('e', '2026-06-01', 1800), createdAt: '2026-06-01T20:00:00.000Z' };
    expect(planForDate([...plans, later], d('2026-06-02'))?.id).toBe('e');
  });

  it('applica i valori del giorno della settimana', () => {
    const weekend = plan('w', '2026-01-01', 2000, { weekdays: { 5: { kcal: 2400, carbs: 300 }, 6: { kcal: 2400 } } });
    expect(targetsForDate([weekend], d('2026-12-18'))?.kcal).toBe(2000); // venerdì
    expect(targetsForDate([weekend], d('2026-12-19'))).toMatchObject({ kcal: 2400, carbs: 300, protein: 100 }); // sabato
    expect(targetsForDate([weekend], d('2026-12-20'))).toMatchObject({ kcal: 2400, carbs: 250 }); // domenica
  });
});
