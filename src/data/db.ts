import Dexie, { type EntityTable } from 'dexie';
import { DB_NAME, SCHEMA_VERSIONS, type SchemaVersion } from './schema';
import {
  DEFAULT_MEAL_SLOTS,
  type CustomFood,
  type DayInfo,
  type DiaryEntry,
  type FoodUsage,
  type GoalPlan,
  type MealSlot,
  type MetaRow,
  type OffProductRow,
  type Activity,
  type Measurement,
  type Recipe,
  type SavedMeal,
  type WaterEntry,
  type WeightEntry,
  type Profile,
  type WeightGoal,
} from './types';

export class YumbrosiaDB extends Dexie {
  meta!: EntityTable<MetaRow, 'key'>;
  profile!: EntityTable<Profile, 'id'>;
  goalPlans!: EntityTable<GoalPlan, 'id'>;
  weightGoals!: EntityTable<WeightGoal, 'id'>;
  mealSlots!: EntityTable<MealSlot, 'id'>;
  customFoods!: EntityTable<CustomFood, 'id'>;
  foodUsage!: EntityTable<FoodUsage, 'ref'>;
  diaryEntries!: EntityTable<DiaryEntry, 'id'>;
  dayInfo!: EntityTable<DayInfo, 'date'>;
  offProducts!: EntityTable<OffProductRow, 'barcode'>;
  recipes!: EntityTable<Recipe, 'id'>;
  savedMeals!: EntityTable<SavedMeal, 'id'>;
  weights!: EntityTable<WeightEntry, 'id'>;
  measurements!: EntityTable<Measurement, 'id'>;
  water!: EntityTable<WaterEntry, 'id'>;
  activities!: EntityTable<Activity, 'id'>;

  constructor(name: string = DB_NAME, versions: readonly SchemaVersion[] = SCHEMA_VERSIONS) {
    super(name);
    for (const v of versions) {
      const version = this.version(v.version).stores(v.stores);
      if (v.upgrade) version.upgrade(v.upgrade);
    }
    // Solo alla creazione del database: i dati iniziali delle versioni successive vanno nelle migrazioni.
    this.on('populate', (tx) => {
      void tx.table<MealSlot, string>('mealSlots').bulkAdd([...DEFAULT_MEAL_SLOTS]);
    });
  }
}

export const db = new YumbrosiaDB();

export function newId(): string {
  return crypto.randomUUID();
}

let lastTimestamp = 0;

/**
 * Istante attuale in ISO 8601, strettamente crescente nella sessione: due salvataggi nello stesso
 * millisecondo restano ordinati (serve per "togli l'ultima", ordinamenti e unione dei backup).
 */
export function nowIso(): string {
  lastTimestamp = Math.max(Date.now(), lastTimestamp + 1);
  return new Date(lastTimestamp).toISOString();
}
