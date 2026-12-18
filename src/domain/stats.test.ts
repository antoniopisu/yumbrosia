import { describe, expect, it } from 'vitest';
import { estimateTdee, linearRegression, proposeFromEstimate } from './adaptive';
import { addDays, parseLocalDate as d, type LocalDate } from './dates';
import type { DiaryEntry } from './diary';
import type { GoalPlan } from './goals';
import { emptyNutrients } from './nutrients';
import { adherenceCounts, bucketize, buildDayStats, summarizeWeek } from './stats';

function quick(date: LocalDate, kcal: number | null, extra: Partial<Record<'protein' | 'carbs' | 'fat', number>> = {}): DiaryEntry {
  return {
    id: `${date}-${kcal}`,
    date,
    mealId: 'pranzo',
    order: 0,
    createdAt: '',
    updatedAt: '',
    kind: 'quick',
    quick: { label: 'x', nutrients: { ...emptyNutrients(), kcal, ...extra } },
  };
}

const plan: GoalPlan = {
  id: 'p',
  startDate: d('2026-01-01'),
  createdAt: '2026-01-01T00:00:00Z',
  targets: { kcal: 2000, protein: 100, carbs: 250, fat: 70, fiber: 25, waterMl: 2000 },
  weekdays: {},
  origin: 'manuale',
};

describe('statistiche giornaliere', () => {
  const from = d('2026-12-14'); // lunedì
  const to = d('2026-12-20');
  const stats = buildDayStats({
    from,
    to,
    entries: [quick(d('2026-12-14'), 1950, { protein: 90 }), quick(d('2026-12-15'), 1500), quick(d('2026-12-16'), 2500), quick(d('2026-12-17'), null), quick(d('2026-12-18'), 1800)],
    plans: [plan],
    activities: [{ date: d('2026-12-16'), kcal: 400 }],
    partialDates: new Set([d('2026-12-18')]),
    weights: [{ date: d('2026-12-14'), value: 80 }, { date: d('2026-12-20'), value: 79.4 }],
    includeActivity: true,
  });

  it('i giorni senza registrazioni sono vuoti, non zero', () => {
    expect(stats).toHaveLength(7);
    expect(stats[5]).toMatchObject({ status: 'vuoto', kcal: null, adherence: null });
  });

  it('giorni parziali (segnati o con calorie mancanti) esclusi da medie e aderenza', () => {
    expect(stats[3]?.status).toBe('parziale'); // calorie mancanti
    expect(stats[4]?.status).toBe('parziale'); // segnato dall'utente
    expect(stats[4]?.adherence).toBeNull();
  });

  it('aderenza ±10% e attività nell’obiettivo se attiva', () => {
    expect(stats[0]?.adherence).toBe('vicino');
    expect(stats[1]?.adherence).toBe('sotto');
    expect(stats[2]?.target).toBe(2400);
    expect(stats[2]?.adherence).toBe('vicino'); // 2500 su 2400
    expect(adherenceCounts(stats)).toEqual({ sotto: 1, vicino: 2, sopra: 0, total: 3, vuoti: 2, parziali: 2 });
  });

  it('medie settimanali solo sui giorni registrati', () => {
    const [week] = bucketize(stats, 'settimana');
    expect(week?.logged).toBe(3);
    expect(week?.kcal).toBeCloseTo((1950 + 1500 + 2500) / 3);
    expect(week?.protein).toBe(90); // media sui soli giorni in cui il dato c'è (gli altri non contano come zero)
  });

  it('riepilogo settimanale', () => {
    const s = summarizeWeek(stats);
    expect(s).toMatchObject({ logged: 3, days: 7 });
    expect(s?.weightChange).toBeCloseTo(((80 + 79.4) / 2) - 80);
  });
});

describe('stima adattiva del fabbisogno', () => {
  // 28 giorni: si mangiano 2200 kcal e il peso scende di 0,35 kg a settimana (0,05 al giorno).
  // Fabbisogno atteso ≈ 2200 + 0,05 × 7700 = 2585 kcal.
  const from = d('2026-11-20');
  function scenario(loggedEvery = 1, weighEvery = 2, noise = 0) {
    const entries: DiaryEntry[] = [];
    const weights = [];
    for (let i = 0; i < 28; i++) {
      const date = addDays(from, i);
      if (i % loggedEvery === 0) entries.push(quick(date, 2200 + (i % 3 === 0 ? 150 : -75)));
      if (i % weighEvery === 0) weights.push({ date, value: 80 - 0.05 * i + (i % 4 === 0 ? noise : -noise / 3) });
    }
    const days = buildDayStats({ from, to: addDays(from, 27), entries, plans: [plan], activities: [], partialDates: new Set(), weights, includeActivity: false });
    return estimateTdee(days, weights);
  }

  it('con dati sufficienti stima il fabbisogno e un intervallo', () => {
    const r = scenario();
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.tdee).toBeGreaterThan(2540);
    expect(r.tdee).toBeLessThan(2630);
    expect(r.low).toBeLessThanOrEqual(r.tdee);
    expect(r.high).toBeGreaterThanOrEqual(r.tdee);
    expect(r.kgPerWeek).toBeCloseTo(-0.35, 2);
  });

  it('più rumore nelle pesate → intervallo più largo', () => {
    const a = scenario(1, 2, 0.1);
    const b = scenario(1, 2, 0.8);
    if (a.status !== 'ok' || b.status !== 'ok') throw new Error('stima mancante');
    expect(b.high - b.low).toBeGreaterThan(a.high - a.low);
  });

  it('senza 3 settimane di dati sufficienti non stima nulla', () => {
    expect(scenario(2).status).toBe('insufficiente'); // 14 giorni registrati
    expect(scenario(1, 7).status).toBe('insufficiente'); // 4 pesate
  });

  it('regressione lineare', () => {
    const r = linearRegression([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }, { x: 3, y: 7 }]);
    expect(r?.slope).toBeCloseTo(2);
    expect(r?.seSlope).toBeCloseTo(0);
    expect(linearRegression([{ x: 1, y: 1 }])).toBeNull();
  });

  it('la proposta rispetta metabolismo basale e limite dell’1% a settimana', () => {
    const p = proposeFromEstimate({ tdee: 2600, weightKg: 80, bmr: 1700, direction: 'perdere' });
    expect(p.kcal).toBe(Math.round(2600 - (0.4 * 7700) / 7));
    expect(Math.abs(p.weeklyChangeKg)).toBeLessThanOrEqual(0.8);
    const low = proposeFromEstimate({ tdee: 1800, weightKg: 80, bmr: 1700, direction: 'perdere' });
    expect(low.clampedToBmr).toBe(true);
    expect(low.kcal).toBe(1700);
  });
});
