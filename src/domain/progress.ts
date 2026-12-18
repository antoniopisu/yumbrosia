import { addDays, compareLocalDates, daysBetween, type LocalDate } from './dates';

/**
 * Progressi: peso, misure, acqua, attività. Calcoli puri.
 * I giorni senza dati NON valgono zero: semplicemente non ci sono.
 */

export interface DatedValue {
  date: LocalDate;
  value: number;
}

export interface AveragedValue extends DatedValue {
  /** Media dei valori presenti negli ultimi `days` giorni di calendario (giorno compreso). */
  average: number;
  /** Quanti valori sono entrati nella media. */
  count: number;
}

/** Media mobile su giorni di calendario: usa solo i giorni in cui c'è un valore. */
export function movingAverage(points: readonly DatedValue[], days = 7): AveragedValue[] {
  const sorted = [...points].sort((a, b) => compareLocalDates(a.date, b.date));
  return sorted.map((p, i) => {
    const from = addDays(p.date, -(days - 1));
    let sum = 0;
    let count = 0;
    for (let j = i; j >= 0; j--) {
      const q = sorted[j];
      if (!q || compareLocalDates(q.date, from) < 0) break;
      sum += q.value;
      count++;
    }
    return { ...p, average: sum / count, count };
  });
}

export interface WeightTrend {
  latest: DatedValue;
  average: number;
  /** Variazione della media rispetto a circa una settimana prima (se ci sono dati). */
  weeklyChange: number | null;
}

/** Distanza massima (giorni) della media di confronto per la variazione settimanale. */
export const WEEKLY_CHANGE_MAX_GAP = 13;

export function weightTrend(points: readonly DatedValue[]): WeightTrend | null {
  const averaged = movingAverage(points);
  const last = averaged[averaged.length - 1];
  if (!last) return null;
  // Media più recente di almeno 7 giorni prima, ma non oltre 13: con un buco più lungo la "variazione in una
  // settimana" sarebbe in realtà quella di molte settimane, e non si mostra.
  let previous: AveragedValue | undefined;
  for (let i = averaged.length - 2; i >= 0; i--) {
    const a = averaged[i];
    if (!a) continue;
    const gap = daysBetween(a.date, last.date);
    if (gap >= 7) {
      if (gap <= WEEKLY_CHANGE_MAX_GAP) previous = a;
      break;
    }
  }
  return {
    latest: { date: last.date, value: last.value },
    average: last.average,
    weeklyChange: previous ? last.average - previous.average : null,
  };
}

export function sumForDate<T extends { date: LocalDate }>(rows: readonly T[], date: LocalDate, value: (r: T) => number): number {
  return rows.reduce((total, r) => (r.date === date ? total + value(r) : total), 0);
}

/**
 * Obiettivo calorico del giorno: le calorie dell'attività si aggiungono SOLO se l'opzione è attiva.
 */
export function kcalBudget(targetKcal: number, activityKcal: number, includeActivity: boolean): number {
  return includeActivity ? targetKcal + Math.max(0, activityKcal) : targetKcal;
}
