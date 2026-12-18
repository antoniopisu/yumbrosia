import Dexie, { type EntityTable } from 'dexie';
import { DB_NAME, SCHEMA_VERSIONS, type SchemaVersion } from './schema';
import { DEFAULT_MEAL_SLOTS, type MealSlot, type MetaRow } from './types';

export class YumbrosiaDB extends Dexie {
  meta!: EntityTable<MetaRow, 'key'>;
  mealSlots!: EntityTable<MealSlot, 'id'>;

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
