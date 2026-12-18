import { describe, expect, it } from 'vitest';
import usavJson from '../../data/usav/usav-data.json';
import { usavDatasetSchema } from '../../data/usav/schema';
import { usavFoodToFood } from '../../data/usav/load';
import type { FoodUsage } from '../../data/types';
import { createFoodIndex, usageBoost } from './foodSearch';

const dataset = usavDatasetSchema.parse(usavJson);
const foods = dataset.foods.map((f) => usavFoodToFood(f, dataset.source.version));
const index = createFoodIndex(foods);
const none = new Map<string, FoodUsage>();

function names(query: string, usage: ReadonlyMap<string, FoodUsage> = none): string[] {
  return index.search(query, usage).map((f) => f.name);
}

describe('banca dati svizzera nel formato dell’app', () => {
  it('è valida e completa', () => {
    expect(dataset.source.version).toBe('7.1');
    expect(foods.length).toBe(1216);
    expect(foods.every((f) => f.nutrients.kcal !== null)).toBe(true);
    expect(new Set(foods.map((f) => f.ref)).size).toBe(foods.length);
  });

  it('conserva i qualificatori e i valori mancanti', () => {
    expect(foods.some((f) => f.qualifiers?.fiber?.startsWith('<'))).toBe(true);
    expect(foods.some((f) => Object.values(f.nutrients).includes(null))).toBe(true);
  });
});

describe('ricerca', () => {
  it('trova per nome ignorando maiuscole e accenti', () => {
    expect(names('MELA')[0]).toMatch(/^Mela/);
    expect(names('caffe').some((n) => n.startsWith('Caffè'))).toBe(true);
  });

  it('tollera piccoli errori di battitura', () => {
    expect(names('banna').some((n) => n.startsWith('Banana'))).toBe(true); // lettera mancante
    expect(names('yougurt').some((n) => /yogurt/i.test(n))).toBe(true); // lettera in più
    expect(names('formagio').some((n) => /formaggio/i.test(n))).toBe(true);
  });

  it('cerca anche tra i sinonimi', () => {
    expect(names('destrosio')).toContain("Zucchero d'uva");
  });

  it('più parole restringono i risultati', () => {
    const results = names('riso cotto');
    expect(results.length).toBeGreaterThan(0);
    expect(results.slice(0, 3).every((n) => /riso/i.test(n))).toBe(true);
  });

  it('i preferiti e gli alimenti usati di recente salgono', () => {
    const plain = index.search('formaggio', none);
    const target = plain[8];
    expect(target).toBeDefined();
    const usage = new Map<string, FoodUsage>([
      [target?.ref ?? '', { ref: target?.ref ?? '', favorite: true, count: 12, lastUsedAt: new Date().toISOString() }],
    ]);
    const boosted = index.search('formaggio', usage);
    expect(boosted.indexOf(target as never)).toBeLessThan(8);
  });

  it('la ricerca resta veloce con migliaia di alimenti', () => {
    const many = Array.from({ length: 6 }, (_, k) => foods.map((f) => ({ ...f, ref: `${f.ref}-${k}` }))).flat();
    const big = createFoodIndex(many);
    const start = performance.now();
    for (const q of ['pane', 'mela', 'pollo arrosto', 'yogurt', 'formagio']) big.search(q, none);
    expect(many.length).toBeGreaterThan(7000);
    expect((performance.now() - start) / 5).toBeLessThan(50);
  });

  it('peso dell’uso personale', () => {
    const now = Date.parse('2026-12-18T12:00:00Z');
    expect(usageBoost(undefined, now)).toBe(1);
    const fav = usageBoost({ ref: 'x', favorite: true, count: 0, lastUsedAt: '' }, now);
    const recent = usageBoost({ ref: 'x', favorite: false, count: 3, lastUsedAt: '2026-12-17T12:00:00Z' }, now);
    expect(fav).toBeGreaterThan(1);
    expect(recent).toBeGreaterThan(1);
  });
});
