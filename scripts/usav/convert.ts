/**
 * Conversione pura delle righe dell'Excel USAV nel formato compatto dell'app.
 * Nessun I/O: testata in scripts/usav/convert.test.ts.
 */
import { NUTRIENT_KEYS, type NutrientKey, type Qualifier } from '../../src/domain/nutrients.ts';

/** Intestazioni (versione italiana) delle colonne lette, per nutriente. */
export const NUTRIENT_COLUMNS: Record<NutrientKey, string> = {
  kcal: 'Energia, kilocalorie (kcal)',
  protein: 'Proteine (g)',
  carbs: 'Glucidi, disponibili (g)',
  sugars: 'Zuccheri (g)',
  fat: 'Lipidi, totali (g)',
  satFat: 'Acidi grassi, saturi (g)',
  fiber: 'Fibra alimentare (g)',
  salt: 'Sale (NaCl) (g)',
};

export const BASE_COLUMNS = {
  id: 'ID',
  name: 'Nome',
  synonyms: 'Sinonimi',
  category: 'Categoria',
  density: 'Densità',
  unit: 'Unità di riferimento',
} as const;

export const EXPECTED_UNIT = 'per 100 g di parte edibile';

export type Cell = string | number | boolean | Date | null | undefined;

export interface ParsedValue {
  /** Valore usato nei calcoli: null se mancante ("nd"), 0 per tracce e "< x". */
  value: number | null;
  qualifier?: Qualifier;
}

/** Interpreta una cella di valore nutrizionale. Lancia un errore per formati sconosciuti. */
export function parseNutrientCell(cell: Cell): ParsedValue {
  if (cell === null || cell === undefined || cell === '') return { value: null };
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell) || cell < 0) throw new Error(`Valore numerico non valido: ${cell}`);
    return { value: cell };
  }
  if (typeof cell === 'string') {
    const text = cell.trim();
    if (text === 'nd' || text === 'n.d.' || text === '-') return { value: null };
    if (text === 'tr.' || text === 'tr') return { value: 0, qualifier: 'tr' };
    const lt = /^<\s*(\d+(?:[.,]\d+)?)$/.exec(text);
    if (lt?.[1]) return { value: 0, qualifier: `<${lt[1].replace(',', '.')}` };
    const num = /^\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : Number.NaN;
    if (Number.isFinite(num)) return { value: num };
  }
  throw new Error(`Formato di valore sconosciuto: ${JSON.stringify(cell)}`);
}

export interface ConvertedFood {
  id: number;
  name: string;
  syn?: string[];
  cat: string;
  density: number | null;
  v: (number | null)[];
  q?: Partial<Record<NutrientKey, Qualifier>>;
}

export interface ConversionResult {
  foods: ConvertedFood[];
  stats: {
    rows: number;
    missing: Record<NutrientKey, number>;
    traces: number;
    lessThan: number;
    withDensity: number;
  };
}

function columnIndex(header: readonly Cell[], title: string): number {
  const idx = header.findIndex((h) => typeof h === 'string' && h.trim() === title);
  if (idx === -1) throw new Error(`Colonna "${title}" non trovata: il formato del file è cambiato?`);
  return idx;
}

/** Trova la riga di intestazione (quella che inizia con "ID" e contiene "Nome"). */
export function findHeaderRow(rows: readonly (readonly Cell[])[]): number {
  const idx = rows.findIndex((r) => r[0] === BASE_COLUMNS.id && r.includes(BASE_COLUMNS.name));
  if (idx === -1) throw new Error('Riga di intestazione non trovata');
  return idx;
}

function splitSynonyms(cell: Cell): string[] | undefined {
  if (typeof cell !== 'string') return undefined;
  const list = cell
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return list.length > 0 ? list : undefined;
}

export function convertSheet(rows: readonly (readonly Cell[])[]): ConversionResult {
  const headerRow = findHeaderRow(rows);
  const header = rows[headerRow] ?? [];
  const col = {
    id: columnIndex(header, BASE_COLUMNS.id),
    name: columnIndex(header, BASE_COLUMNS.name),
    synonyms: columnIndex(header, BASE_COLUMNS.synonyms),
    category: columnIndex(header, BASE_COLUMNS.category),
    density: columnIndex(header, BASE_COLUMNS.density),
    unit: columnIndex(header, BASE_COLUMNS.unit),
  };
  const nutrientCols = NUTRIENT_KEYS.map((key) => columnIndex(header, NUTRIENT_COLUMNS[key]));

  const missing = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, 0])) as Record<NutrientKey, number>;
  let traces = 0;
  let lessThan = 0;
  const foods: ConvertedFood[] = [];
  const seen = new Set<number>();

  for (const [offset, row] of rows.slice(headerRow + 1).entries()) {
    if (row.every((c) => c === null || c === undefined || c === '')) continue;
    const line = headerRow + offset + 2; // numero di riga come in Excel
    const id = row[col.id];
    const name = row[col.name];
    if (typeof id !== 'number' || !Number.isInteger(id)) throw new Error(`Riga ${line}: ID non valido`);
    if (seen.has(id)) throw new Error(`Riga ${line}: ID ${id} duplicato`);
    seen.add(id);
    if (typeof name !== 'string' || name.trim() === '') throw new Error(`Riga ${line}: nome mancante`);
    const unit = row[col.unit];
    if (unit !== EXPECTED_UNIT) throw new Error(`Riga ${line}: unità di riferimento inattesa ${JSON.stringify(unit)}`);
    const category = row[col.category];
    if (typeof category !== 'string' || category.trim() === '') throw new Error(`Riga ${line}: categoria mancante`);
    const density = row[col.density];
    if (density !== null && density !== undefined && (typeof density !== 'number' || density <= 0)) {
      throw new Error(`Riga ${line}: densità non valida ${JSON.stringify(density)}`);
    }

    const v: (number | null)[] = [];
    const q: Partial<Record<NutrientKey, Qualifier>> = {};
    NUTRIENT_KEYS.forEach((key, i) => {
      let parsed: ParsedValue;
      try {
        parsed = parseNutrientCell(row[nutrientCols[i] ?? -1]);
      } catch (error) {
        throw new Error(`Riga ${line}, ${NUTRIENT_COLUMNS[key]}: ${(error as Error).message}`, { cause: error });
      }
      v.push(parsed.value);
      if (parsed.value === null) missing[key]++;
      if (parsed.qualifier) {
        q[key] = parsed.qualifier;
        if (parsed.qualifier === 'tr') traces++;
        else lessThan++;
      }
    });

    const food: ConvertedFood = {
      id,
      name: name.trim(),
      cat: (category.split(';')[0] ?? category).trim(),
      density: typeof density === 'number' ? density : null,
      v,
    };
    const syn = splitSynonyms(row[col.synonyms]);
    if (syn) food.syn = syn;
    if (Object.keys(q).length > 0) food.q = q;
    foods.push(food);
  }

  foods.sort((a, b) => a.name.localeCompare(b.name, 'it'));
  return {
    foods,
    stats: { rows: foods.length, missing, traces, lessThan, withDensity: foods.filter((f) => f.density !== null).length },
  };
}
