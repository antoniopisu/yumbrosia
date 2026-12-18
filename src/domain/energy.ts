import { daysBetween, type LocalDate } from './dates';

/**
 * Fabbisogno energetico e obiettivi proposti. Formule per ADULTI (18+).
 *
 * Fonti (verificate il 18/12/2026):
 * - Mifflin MD, St Jeor ST et al., Am J Clin Nutr 1990;51:241-7 (PubMed 2305711):
 *   REE uomini = 10 × peso(kg) + 6,25 × altezza(cm) − 5 × età + 5; donne: … − 161.
 *   Ricavata su adulti di 19–78 anni.
 * - EFSA, valori dietetici di riferimento per adulti (DRV Finder): grassi 20–35 %E, carboidrati 45–60 %E,
 *   proteine PRI 0,83 g/kg di peso al giorno, fibre AI 25 g/giorno,
 *   acqua totale AI 2,0 L (donne) e 2,5 L (uomini) al giorno, compresa quella degli alimenti.
 */

export type Sex = 'maschile' | 'femminile';

export type ActivityLevel = 'sedentario' | 'leggero' | 'moderato' | 'attivo' | 'molto-attivo';

/** Fattori di attività comunemente usati con Mifflin-St Jeor. Sono una stima: si possono cambiare gli obiettivi a mano. */
export const ACTIVITY_LEVELS: Record<ActivityLevel, { label: string; description: string; factor: number }> = {
  sedentario: { label: 'Sedentario', description: 'Lavoro da seduti, poco movimento', factor: 1.2 },
  leggero: { label: 'Leggero', description: 'Attività leggera 1–3 giorni a settimana', factor: 1.375 },
  moderato: { label: 'Moderato', description: 'Attività moderata 3–5 giorni a settimana', factor: 1.55 },
  attivo: { label: 'Attivo', description: 'Attività intensa 6–7 giorni a settimana', factor: 1.725 },
  'molto-attivo': { label: 'Molto attivo', description: 'Lavoro fisico o allenamenti doppi', factor: 1.9 },
};

export type GoalDirection = 'perdere' | 'mantenere' | 'aumentare';

export const DIRECTION_LABEL: Record<GoalDirection, string> = {
  perdere: 'Perdere peso',
  mantenere: 'Mantenere il peso',
  aumentare: 'Aumentare di peso',
};

/** Età compiuta in anni a una certa data. */
export function ageOn(birthDate: LocalDate, date: LocalDate): number {
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number];
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age--;
  return age;
}

export const ADULT_AGE = 18;

export interface BodyData {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
}

/** Metabolismo basale (REE) secondo Mifflin-St Jeor, kcal/giorno. */
export function bmrMifflin({ weightKg, heightCm, age, sex }: BodyData): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'maschile' ? 5 : -161);
}

/** Testo della formula con i numeri dell'utente, per mostrarla. */
export function bmrFormulaText({ weightKg, heightCm, age, sex }: BodyData, format: (n: number) => string): string {
  const constant = sex === 'maschile' ? '+ 5' : '− 161';
  return `10 × ${format(weightKg)} + 6,25 × ${format(heightCm)} − 5 × ${age} ${constant}`;
}

export function tdee(bmr: number, activity: ActivityLevel): number {
  return bmr * ACTIVITY_LEVELS[activity].factor;
}

/** Approssimazione d'uso comune: circa 7.700 kcal per kg di peso corporeo. È una stima. */
export const KCAL_PER_KG = 7700;

/** Ritmo proposto in automatico, in frazione del peso a settimana (mai oltre l'1% in calo). */
export const PROPOSED_WEEKLY_RATE: Record<GoalDirection, number> = { perdere: -0.005, mantenere: 0, aumentare: 0.0025 };
export const MAX_WEEKLY_LOSS = 0.01;

/** Ripartizione proposta: entro gli intervalli EFSA per grassi e carboidrati. */
export const DEFAULT_SPLIT = { fat: 0.3, carbs: 0.5, protein: 0.2 } as const;
export const PROTEIN_PRI_G_PER_KG = 0.83;
export const FIBER_AI_G = 25;
export const WATER_AI_ML: Record<Sex, number> = { femminile: 2000, maschile: 2500 };

export interface MacroTargets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Grammi di macronutrienti per un obiettivo calorico. Le proteine non scendono sotto 0,83 g/kg. */
export function macrosFor(kcal: number, weightKg: number): MacroTargets {
  const fat = (kcal * DEFAULT_SPLIT.fat) / 9;
  let protein = (kcal * DEFAULT_SPLIT.protein) / 4;
  const minProtein = PROTEIN_PRI_G_PER_KG * weightKg;
  if (protein < minProtein) protein = minProtein;
  const carbs = Math.max(0, (kcal - fat * 9 - protein * 4) / 4);
  return { kcal: Math.round(kcal), protein: Math.round(protein), carbs: Math.round(carbs), fat: Math.round(fat) };
}

export interface GoalProposal extends MacroTargets {
  fiber: number;
  waterMl: number;
  bmr: number;
  tdee: number;
  /** Variazione di peso settimanale attesa (kg, negativa = calo), stimata. */
  weeklyChangeKg: number;
  /** true se le kcal sono state alzate al metabolismo basale. */
  clampedToBmr: boolean;
}

export interface ProposalInput extends BodyData {
  activity: ActivityLevel;
  direction: GoalDirection;
}

/** Obiettivi proposti in automatico, o null per i minorenni (solo obiettivi manuali). */
export function proposeGoals(input: ProposalInput): GoalProposal | null {
  if (input.age < ADULT_AGE) return null;
  const bmr = bmrMifflin(input);
  const total = tdee(bmr, input.activity);
  const weeklyChangeKg = input.weightKg * PROPOSED_WEEKLY_RATE[input.direction];
  let kcal = total + (weeklyChangeKg * KCAL_PER_KG) / 7;
  let clampedToBmr = false;
  if (kcal < bmr) {
    kcal = bmr;
    clampedToBmr = true;
  }
  return {
    ...macrosFor(kcal, input.weightKg),
    fiber: FIBER_AI_G,
    waterMl: WATER_AI_ML[input.sex],
    bmr,
    tdee: total,
    weeklyChangeKg: clampedToBmr ? ((kcal - total) * 7) / KCAL_PER_KG : weeklyChangeKg,
    clampedToBmr,
  };
}

/** Avvisi per obiettivi inseriti a mano: non bloccano, informano. */
export function manualGoalWarnings(kcal: number, bmr: number | null): string[] {
  const warnings: string[] = [];
  if (bmr !== null && kcal < bmr) {
    warnings.push('Questo obiettivo è sotto il tuo metabolismo basale stimato. Valutalo con un professionista.');
  }
  return warnings;
}

export interface WeightGoalInput {
  startDate: LocalDate;
  startWeightKg: number;
  targetWeightKg: number;
  targetDate: LocalDate;
}

export interface WeightGoalPlan {
  weeks: number;
  weeklyChangeKg: number;
  /** Variazione settimanale in percentuale del peso iniziale (negativa = calo). */
  weeklyPercent: number;
  /** true se il calo supera l'1% del peso a settimana. */
  tooFast: boolean;
  /** Differenza calorica giornaliera stimata rispetto al mantenimento. */
  dailyKcalDelta: number;
  milestones: { date: LocalDate; weightKg: number }[];
}

/**
 * Piano lineare verso un peso obiettivo: traguardi ogni 4 settimane e proiezione.
 * È una stima: il peso reale non scende in linea retta.
 */
export function planWeightGoal(goal: WeightGoalInput, addDaysFn: (d: LocalDate, n: number) => LocalDate): WeightGoalPlan | null {
  const days = daysBetween(goal.startDate, goal.targetDate);
  if (days <= 0 || goal.startWeightKg <= 0) return null;
  const weeks = days / 7;
  const total = goal.targetWeightKg - goal.startWeightKg;
  const weeklyChangeKg = total / weeks;
  const weeklyPercent = weeklyChangeKg / goal.startWeightKg;
  const milestones: { date: LocalDate; weightKg: number }[] = [];
  for (let day = 28; day < days; day += 28) {
    milestones.push({ date: addDaysFn(goal.startDate, day), weightKg: goal.startWeightKg + (total * day) / days });
  }
  milestones.push({ date: goal.targetDate, weightKg: goal.targetWeightKg });
  return {
    weeks,
    weeklyChangeKg,
    weeklyPercent,
    tooFast: weeklyPercent < -MAX_WEEKLY_LOSS,
    dailyKcalDelta: (weeklyChangeKg * KCAL_PER_KG) / 7,
    milestones,
  };
}

/** Prima data utile per un calo che non superi l'1% del peso iniziale a settimana. */
export function earliestSafeTargetDate(
  startDate: LocalDate,
  startWeightKg: number,
  targetWeightKg: number,
  addDaysFn: (d: LocalDate, n: number) => LocalDate,
): LocalDate {
  const loss = startWeightKg - targetWeightKg;
  if (loss <= 0) return startDate;
  const weeks = loss / (startWeightKg * MAX_WEEKLY_LOSS);
  return addDaysFn(startDate, Math.ceil(weeks * 7));
}
