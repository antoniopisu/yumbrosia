import type { LocalDate } from '../domain/dates';
import type { ActivityLevel, GoalDirection, Sex } from '../domain/energy';
import type { Basis, Portion } from '../domain/foods';
import type { Nutrients } from '../domain/nutrients';
import type { OffProductData } from '../domain/offProduct';

export type { DiaryEntry } from '../domain/diary';
export type { GoalPlan } from '../domain/goals';

/** Riga chiave/valore della tabella meta. */
export interface MetaRow {
  key: string;
  value: unknown;
}

/** Valori ammessi in meta, per chiave. Gli istanti sono stringhe ISO 8601. */
export interface MetaValues {
  /** L'utente ha scelto di usare l'app in Safari invece di installarla. */
  installChoice: { choice: 'browser'; at: string };
  /** Esito dell'ultima richiesta di archiviazione persistente. */
  persist: { granted: boolean; at: string };
  /** Ultimo backup esportato (condiviso o scaricato) da questo dispositivo. */
  lastBackup: { at: string; encrypted: boolean };
  /** Promemoria del backup rimandato fino a questa data (esclusa). */
  backupSnooze: { until: string };
  /** Impostazioni dell'app su questo dispositivo. */
  settings: AppSettings;
}

export interface AppSettings {
  /** Ricerche e codici a barre su Open Food Facts (unica richiesta di rete esterna). */
  offEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = { offEnabled: true };

export type MetaKey = keyof MetaValues;

export interface MealSlot {
  id: string;
  name: string;
  order: number;
  archived: boolean;
}

/** Pasti predefiniti, con id stabili (utili anche per unire i backup). */
export const DEFAULT_MEAL_SLOTS: readonly MealSlot[] = [
  { id: 'colazione', name: 'Colazione', order: 0, archived: false },
  { id: 'pranzo', name: 'Pranzo', order: 1, archived: false },
  { id: 'cena', name: 'Cena', order: 2, archived: false },
  { id: 'spuntini', name: 'Spuntini', order: 3, archived: false },
];

export interface Profile {
  id: 'me';
  birthDate: LocalDate;
  /** Sesso usato solo per la formula del metabolismo basale. */
  sex: Sex;
  heightCm: number;
  /** Peso indicato nel profilo (lo storico dei pesi arriva con la fase 5). */
  weightKg: number;
  activity: ActivityLevel;
  direction: GoalDirection;
  createdAt: string;
  updatedAt: string;
}

export interface WeightGoal {
  id: string;
  startDate: LocalDate;
  startWeightKg: number;
  targetWeightKg: number;
  targetDate: LocalDate;
  createdAt: string;
}

/** Alimento creato a mano. */
export interface CustomFood {
  id: string;
  name: string;
  brand?: string;
  basis: Basis;
  nutrients: Nutrients;
  portions: Portion[];
  /** g/ml, facoltativa: permette di inserire in ml un alimento definito in g (e viceversa). */
  density: number | null;
  barcode?: string;
  createdAt: string;
  updatedAt: string;
}

/** Uso degli alimenti per preferiti, recenti e frequenti. */
export interface FoodUsage {
  ref: string;
  favorite: boolean;
  count: number;
  lastUsedAt: string;
}

/**
 * Prodotto Open Food Facts consultato, salvato sul dispositivo con fonte e data.
 * Tenuto separato dagli alimenti svizzeri e da quelli personali. Le correzioni dell'utente
 * restano in `overrides` e non toccano i dati originali (né vengono inviate a Open Food Facts).
 */
export interface OffProductRow {
  barcode: string;
  fetchedAt: string;
  data: OffProductData;
  overrides?: { nutrients: Nutrients; updatedAt: string };
}

export interface DayInfo {
  date: LocalDate;
  note?: string;
}
