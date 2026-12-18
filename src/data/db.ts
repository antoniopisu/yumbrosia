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

export function nowIso(): string {
  return new Date().toISOString();
}
