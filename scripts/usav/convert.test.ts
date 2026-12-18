import { describe, expect, it } from 'vitest';
import { convertSheet, NUTRIENT_COLUMNS, parseNutrientCell, type Cell } from './convert.ts';
import { NUTRIENT_KEYS } from '../../src/domain/nutrients.ts';

describe('lettura delle celle', () => {
  it('numeri, mancanti, tracce e "<"', () => {
    expect(parseNutrientCell(12.5)).toEqual({ value: 12.5 });
    expect(parseNutrientCell(0)).toEqual({ value: 0 });
    expect(parseNutrientCell('nd')).toEqual({ value: null });
    expect(parseNutrientCell(null)).toEqual({ value: null });
    expect(parseNutrientCell('tr.')).toEqual({ value: 0, qualifier: 'tr' });
    expect(parseNutrientCell('<0.6')).toEqual({ value: 0, qualifier: '<0.6' });
    expect(parseNutrientCell('< 2,5')).toEqual({ value: 0, qualifier: '<2.5' });
    expect(parseNutrientCell('3.4')).toEqual({ value: 3.4 });
  });

  it('un dato mancante non diventa mai 0', () => {
    expect(parseNutrientCell('nd').value).toBeNull();
    expect(parseNutrientCell('').value).toBeNull();
  });

  it('rifiuta formati sconosciuti invece di indovinare', () => {
    expect(() => parseNutrientCell('circa 3')).toThrow();
    expect(() => parseNutrientCell(-1)).toThrow();
    expect(() => parseNutrientCell(true)).toThrow();
  });
});

function sheet(rows: Cell[][]): Cell[][] {
  const header: Cell[] = ['ID', 'ID V 4.0', 'ID SwissFIR', 'Nome', 'Sinonimi', 'Categoria', 'Densità', 'Unità di riferimento'];
  for (const key of NUTRIENT_KEYS) header.push(NUTRIENT_COLUMNS[key], 'Deduzione del valore', 'Fonte');
  return [['Banca dati svizzera dei valori nutritivi – Alimenti generici V 7.1 (01.07.2026)'], [], header, ...rows];
}

function row(id: number, name: string, values: Cell[], extra: { syn?: string; cat?: string; density?: number } = {}): Cell[] {
  const r: Cell[] = [id, null, null, name, extra.syn ?? null, extra.cat ?? 'Frutta/Frutta fresca', extra.density ?? null, 'per 100 g di parte edibile'];
  for (const v of values) r.push(v, '-', null);
  return r;
}

describe('conversione del foglio', () => {
  it('converte righe, qualificatori, sinonimi e densità', () => {
    const { foods, stats } = convertSheet(
      sheet([
        row(2, 'Mela, cruda', [52, 0.3, 11.4, 10.3, 0.2, 'tr.', 2.4, 0]),
        row(1, 'Aceto', [21, 0.1, 0.7, 0.3, 0, 0, '<0.2', 'nd'], { syn: 'Aceto di vino;Aceto bianco', cat: 'Diversi/Sale;Altro/X', density: 1.01 }),
      ]),
    );
    expect(foods.map((f) => f.name)).toEqual(['Aceto', 'Mela, cruda']);
    const aceto = foods[0];
    expect(aceto).toEqual({
      id: 1,
      name: 'Aceto',
      syn: ['Aceto di vino', 'Aceto bianco'],
      cat: 'Diversi/Sale',
      density: 1.01,
      v: [21, 0.1, 0.7, 0.3, 0, 0, 0, null],
      q: { fiber: '<0.2' },
    });
    expect(foods[1]?.q).toEqual({ satFat: 'tr' });
    expect(stats).toMatchObject({ rows: 2, traces: 1, lessThan: 1, withDensity: 1 });
    expect(stats.missing.salt).toBe(1);
  });

  it('si ferma se manca una colonna attesa', () => {
    const rows = sheet([row(1, 'Mela', [52, 0, 0, 0, 0, 0, 0, 0])]);
    const header = rows[2] ?? [];
    header[header.indexOf('Proteine (g)')] = 'Proteine totali (g)';
    expect(() => convertSheet(rows)).toThrow(/Proteine \(g\)/);
  });

  it('si ferma su ID duplicati o unità diverse da 100 g', () => {
    expect(() => convertSheet(sheet([row(1, 'A', [1, 1, 1, 1, 1, 1, 1, 1]), row(1, 'B', [1, 1, 1, 1, 1, 1, 1, 1])]))).toThrow(/duplicato/);
    const r = row(1, 'Latte', [64, 3, 5, 5, 3.5, 2, 0, 0.1]);
    r[7] = 'per 100 ml';
    expect(() => convertSheet(sheet([r]))).toThrow(/unità di riferimento/);
  });
});
