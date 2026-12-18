import { scaleNutrients, emptyNutrients, type Nutrients, type Qualifiers } from './nutrients';

export type FoodSource = 'usav' | 'custom' | 'off' | 'recipe';

export const SOURCE_LABEL: Record<FoodSource, string> = {
  usav: 'Banca dati svizzera',
  custom: 'Personale',
  off: 'Open Food Facts',
  recipe: 'Ricetta',
};

/** Unità a cui si riferiscono i valori nutrizionali di un alimento. */
export type BaseUnit = 'g' | 'ml' | 'porzione';

/** I valori nutrizionali valgono per `amount` × `unit` (es. 100 g, 100 ml, 40 g, 1 porzione). */
export interface Basis {
  unit: BaseUnit;
  amount: number;
}

/** Porzione con nome, espressa nell'unità di base (g o ml). Es. "1 vasetto" = 125 g. */
export interface Portion {
  label: string;
  amount: number;
}

export interface Food {
  /** Riferimento univoco "fonte:id", es. "usav:414". */
  ref: string;
  source: FoodSource;
  name: string;
  brand?: string;
  synonyms?: string[];
  /** "Categoria/Sottocategoria". */
  category?: string;
  basis: Basis;
  nutrients: Nutrients;
  qualifiers?: Qualifiers;
  /** g/ml, se nota: permette di convertire tra grammi e millilitri. */
  density: number | null;
  portions: Portion[];
  /** Versione della fonte (es. "7.1" per la banca dati svizzera). */
  sourceVersion?: string;
}

export type QuantityUnit = 'g' | 'ml' | 'porzione';

export interface Quantity {
  amount: number;
  unit: QuantityUnit;
  /** Per unit = 'porzione' su alimenti a peso: la porzione scelta. */
  portion?: Portion;
}

/** Copia dei dati di un alimento salvata in ogni voce del diario: lo storico non cambia se l'alimento cambia. */
export type FoodSnapshot = Omit<Food, 'synonyms'>;

export function snapshotOf(food: Food): FoodSnapshot {
  const { synonyms: _synonyms, ...rest } = food;
  return structuredClone(rest);
}

/** Quantità espressa nell'unità di base dell'alimento, o null se non convertibile (es. ml senza densità). */
export function toBaseAmount(food: Pick<Food, 'basis' | 'density'>, quantity: Quantity): number | null {
  if (!(quantity.amount >= 0) || !Number.isFinite(quantity.amount)) return null;
  const { basis, density } = food;
  if (basis.unit === 'porzione') {
    return quantity.unit === 'porzione' && !quantity.portion ? quantity.amount * basis.amount : null;
  }
  if (quantity.unit === 'porzione') {
    return quantity.portion ? quantity.amount * quantity.portion.amount : null;
  }
  if (quantity.unit === basis.unit) return quantity.amount;
  if (density === null || density <= 0) return null;
  // g → ml: ml = g / densità; ml → g: g = ml × densità
  return quantity.unit === 'g' ? quantity.amount / density : quantity.amount * density;
}

/** Valori nutrizionali per una quantità. Tutti null se la quantità non è convertibile. */
export function nutrientsFor(food: Pick<Food, 'basis' | 'density' | 'nutrients'>, quantity: Quantity): Nutrients {
  const base = toBaseAmount(food, quantity);
  if (base === null || food.basis.amount <= 0) return emptyNutrients();
  return scaleNutrients(food.nutrients, base / food.basis.amount);
}

export interface UnitOption {
  key: string;
  label: string;
  quantity: (amount: number) => Quantity;
  /** Quantità proposta all'apertura. */
  defaultAmount: number;
}

/** Unità tra cui scegliere per un alimento: g/ml (con densità nota anche l'altra) e porzioni. */
export function unitOptions(food: Pick<Food, 'basis' | 'density' | 'portions'>): UnitOption[] {
  const { basis, density, portions } = food;
  if (basis.unit === 'porzione') {
    return [{ key: 'porzione', label: 'porzioni', quantity: (amount) => ({ amount, unit: 'porzione' }), defaultAmount: 1 }];
  }
  const options: UnitOption[] = [
    { key: basis.unit, label: basis.unit, quantity: (amount) => ({ amount, unit: basis.unit }), defaultAmount: 100 },
  ];
  if (density !== null && density > 0) {
    const other = basis.unit === 'g' ? 'ml' : 'g';
    options.push({ key: other, label: other, quantity: (amount) => ({ amount, unit: other }), defaultAmount: 100 });
  }
  portions.forEach((portion, i) => {
    options.push({
      key: `porzione:${i}`,
      label: portion.label,
      quantity: (amount) => ({ amount, unit: 'porzione', portion }),
      defaultAmount: 1,
    });
  });
  return options;
}

/** Testo della quantità, es. "150 g", "2 × fetta (30 g)", "1 porzione". */
export function describeQuantity(quantity: Quantity, basisUnit: BaseUnit, format: (n: number) => string): string {
  if (quantity.unit !== 'porzione') return `${format(quantity.amount)} ${quantity.unit}`;
  if (!quantity.portion) return `${format(quantity.amount)} ${quantity.amount === 1 ? 'porzione' : 'porzioni'}`;
  const p = quantity.portion;
  const prefix = quantity.amount === 1 ? '' : `${format(quantity.amount)} × `;
  return `${prefix}${p.label} (${format(p.amount)} ${basisUnit})`;
}

/** Normalizza un testo per la ricerca: minuscole, senza accenti né punteggiatura. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
