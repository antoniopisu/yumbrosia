import { daysBetween, type LocalDate } from './dates';
import { KCAL_PER_KG, MAX_WEEKLY_LOSS, PROPOSED_WEEKLY_RATE, macrosFor, type GoalDirection } from './energy';
import type { DatedValue } from './progress';
import type { DayStat } from './stats';

/**
 * Stima adattiva del fabbisogno ("TDEE reale") dal bilancio energetico osservato:
 *   fabbisogno ≈ calorie medie mangiate − variazione di peso (kg/giorno) × 7.700 kcal/kg
 * La variazione di peso è la pendenza di una retta di regressione sulle pesate, non la differenza
 * tra due giorni (che dipende troppo da acqua e digestione).
 *
 * Assunzioni, da mostrare all'utente: nei giorni registrati è stato registrato tutto; i giorni
 * vuoti o parziali sono simili a quelli registrati; 7.700 kcal per kg è un'approssimazione.
 */
export const ADAPTIVE_RULES = {
  /** Finestra analizzata, che termina ieri (oggi è ancora in corso). */
  windowDays: 28,
  minLoggedDays: 21,
  minWeighIns: 8,
  /** Giorni tra la prima e l'ultima pesata della finestra. */
  minSpanDays: 21,
} as const;

export interface Regression {
  slope: number;
  intercept: number;
  /** Errore standard della pendenza. */
  seSlope: number;
}

export function linearRegression(points: readonly { x: number; y: number }[]): Regression | null {
  const n = points.length;
  if (n < 3) return null;
  const mx = points.reduce((a, p) => a + p.x, 0) / n;
  const my = points.reduce((a, p) => a + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const residual = points.reduce((a, p) => a + (p.y - (intercept + slope * p.x)) ** 2, 0);
  return { slope, intercept, seSlope: Math.sqrt(residual / (n - 2) / sxx) };
}

export interface AdaptiveProgress {
  loggedDays: number;
  weighIns: number;
  spanDays: number;
}

export type AdaptiveResult =
  | ({ status: 'insufficiente' } & AdaptiveProgress)
  | ({
      status: 'ok';
      /** Fabbisogno stimato e intervallo di confidenza al 95% circa. */
      tdee: number;
      low: number;
      high: number;
      /** Calorie medie nei giorni registrati. */
      intake: number;
      kgPerWeek: number;
      from: LocalDate;
      to: LocalDate;
    } & AdaptiveProgress);

const round10 = (x: number) => Math.round(x / 10) * 10;

/** `days` = giorni della finestra; `weights` = pesate della stessa finestra. */
export function estimateTdee(days: readonly DayStat[], weights: readonly DatedValue[]): AdaptiveResult {
  const logged = days.filter((d) => d.status === 'registrato' && d.kcal !== null);
  const sorted = [...weights].sort((a, b) => (a.date < b.date ? -1 : 1));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const progress: AdaptiveProgress = {
    loggedDays: logged.length,
    weighIns: sorted.length,
    spanDays: first && last ? daysBetween(first.date, last.date) : 0,
  };
  const from = days[0]?.date;
  const to = days[days.length - 1]?.date;
  if (
    !first ||
    !from ||
    !to ||
    progress.loggedDays < ADAPTIVE_RULES.minLoggedDays ||
    progress.weighIns < ADAPTIVE_RULES.minWeighIns ||
    progress.spanDays < ADAPTIVE_RULES.minSpanDays
  ) {
    return { status: 'insufficiente', ...progress };
  }
  const reg = linearRegression(sorted.map((w) => ({ x: daysBetween(first.date, w.date), y: w.value })));
  if (!reg) return { status: 'insufficiente', ...progress };

  const kcal = logged.map((d) => d.kcal ?? 0);
  const intake = kcal.reduce((a, b) => a + b, 0) / kcal.length;
  const sd = Math.sqrt(kcal.reduce((a, b) => a + (b - intake) ** 2, 0) / Math.max(1, kcal.length - 1));
  const seIntake = sd / Math.sqrt(kcal.length);
  const tdee = intake - reg.slope * KCAL_PER_KG;
  const se = Math.sqrt(seIntake ** 2 + (reg.seSlope * KCAL_PER_KG) ** 2);
  return {
    status: 'ok',
    tdee: round10(tdee),
    low: round10(tdee - 1.96 * se),
    high: round10(tdee + 1.96 * se),
    intake,
    kgPerWeek: reg.slope * 7,
    from,
    to,
    ...progress,
  };
}

export interface AdaptiveProposal {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  weeklyChangeKg: number;
  clampedToBmr: boolean;
}

/** Obiettivi proposti dalla stima, con le stesse regole di sicurezza della proposta iniziale. */
export function proposeFromEstimate(input: { tdee: number; weightKg: number; bmr: number; direction: GoalDirection }): AdaptiveProposal {
  const weeklyChangeKg = Math.max(input.weightKg * PROPOSED_WEEKLY_RATE[input.direction], -input.weightKg * MAX_WEEKLY_LOSS);
  let kcal = input.tdee + (weeklyChangeKg * KCAL_PER_KG) / 7;
  let clampedToBmr = false;
  if (kcal < input.bmr) {
    kcal = input.bmr;
    clampedToBmr = true;
  }
  const macros = macrosFor(kcal, input.weightKg);
  return { ...macros, weeklyChangeKg: clampedToBmr ? ((kcal - input.tdee) * 7) / KCAL_PER_KG : weeklyChangeKg, clampedToBmr };
}
