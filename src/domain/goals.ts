import { compareLocalDates, weekdayIndex, type LocalDate } from './dates';
import type { ActivityLevel, GoalDirection, Sex } from './energy';

export interface GoalTargets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
  waterMl: number | null;
}

export type WeekdayTargets = Partial<Pick<GoalTargets, 'kcal' | 'protein' | 'carbs' | 'fat'>>;

export type GoalOrigin = 'calcolato' | 'manuale' | 'adattivo';

/**
 * Obiettivi validi da `startDate` in poi, fino al piano successivo.
 * Cambiare obiettivo = aggiungere un piano con una nuova data: i giorni passati non cambiano.
 */
export interface GoalPlan {
  id: string;
  startDate: LocalDate;
  createdAt: string;
  targets: GoalTargets;
  /** Valori diversi per giorno della settimana: 0 = lunedì … 6 = domenica. */
  weekdays: Partial<Record<number, WeekdayTargets>>;
  origin: GoalOrigin;
  /** Dati usati per il calcolo, per trasparenza. */
  calc?: {
    bmr: number;
    tdee: number;
    weightKg: number;
    heightCm: number;
    age: number;
    sex: Sex;
    activity: ActivityLevel;
    direction: GoalDirection;
  };
}

export const WEEKDAY_LABELS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'] as const;

/** Il piano in vigore in una data: l'ultimo con startDate ≤ data (a parità, il più recente). */
export function planForDate(plans: readonly GoalPlan[], date: LocalDate): GoalPlan | null {
  let best: GoalPlan | null = null;
  for (const plan of plans) {
    if (compareLocalDates(plan.startDate, date) > 0) continue;
    if (
      !best ||
      compareLocalDates(plan.startDate, best.startDate) > 0 ||
      (plan.startDate === best.startDate && plan.createdAt > best.createdAt)
    ) {
      best = plan;
    }
  }
  return best;
}

/** Obiettivi di una data, con gli eventuali valori specifici del giorno della settimana. */
export function targetsForDate(plans: readonly GoalPlan[], date: LocalDate): GoalTargets | null {
  const plan = planForDate(plans, date);
  if (!plan) return null;
  const override = plan.weekdays[weekdayIndex(date)];
  return override ? { ...plan.targets, ...override } : plan.targets;
}
