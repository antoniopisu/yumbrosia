import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyNutrients } from '../domain/nutrients';
import { catalogKey, useFoodCatalog, warmFoodCatalog } from './catalog';
import { saveCustomFood } from './customFoods';
import { db } from './db';

// La banca dati vera, senza rete: il caricatore restituisce subito i primi 200 alimenti.
vi.mock('./usav/load', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./usav/load')>();
  const { usavDatasetSchema } = await import('./usav/schema');
  const usavJson = (await import('./usav/usav-data.json')).default;
  const dataset = usavDatasetSchema.parse(usavJson);
  const foods = dataset.foods.slice(0, 200).map((f) => actual.usavFoodToFood(f, dataset.source.version));
  const data = { source: dataset.source, foods, byRef: new Map(foods.map((f) => [f.ref, f])) };
  let loaded = false;
  return {
    ...actual,
    loadUsav: vi.fn(() => {
      loaded = true;
      return Promise.resolve(data);
    }),
    peekUsav: () => (loaded ? data : null),
  };
});

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('catalogo per la ricerca', () => {
  it('l’impronta cambia solo se cambiano i dati che entrano nell’indice', () => {
    const food = { id: 'a', updatedAt: '2026-12-20T10:00:00.000Z' } as Parameters<typeof catalogKey>[0][number];
    expect(catalogKey([food], [], [])).toBe(catalogKey([{ ...food }], [], []));
    expect(catalogKey([food], [], [])).not.toBe(catalogKey([{ ...food, updatedAt: '2026-12-20T11:00:00.000Z' }], [], []));
  });

  it('riaprendo Aggiungi l’indice è lo stesso, pronto dal primo disegno', async () => {
    await warmFoodCatalog();
    const first = renderHook(() => useFoodCatalog());
    await waitFor(() => expect(first.result.current.index).not.toBeNull());
    const index = first.result.current.index;
    first.unmount();

    const second = renderHook(() => useFoodCatalog());
    expect(second.result.current.index).toBe(index);
    expect(second.result.current.usav.status).toBe('ready');
    // Anche dopo l'arrivo dei dati dal database non viene ricostruito.
    await new Promise((r) => setTimeout(r, 50));
    expect(second.result.current.index).toBe(index);
  });

  it('un alimento personale nuovo entra nella ricerca', async () => {
    await warmFoodCatalog();
    const { result } = renderHook(() => useFoodCatalog());
    await waitFor(() => expect(result.current.index).not.toBeNull());
    const before = result.current.index;
    await saveCustomFood({
      name: 'Barretta Zeta',
      basis: { unit: 'g', amount: 100 },
      nutrients: { ...emptyNutrients(), kcal: 400 },
      portions: [],
      density: null,
    });
    await waitFor(() => expect(result.current.index).not.toBe(before));
    expect(result.current.index?.search('zeta', new Map()).map((f) => f.name)).toContain('Barretta Zeta');
  });
});
