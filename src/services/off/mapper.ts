import type { Basis, Portion } from '../../domain/foods';
import type { OffProductData } from '../../domain/offProduct';
import { emptyNutrients, type NutrientKey, type Qualifiers } from '../../domain/nutrients';
import type { OffApiProduct, OffNutrientSet, OffSearchHit } from './schema';

export type { OffProductData };

const OFF_NAMES: Record<Exclude<NutrientKey, 'kcal'>, string> = {
  protein: 'proteins',
  carbs: 'carbohydrates',
  sugars: 'sugars',
  fat: 'fat',
  satFat: 'saturated-fat',
  fiber: 'fiber',
  salt: 'salt',
};

/** 1 kcal = 4,184 kJ (caloria termochimica). */
export const KJ_PER_KCAL = 4.184;
/** Reg. (UE) 1169/2011, allegato I, punto 11: sale = sodio × 2,5. */
export const SALT_PER_SODIUM = 2.5;

function grams(value: number, unit: string | undefined): number | null {
  switch ((unit ?? 'g').toLowerCase()) {
    case 'g':
      return value;
    case 'mg':
      return value / 1000;
    case 'µg':
    case 'μg':
    case 'mcg':
      return value / 1_000_000;
    default:
      return null;
  }
}

type Entry = NonNullable<OffNutrientSet['nutrients']>[string];

function readEntry(entry: Entry | undefined): { value: number; lessThan: boolean } | null {
  if (!entry || entry.value === null || entry.value === undefined || entry.value < 0) return null;
  const modifier = entry.modifier?.trim();
  return { value: entry.value, lessThan: modifier === '<' || modifier === '≤' || modifier === '<=' };
}

function setHasData(set: OffNutrientSet | undefined): boolean {
  const n = set?.nutrients;
  if (!n) return false;
  return ['energy-kcal', 'energy-kj', 'energy', 'proteins', 'carbohydrates', 'fat'].some((k) => readEntry(n[k]) !== null);
}

function basisOfSet(set: OffNutrientSet): Basis | null {
  const unit = set.per_unit === 'ml' || set.per === '100ml' ? 'ml' : set.per_unit === 'g' || set.per === '100g' ? 'g' : null;
  if (!unit) return null;
  const amount = set.per_quantity ?? (set.per === '100g' || set.per === '100ml' ? 100 : null);
  return amount && amount > 0 ? { unit, amount } : null;
}

/**
 * Sceglie la tabella nutrizionale: prima quella dell'etichetta per 100 g/ml nell'unità in cui il prodotto
 * è venduto (es. 100 ml per una bibita), poi quella aggregata da Open Food Facts, poi altre dell'etichetta.
 */
function chooseSet(p: OffApiProduct): { set: OffNutrientSet; basis: Basis; label: string } | null {
  const soldIn = p.product_quantity_unit === 'ml' ? 'ml' : p.product_quantity_unit === 'g' ? 'g' : null;
  const packaging = (p.nutrition?.input_sets ?? []).filter(
    (s) => s.source === 'packaging' && (s.preparation ?? 'as_sold') === 'as_sold' && setHasData(s),
  );
  const candidates: { set: OffNutrientSet | undefined; label: string; accept: (b: Basis) => boolean }[] = [
    { set: packaging.find((s) => basisOfSet(s)?.amount === 100 && basisOfSet(s)?.unit === soldIn), label: 'etichetta', accept: () => true },
    { set: p.nutrition?.aggregated_set, label: 'dati aggregati di Open Food Facts', accept: (b) => b.amount === 100 },
    { set: packaging.find((s) => basisOfSet(s)?.amount === 100), label: 'etichetta', accept: () => true },
    { set: packaging.find((s) => s.per === 'serving'), label: 'etichetta, per porzione', accept: () => true },
  ];
  for (const c of candidates) {
    if (!c.set || !setHasData(c.set) || (c.set.preparation ?? 'as_sold') !== 'as_sold') continue;
    const basis = basisOfSet(c.set);
    if (basis && c.accept(basis)) return { set: c.set, basis, label: c.label };
  }
  return null;
}

function firstBrand(brands: string | string[] | undefined): string | undefined {
  const list = Array.isArray(brands) ? brands : (brands ?? '').split(',');
  const first = list.map((b) => b.replace(/^[a-z]{2}:/, '').trim()).find((b) => b.length > 0);
  return first;
}

function productName(p: { product_name_it?: string | undefined; product_name?: string | undefined; generic_name_it?: string | undefined; generic_name?: string | undefined }, barcode: string): string {
  return [p.product_name_it, p.product_name, p.generic_name_it, p.generic_name].map((s) => s?.trim()).find((s) => s) ?? `Prodotto ${barcode}`;
}

export function mapOffProduct(p: OffApiProduct, barcode: string): OffProductData {
  const nutrients = emptyNutrients();
  const qualifiers: Qualifiers = {};
  const notes: string[] = [];
  const chosen = chooseSet(p);
  const basis: Basis = chosen?.basis ?? { unit: p.product_quantity_unit === 'ml' ? 'ml' : 'g', amount: 100 };

  if (chosen) {
    const n = chosen.set.nutrients ?? {};
    notes.push(`Valori presi da: ${chosen.label}.`);
    const kcal = readEntry(n['energy-kcal']);
    if (kcal && (n['energy-kcal']?.unit ?? 'kcal').toLowerCase() === 'kcal') nutrients.kcal = kcal.value;
    else {
      const kj = readEntry(n['energy-kj']) ?? readEntry(n.energy);
      if (kj) {
        nutrients.kcal = kj.value / KJ_PER_KCAL;
        notes.push('Calorie calcolate dai kJ (1 kcal = 4,184 kJ).');
      }
    }
    for (const key of Object.keys(OFF_NAMES) as (keyof typeof OFF_NAMES)[]) {
      const entry = n[OFF_NAMES[key]];
      const read = readEntry(entry);
      if (!read) continue;
      const value = grams(read.value, entry?.unit);
      if (value === null) {
        notes.push(`Unità sconosciuta per ${OFF_NAMES[key]}: valore ignorato.`);
        continue;
      }
      if (read.lessThan) {
        nutrients[key] = 0;
        qualifiers[key] = `<${String(value)}`;
      } else nutrients[key] = value;
    }
    if (nutrients.salt === null) {
      const sodiumEntry = n.sodium;
      const sodium = readEntry(sodiumEntry);
      const g = sodium ? grams(sodium.value, sodiumEntry?.unit) : null;
      if (g !== null) {
        nutrients.salt = g * SALT_PER_SODIUM;
        notes.push('Sale calcolato dal sodio (sale = sodio × 2,5, Reg. UE 1169/2011).');
      }
    }
  } else {
    notes.push('Open Food Facts non ha valori nutrizionali per questo prodotto.');
  }

  const portions: Portion[] = [];
  if (basis.amount !== 100) portions.push({ label: 'porzione', amount: basis.amount });
  const servingUnit = p.serving_quantity_unit ?? p.product_quantity_unit;
  if (p.serving_quantity && p.serving_quantity > 0 && servingUnit === basis.unit && !portions.some((x) => x.amount === p.serving_quantity)) {
    portions.push({ label: 'porzione', amount: p.serving_quantity });
  }
  if (p.product_quantity && p.product_quantity > 0 && p.product_quantity_unit === basis.unit && !portions.some((x) => x.amount === p.product_quantity)) {
    portions.push({ label: 'confezione', amount: p.product_quantity });
  }

  const data: OffProductData = {
    barcode,
    name: productName(p, barcode),
    basis,
    nutrients,
    portions,
    notes,
    lastModified: p.last_modified_t ?? null,
  };
  const brand = firstBrand(p.brands);
  if (brand) data.brand = brand;
  if (p.quantity?.trim()) data.quantity = p.quantity.trim();
  if (Object.keys(qualifiers).length > 0) data.qualifiers = qualifiers;
  if (p.categories_tags && p.categories_tags.length > 0) data.categories = p.categories_tags.slice(0, 8);
  return data;
}

export interface OffSearchResult {
  barcode: string;
  name: string;
  brand?: string;
  quantity?: string;
  /** kcal per 100 g/ml come indicate nel risultato di ricerca (anteprima). */
  kcal: number | null;
}

export function mapSearchHit(hit: OffSearchHit): OffSearchResult | null {
  if (!/^\d{6,14}$/.test(hit.code)) return null;
  const n = hit.nutriments ?? {};
  const kcalRaw = n['energy-kcal_100g'];
  const kjRaw = n['energy-kj_100g'];
  const kcal = typeof kcalRaw === 'number' ? kcalRaw : typeof kjRaw === 'number' ? kjRaw / KJ_PER_KCAL : null;
  const result: OffSearchResult = { barcode: hit.code, name: productName(hit, hit.code), kcal };
  const brand = firstBrand(hit.brands);
  if (brand) result.brand = brand;
  if (hit.quantity?.trim()) result.quantity = hit.quantity.trim();
  return result;
}
