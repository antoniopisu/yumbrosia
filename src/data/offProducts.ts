import { barcodeCandidates } from '../domain/barcode';
import type { Food } from '../domain/foods';
import type { Nutrients } from '../domain/nutrients';
import type { OffProductData } from '../domain/offProduct';
import { offClient, type OffClient } from '../services/off/client';
import { customFoodToFood } from './customFoods';
import { db, nowIso } from './db';
import { getMeta } from './meta';
import { DEFAULT_SETTINGS, type AppSettings, type OffProductRow } from './types';

export async function getSettings(): Promise<AppSettings> {
  return { ...DEFAULT_SETTINGS, ...(await getMeta('settings')) };
}

/** Il prodotto come alimento dell'app: dati originali più eventuali correzioni locali. */
export function offRowToFood(row: OffProductRow): Food {
  const d = row.data;
  const food: Food = {
    ref: `off:${row.barcode}`,
    source: 'off',
    name: d.name,
    basis: d.basis,
    nutrients: row.overrides?.nutrients ?? d.nutrients,
    density: null,
    portions: d.portions,
    sourceVersion: `del ${row.fetchedAt.slice(0, 10).split('-').reverse().join('/')}`,
  };
  if (d.brand) food.brand = d.brand;
  if (d.qualifiers && !row.overrides) food.qualifiers = d.qualifiers;
  return food;
}

/** Salva (o aggiorna) un prodotto consultato, conservando le correzioni locali già fatte. */
export async function saveOffProduct(data: OffProductData): Promise<OffProductRow> {
  return db.transaction('rw', db.offProducts, async () => {
    const existing = await db.offProducts.get(data.barcode);
    const row: OffProductRow = { barcode: data.barcode, fetchedAt: nowIso(), data };
    if (existing?.overrides) row.overrides = existing.overrides;
    await db.offProducts.put(row);
    return row;
  });
}

export async function setOffOverrides(barcode: string, nutrients: Nutrients | null): Promise<void> {
  const row = await db.offProducts.get(barcode);
  if (!row) return;
  const { overrides: _old, ...rest } = row;
  await db.offProducts.put(nutrients ? { ...rest, overrides: { nutrients, updatedAt: nowIso() } } : rest);
}

/** Elimina i prodotti salvati. Le voci del diario restano (contengono una copia dei valori). */
export async function clearOffProducts(): Promise<void> {
  await db.transaction('rw', db.offProducts, db.foodUsage, async () => {
    await db.offProducts.clear();
    await db.foodUsage.where('ref').startsWith('off:').delete();
  });
}

/** Cerca un codice tra i prodotti già salvati e gli alimenti personali (funziona offline). */
export async function findLocalByBarcode(raw: string): Promise<Food | null> {
  for (const code of barcodeCandidates(raw)) {
    const off = await db.offProducts.get(code);
    if (off) return offRowToFood(off);
    const custom = await db.customFoods.where('barcode').equals(code).first();
    if (custom) return customFoodToFood(custom);
  }
  return null;
}

export type BarcodeLookup = { kind: 'local' | 'found'; food: Food } | { kind: 'not-found'; barcode: string } | { kind: 'disabled'; barcode: string };

/**
 * Cerca un codice a barre: prima sul dispositivo, poi (se attivo) su Open Food Facts.
 * Gli errori di rete arrivano come OffError.
 */
export async function lookupBarcode(raw: string, client: OffClient = offClient, signal?: AbortSignal): Promise<BarcodeLookup> {
  const candidates = barcodeCandidates(raw);
  const barcode = candidates[0] ?? raw;
  const local = await findLocalByBarcode(raw);
  if (local) return { kind: 'local', food: local };
  if (!(await getSettings()).offEnabled) return { kind: 'disabled', barcode };
  for (const code of candidates) {
    const result = await client.fetchProduct(code, signal);
    if (result.status === 'found') return { kind: 'found', food: offRowToFood(await saveOffProduct(result.data)) };
  }
  return { kind: 'not-found', barcode };
}

/** Apre un risultato della ricerca online: usa la copia locale se c'è, altrimenti scarica e salva. */
export async function openOffResult(barcode: string, client: OffClient = offClient, signal?: AbortSignal): Promise<Food | null> {
  const local = await db.offProducts.get(barcode);
  if (local) return offRowToFood(local);
  const result = await client.fetchProduct(barcode, signal);
  return result.status === 'found' ? offRowToFood(await saveOffProduct(result.data)) : null;
}
