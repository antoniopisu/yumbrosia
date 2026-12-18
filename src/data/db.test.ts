import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { YumbrosiaDB, db } from './db';
import { getMeta, setMeta } from './meta';
import { DB_NAME, LATEST_SCHEMA_VERSION, SCHEMA_VERSIONS } from './schema';
import { DEFAULT_MEAL_SLOTS } from './types';

const opened: Dexie[] = [];
function track<T extends Dexie>(instance: T): T {
  opened.push(instance);
  return instance;
}

afterEach(async () => {
  for (const instance of opened.splice(0)) {
    instance.close();
    await Dexie.delete(instance.name);
  }
});

describe('database', () => {
  it('ha un nome con il prefisso dell’app', () => {
    expect(DB_NAME).toBe('yumbrosia');
    expect(db.name).toBe('yumbrosia');
  });

  it('alla creazione inserisce i pasti predefiniti', async () => {
    const instance = track(new YumbrosiaDB('test-populate'));
    const slots = await instance.mealSlots.orderBy('order').toArray();
    expect(slots.map((s) => s.name)).toEqual(['Colazione', 'Pranzo', 'Cena', 'Spuntini']);
    expect(slots).toEqual(DEFAULT_MEAL_SLOTS);
  });

  it('le versioni sono crescenti e la più recente è quella attiva', async () => {
    const versions = SCHEMA_VERSIONS.map((v) => v.version);
    expect(versions).toEqual([...versions].sort((a, b) => a - b));
    expect(new Set(versions).size).toBe(versions.length);
    const instance = track(new YumbrosiaDB('test-version'));
    await instance.open();
    expect(instance.verno).toBe(LATEST_SCHEMA_VERSION);
  });

  it('da ogni versione precedente si arriva all’ultima senza perdere dati', async () => {
    for (let i = 1; i <= SCHEMA_VERSIONS.length; i++) {
      const name = `test-migration-from-v${i}`;
      const old = new YumbrosiaDB(name, SCHEMA_VERSIONS.slice(0, i));
      await old.open();
      await old.meta.put({ key: 'probe', value: { from: i } });
      old.close();

      const latest = track(new YumbrosiaDB(name));
      await latest.open();
      expect(latest.verno).toBe(LATEST_SCHEMA_VERSION);
      expect(await latest.meta.get('probe')).toEqual({ key: 'probe', value: { from: i } });
      expect(await latest.mealSlots.count()).toBe(DEFAULT_MEAL_SLOTS.length);
    }
  });

  it('legge e scrive i valori di meta', async () => {
    track(db);
    expect(await getMeta('persist')).toBeUndefined();
    await setMeta('persist', { granted: true, at: '2026-12-18T10:00:00.000Z' });
    expect(await getMeta('persist')).toEqual({ granted: true, at: '2026-12-18T10:00:00.000Z' });
  });
});
