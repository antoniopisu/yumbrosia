import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyNutrients } from '../domain/nutrients';
import type { OffProductData } from '../domain/offProduct';
import type { OffClient } from '../services/off/client';
import { applyBackup, createBackup } from './backup/backup';
import { saveCustomFood } from './customFoods';
import { db } from './db';
import { setMeta } from './meta';
import { clearOffProducts, lookupBarcode, saveOffProduct, setOffOverrides } from './offProducts';

const sample: OffProductData = {
  barcode: '4006381333931',
  name: 'Prodotto di prova',
  brand: 'Marca',
  basis: { unit: 'g', amount: 100 },
  nutrients: { ...emptyNutrients(), kcal: 400, protein: 10, carbs: 60, fat: 12 },
  portions: [{ label: 'confezione', amount: 250 }],
  notes: ['Valori presi da: etichetta.'],
  lastModified: null,
};

function fakeClient(found: OffProductData | null): OffClient & { fetchProduct: ReturnType<typeof vi.fn> } {
  return {
    fetchProduct: vi.fn(() => Promise.resolve(found ? { status: 'found' as const, data: found } : { status: 'not-found' as const })),
    search: vi.fn(() => Promise.resolve([])),
  };
}

beforeEach(async () => {
  if (!db.isOpen()) await db.open();
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('prodotti Open Food Facts sul dispositivo', () => {
  it('cerca prima in locale, poi online; salva fonte e data', async () => {
    const client = fakeClient(sample);
    const first = await lookupBarcode('4006381333931', client);
    expect(first.kind).toBe('found');
    expect(client.fetchProduct).toHaveBeenCalledTimes(1);
    const row = await db.offProducts.get('4006381333931');
    expect(row?.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(row?.data.name).toBe('Prodotto di prova');

    const again = await lookupBarcode('4006381333931', client);
    expect(again.kind).toBe('local');
    expect(client.fetchProduct).toHaveBeenCalledTimes(1);
  });

  it('non trovato: restituisce il codice per creare l’alimento a mano', async () => {
    const client = fakeClient(null);
    expect(await lookupBarcode('036000291452', client)).toEqual({ kind: 'not-found', barcode: '0036000291452' });
    expect(client.fetchProduct).toHaveBeenCalledTimes(2); // con e senza lo 0 iniziale
  });

  it('con Open Food Facts disattivato non parte nessuna richiesta', async () => {
    await setMeta('settings', { offEnabled: false, activityInBudget: false });
    const client = fakeClient(sample);
    expect((await lookupBarcode('4006381333931', client)).kind).toBe('disabled');
    expect(client.fetchProduct).not.toHaveBeenCalled();
  });

  it('trova anche gli alimenti personali con quel codice, offline', async () => {
    await saveCustomFood({
      name: 'Il mio yogurt',
      basis: { unit: 'g', amount: 100 },
      nutrients: { ...emptyNutrients(), kcal: 60 },
      portions: [],
      density: null,
      barcode: '4006381333931',
    });
    const client = fakeClient(sample);
    const r = await lookupBarcode('4006381333931', client);
    expect(r.kind === 'local' && r.food.name).toBe('Il mio yogurt');
    expect(client.fetchProduct).not.toHaveBeenCalled();
  });

  it('correzioni solo locali, che sopravvivono all’aggiornamento e finiscono nel backup', async () => {
    await saveOffProduct(sample);
    const corrected = { ...sample.nutrients, kcal: 380 };
    await setOffOverrides(sample.barcode, corrected);
    await saveOffProduct({ ...sample, name: 'Nome aggiornato' });
    const row = await db.offProducts.get(sample.barcode);
    expect(row?.data.nutrients.kcal).toBe(400);
    expect(row?.overrides?.nutrients.kcal).toBe(380);
    expect(row?.data.name).toBe('Nome aggiornato');

    const backup = await createBackup();
    expect(backup.data.offProducts).toHaveLength(1);
    await Promise.all(db.tables.map((t) => t.clear()));
    await applyBackup(backup.data, 'replace');
    expect((await db.offProducts.get(sample.barcode))?.overrides?.nutrients.kcal).toBe(380);

    await setOffOverrides(sample.barcode, null);
    expect((await db.offProducts.get(sample.barcode))?.overrides).toBeUndefined();
  });

  it('svuotare i prodotti salvati non tocca il resto', async () => {
    await saveOffProduct(sample);
    await db.foodUsage.bulkPut([
      { ref: 'off:4006381333931', favorite: true, count: 2, lastUsedAt: '' },
      { ref: 'usav:1', favorite: true, count: 1, lastUsedAt: '' },
    ]);
    await clearOffProducts();
    expect(await db.offProducts.count()).toBe(0);
    expect((await db.foodUsage.toArray()).map((u) => u.ref)).toEqual(['usav:1']);
  });
});
