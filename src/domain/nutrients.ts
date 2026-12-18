/**
 * Valori nutrizionali. Questo file non ha dipendenze: lo usano sia l'app sia gli script Node.
 *
 * Regole:
 * - un valore mancante è `null` e non diventa mai 0;
 * - "tracce" e "< x" valgono 0 nei calcoli ma il qualificatore originale resta e si mostra;
 * - nessun arrotondamento qui: si arrotonda solo in visualizzazione.
 */

export const NUTRIENT_KEYS = ['kcal', 'protein', 'carbs', 'sugars', 'fat', 'satFat', 'fiber', 'salt'] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

export type Nutrients = Record<NutrientKey, number | null>;

/** "tr" = tracce; "<0.6" = inferiore a 0,6 (punto decimale, come nella fonte). */
export type Qualifier = 'tr' | `<${string}`;
export type Qualifiers = Partial<Record<NutrientKey, Qualifier>>;

export interface NutrientInfo {
  label: string;
  short: string;
  unit: 'kcal' | 'g';
  /** Decimali mostrati. */
  decimals: number;
}

export const NUTRIENT_INFO: Record<NutrientKey, NutrientInfo> = {
  kcal: { label: 'Energia', short: 'kcal', unit: 'kcal', decimals: 0 },
  protein: { label: 'Proteine', short: 'Prot.', unit: 'g', decimals: 1 },
  carbs: { label: 'Carboidrati', short: 'Carb.', unit: 'g', decimals: 1 },
  sugars: { label: 'di cui zuccheri', short: 'Zucch.', unit: 'g', decimals: 1 },
  fat: { label: 'Grassi', short: 'Grassi', unit: 'g', decimals: 1 },
  satFat: { label: 'di cui saturi', short: 'Saturi', unit: 'g', decimals: 1 },
  fiber: { label: 'Fibre', short: 'Fibre', unit: 'g', decimals: 1 },
  salt: { label: 'Sale', short: 'Sale', unit: 'g', decimals: 2 },
};

export function emptyNutrients(): Nutrients {
  return { kcal: null, protein: null, carbs: null, sugars: null, fat: null, satFat: null, fiber: null, salt: null };
}

/** Moltiplica tutti i valori per un fattore; i null restano null. */
export function scaleNutrients(n: Nutrients, factor: number): Nutrients {
  const out = emptyNutrients();
  for (const key of NUTRIENT_KEYS) {
    const v = n[key];
    out[key] = v === null ? null : v * factor;
  }
  return out;
}

export interface NutrientTotal {
  /** Somma dei valori noti. */
  value: number;
  /** true se almeno una voce non ha il valore: il totale è "almeno value". */
  incomplete: boolean;
  /** true se nessuna voce ha il valore. */
  unknown: boolean;
}

export type NutrientTotals = Record<NutrientKey, NutrientTotal>;

export function emptyTotals(): NutrientTotals {
  const out = {} as NutrientTotals;
  for (const key of NUTRIENT_KEYS) out[key] = { value: 0, incomplete: false, unknown: false };
  return out;
}

/** Somma più voci. Un valore mancante rende il totale "incompleto" ma non lo azzera. */
export function sumNutrients(list: readonly Nutrients[]): NutrientTotals {
  const out = emptyTotals();
  for (const key of NUTRIENT_KEYS) {
    let known = 0;
    for (const n of list) {
      const v = n[key];
      if (v === null) out[key].incomplete = true;
      else {
        out[key].value += v;
        known++;
      }
    }
    out[key].unknown = list.length > 0 && known === 0;
  }
  return out;
}

/**
 * Fattori di conversione energetica del Regolamento (UE) n. 1169/2011, allegato XIV (kcal/g).
 * Usati per stimare le kcal dai macronutrienti e segnalare dati incoerenti.
 */
export const ENERGY_FACTORS = { carbs: 4, protein: 4, fat: 9, fiber: 2, alcohol: 7 } as const;

/** kcal stimate dai macronutrienti, o null se manca uno dei tre principali. */
export function estimateKcal(n: Pick<Nutrients, 'protein' | 'carbs' | 'fat' | 'fiber'>): number | null {
  if (n.protein === null || n.carbs === null || n.fat === null) return null;
  return (
    n.protein * ENERGY_FACTORS.protein +
    n.carbs * ENERGY_FACTORS.carbs +
    n.fat * ENERGY_FACTORS.fat +
    (n.fiber ?? 0) * ENERGY_FACTORS.fiber
  );
}
