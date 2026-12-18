import { describe, expect, it } from 'vitest';
import { addDays, parseLocalDate as d } from './dates';
import {
  ageOn,
  bmrFormulaText,
  bmrMifflin,
  earliestSafeTargetDate,
  macrosFor,
  manualGoalWarnings,
  planWeightGoal,
  proposeGoals,
  tdee,
} from './energy';

describe('età', () => {
  it('conta gli anni compiuti', () => {
    expect(ageOn(d('1990-06-15'), d('2026-06-14'))).toBe(35);
    expect(ageOn(d('1990-06-15'), d('2026-06-15'))).toBe(36);
    expect(ageOn(d('2008-12-19'), d('2026-12-18'))).toBe(17);
  });
});

describe('Mifflin-St Jeor', () => {
  it('uomo: 10 × peso + 6,25 × altezza − 5 × età + 5', () => {
    expect(bmrMifflin({ weightKg: 80, heightCm: 180, age: 30, sex: 'maschile' })).toBe(800 + 1125 - 150 + 5);
  });

  it('donna: … − 161', () => {
    expect(bmrMifflin({ weightKg: 60, heightCm: 165, age: 40, sex: 'femminile' })).toBe(600 + 1031.25 - 200 - 161);
  });

  it('mostra la formula con i numeri', () => {
    expect(bmrFormulaText({ weightKg: 72.5, heightCm: 170, age: 35, sex: 'femminile' }, (n) => String(n).replace('.', ','))).toBe(
      '10 × 72,5 + 6,25 × 170 − 5 × 35 − 161',
    );
  });

  it('applica il fattore di attività', () => {
    expect(tdee(1500, 'moderato')).toBeCloseTo(2325);
  });
});

describe('obiettivi proposti', () => {
  const base = { weightKg: 80, heightCm: 180, age: 30, sex: 'maschile' as const, activity: 'moderato' as const };

  it('mantenimento = fabbisogno stimato', () => {
    const p = proposeGoals({ ...base, direction: 'mantenere' });
    expect(p?.kcal).toBe(Math.round(1780 * 1.55));
    expect(p?.weeklyChangeKg).toBe(0);
  });

  it('calo moderato (0,5% a settimana), mai sotto il metabolismo basale', () => {
    const p = proposeGoals({ ...base, direction: 'perdere' });
    expect(p).not.toBeNull();
    expect(p?.weeklyChangeKg).toBeCloseTo(-0.4);
    expect(p?.kcal).toBe(Math.round(1780 * 1.55 - (0.4 * 7700) / 7));
    expect((p?.kcal ?? 0) >= (p?.bmr ?? Infinity)).toBe(true);
  });

  it('se il deficit scenderebbe sotto il metabolismo basale, si ferma lì', () => {
    const p = proposeGoals({ weightKg: 140, heightCm: 160, age: 60, sex: 'femminile', activity: 'sedentario', direction: 'perdere' });
    expect(p?.clampedToBmr).toBe(true);
    expect(p?.kcal).toBe(Math.round(p?.bmr ?? 0));
  });

  it('il calo proposto non supera mai l’1% del peso a settimana', () => {
    for (const weightKg of [45, 60, 90, 150]) {
      const p = proposeGoals({ ...base, weightKg, direction: 'perdere' });
      expect(Math.abs(p?.weeklyChangeKg ?? 0)).toBeLessThanOrEqual(weightKg * 0.01);
    }
  });

  it('minorenni: nessuna proposta automatica', () => {
    expect(proposeGoals({ ...base, age: 17, direction: 'mantenere' })).toBeNull();
  });

  it('macro entro gli intervalli EFSA e proteine almeno 0,83 g/kg', () => {
    const m = macrosFor(2000, 70);
    expect((m.fat * 9) / 2000).toBeCloseTo(0.3, 1);
    expect((m.carbs * 4) / 2000).toBeGreaterThanOrEqual(0.45);
    expect(m.protein).toBe(100);
    const low = macrosFor(1300, 120);
    expect(low.protein).toBeGreaterThanOrEqual(Math.floor(0.83 * 120));
  });

  it('avvisa se un obiettivo manuale è sotto il metabolismo basale', () => {
    expect(manualGoalWarnings(1200, 1500)).toHaveLength(1);
    expect(manualGoalWarnings(1800, 1500)).toHaveLength(0);
  });
});

describe('obiettivo di peso', () => {
  it('traguardi ogni 4 settimane e ritmo settimanale', () => {
    const plan = planWeightGoal(
      { startDate: d('2027-01-04'), startWeightKg: 80, targetWeightKg: 74, targetDate: d('2027-04-26') },
      addDays,
    );
    expect(plan?.weeks).toBe(16);
    expect(plan?.weeklyChangeKg).toBeCloseTo(-0.375);
    expect(plan?.tooFast).toBe(false);
    expect(plan?.milestones.map((m) => m.date)).toEqual(['2027-02-01', '2027-03-01', '2027-03-29', '2027-04-26']);
    expect(plan?.milestones[0]?.weightKg).toBeCloseTo(78.5);
  });

  it('segnala un calo oltre l’1% a settimana e propone una data sicura', () => {
    const plan = planWeightGoal({ startDate: d('2027-01-04'), startWeightKg: 80, targetWeightKg: 70, targetDate: d('2027-02-01') }, addDays);
    expect(plan?.tooFast).toBe(true);
    expect(earliestSafeTargetDate(d('2027-01-04'), 80, 70, addDays)).toBe('2027-04-02'); // 10 kg a 0,8 kg/settimana = 88 giorni
  });

  it('date non valide', () => {
    expect(planWeightGoal({ startDate: d('2027-01-04'), startWeightKg: 80, targetWeightKg: 70, targetDate: d('2027-01-04') }, addDays)).toBeNull();
  });
});
