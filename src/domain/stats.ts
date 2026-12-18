import { addDays, compareLocalDates, daysBetween, startOfWeek, type LocalDate } from './dates';
import { entryNutrients, type DiaryEntry } from './diary';
import { targetsForDate, type GoalPlan } from './goals';
import { sumNutrients } from './nutrients';
import { kcalBudget, movingAverage, type DatedValue } from './progress';

/**
 * Statistiche per i grafici e i riepiloghi. Regola di fondo: un giorno senza registrazioni
 * NON vale 0 kcal: è "vuoto" e resta fuori da medie, aderenza e stime.
 */
export type DayStatus = 'registrato' | 'parziale' | 'vuoto';
export type Adherence = 'sotto' | 'vicino' | 'sopra';

/** Fascia "vicino all'obiettivo": ±10% delle calorie previste. */
export const ADHERENCE_BAND = 0.1;

export interface DayStat {
  date: LocalDate;
  /** registrato = conta nelle medie; parziale = segnato come incompleto o con calorie mancanti; vuoto = nessuna voce. */
  status: DayStatus;
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  /** Obiettivo calorico del giorno (con l'attività, se l'opzione è attiva). */
  target: number | null;
  adherence: Adherence | null;
  /** Peso registrato quel giorno, se c'è. */
  weight: number | null;
  /** Media mobile a 7 giorni del peso, sui giorni con pesata. */
  weightAverage: number | null;
}

export function adherenceOf(kcal: number, target: number): Adherence {
  if (kcal < target * (1 - ADHERENCE_BAND)) return 'sotto';
  if (kcal > target * (1 + ADHERENCE_BAND)) return 'sopra';
  return 'vicino';
}

export interface DayStatsInput {
  from: LocalDate;
  to: LocalDate;
  entries: readonly DiaryEntry[];
  plans: readonly GoalPlan[];
  activities: readonly { date: LocalDate; kcal: number }[];
  partialDates: ReadonlySet<LocalDate>;
  weights: readonly DatedValue[];
  includeActivity: boolean;
}

export function buildDayStats(input: DayStatsInput): DayStat[] {
  const byDate = new Map<LocalDate, DiaryEntry[]>();
  for (const e of input.entries) {
    const list = byDate.get(e.date);
    if (list) list.push(e);
    else byDate.set(e.date, [e]);
  }
  const activity = new Map<LocalDate, number>();
  for (const a of input.activities) activity.set(a.date, (activity.get(a.date) ?? 0) + a.kcal);
  const weightByDate = new Map(input.weights.map((w) => [w.date, w.value]));
  const averages = new Map(movingAverage(input.weights).map((a) => [a.date, a.average]));

  const out: DayStat[] = [];
  const days = daysBetween(input.from, input.to);
  for (let i = 0; i <= days; i++) {
    const date = addDays(input.from, i);
    const entries = byDate.get(date) ?? [];
    const targets = targetsForDate(input.plans, date);
    const target = targets ? kcalBudget(targets.kcal, activity.get(date) ?? 0, input.includeActivity) : null;
    const base = { date, target, weight: weightByDate.get(date) ?? null, weightAverage: averages.get(date) ?? null };
    if (entries.length === 0) {
      out.push({ ...base, status: 'vuoto', kcal: null, protein: null, carbs: null, fat: null, adherence: null });
      continue;
    }
    const t = sumNutrients(entries.map(entryNutrients));
    const value = (k: 'kcal' | 'protein' | 'carbs' | 'fat') => (t[k].incomplete ? null : t[k].value);
    const partial = input.partialDates.has(date) || t.kcal.incomplete;
    const kcal = value('kcal');
    out.push({
      ...base,
      status: partial ? 'parziale' : 'registrato',
      kcal,
      protein: value('protein'),
      carbs: value('carbs'),
      fat: value('fat'),
      adherence: !partial && kcal !== null && target ? adherenceOf(kcal, target) : null,
    });
  }
  return out;
}

function mean(values: readonly (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length > 0 ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

export interface Bucket {
  start: LocalDate;
  end: LocalDate;
  /** Giorni del periodo e giorni registrati (che entrano nelle medie). */
  days: number;
  logged: number;
  /** Medie sui soli giorni registrati. */
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  target: number | null;
  weight: number | null;
}

/** Raggruppa per giorno o per settimana (da lunedì). Le medie usano solo i giorni registrati. */
export function bucketize(days: readonly DayStat[], unit: 'giorno' | 'settimana'): Bucket[] {
  const groups = new Map<LocalDate, DayStat[]>();
  for (const d of days) {
    const key = unit === 'giorno' ? d.date : startOfWeek(d.date);
    const list = groups.get(key);
    if (list) list.push(d);
    else groups.set(key, [d]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => compareLocalDates(a, b))
    .map(([start, list]) => {
      const logged = list.filter((d) => d.status === 'registrato');
      return {
        start,
        end: list[list.length - 1]?.date ?? start,
        days: list.length,
        logged: logged.length,
        kcal: mean(logged.map((d) => d.kcal)),
        protein: mean(logged.map((d) => d.protein)),
        carbs: mean(logged.map((d) => d.carbs)),
        fat: mean(logged.map((d) => d.fat)),
        target: mean(logged.map((d) => d.target)),
        weight: mean(list.map((d) => d.weight)),
      };
    });
}

export interface AdherenceCounts {
  sotto: number;
  vicino: number;
  sopra: number;
  /** Giorni registrati con un obiettivo (base delle percentuali). */
  total: number;
  vuoti: number;
  parziali: number;
}

export function adherenceCounts(days: readonly DayStat[]): AdherenceCounts {
  const c: AdherenceCounts = { sotto: 0, vicino: 0, sopra: 0, total: 0, vuoti: 0, parziali: 0 };
  for (const d of days) {
    if (d.status === 'vuoto') c.vuoti++;
    else if (d.status === 'parziale') c.parziali++;
    if (d.adherence) {
      c[d.adherence]++;
      c.total++;
    }
  }
  return c;
}

export interface WeekSummary {
  start: LocalDate;
  end: LocalDate;
  logged: number;
  days: number;
  kcal: number | null;
  target: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  adherence: AdherenceCounts;
  /** Variazione della media mobile del peso tra inizio e fine settimana (se ci sono pesate). */
  weightChange: number | null;
}

export function summarizeWeek(days: readonly DayStat[]): WeekSummary | null {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return null;
  const bucket = bucketize(days, 'settimana')[0];
  const averages = days.filter((d) => d.weightAverage !== null);
  const a = averages[0]?.weightAverage ?? null;
  const b = averages[averages.length - 1]?.weightAverage ?? null;
  return {
    start: first.date,
    end: last.date,
    logged: bucket?.logged ?? 0,
    days: days.length,
    kcal: bucket?.kcal ?? null,
    target: bucket?.target ?? null,
    protein: bucket?.protein ?? null,
    carbs: bucket?.carbs ?? null,
    fat: bucket?.fat ?? null,
    adherence: adherenceCounts(days),
    weightChange: a !== null && b !== null && averages.length >= 2 ? b - a : null,
  };
}
