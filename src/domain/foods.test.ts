import { describe, expect, it } from 'vitest';
import { describeQuantity, normalizeText, nutrientsFor, snapshotOf, toBaseAmount, unitOptions, type Food } from './foods';
import { emptyNutrients, sumNutrients, type Nutrients } from './nutrients';

function nutrients(partial: Partial<Nutrients>): Nutrients {
  return { ...emptyNutrients(), ...partial };
}

const mela: Food = {
  ref: 'usav:1',
  source: 'usav',
  name: 'Mela, cruda',
  basis: { unit: 'g', amount: 100 },
  nutrients: nutrients({ kcal: 52, protein: 0.3, carbs: 11.4, fat: 0.2, fiber: 2.4 }),
  density: null,
  portions: [{ label: 'mela media', amount: 150 }],
};

const latte: Food = {
  ref: 'usav:2',
  source: 'usav',
  name: 'Latte intero',
  basis: { unit: 'g', amount: 100 },
  nutrients: nutrients({ kcal: 64, protein: 3.3, carbs: 4.8, fat: 3.6, fiber: 0, sugars: null }),
  density: 1.03,
  portions: [],
};

const barretta: Food = {
  ref: 'custom:x',
  source: 'custom',
  name: 'Barretta',
  basis: { unit: 'porzione', amount: 1 },
  nutrients: nutrients({ kcal: 180, protein: 10 }),
  density: null,
  portions: [],
};

describe('quantità e unità', () => {
  it('grammi su base 100 g', () => {
    expect(toBaseAmount(mela, { amount: 150, unit: 'g' })).toBe(150);
    expect(nutrientsFor(mela, { amount: 150, unit: 'g' }).kcal).toBeCloseTo(78);
  });

  it('porzioni con peso', () => {
    expect(toBaseAmount(mela, { amount: 2, unit: 'porzione', portion: { label: 'mela media', amount: 150 } })).toBe(300);
    expect(nutrientsFor(mela, { amount: 0.5, unit: 'porzione', portion: { label: 'mela media', amount: 150 } }).kcal).toBeCloseTo(39);
  });

  it('ml convertiti solo con densità nota', () => {
    expect(toBaseAmount(mela, { amount: 100, unit: 'ml' })).toBeNull();
    expect(nutrientsFor(mela, { amount: 100, unit: 'ml' }).kcal).toBeNull();
    expect(toBaseAmount(latte, { amount: 200, unit: 'ml' })).toBeCloseTo(206);
    expect(nutrientsFor(latte, { amount: 200, unit: 'ml' }).kcal).toBeCloseTo(131.84);
  });

  it('alimenti per porzione senza peso', () => {
    expect(nutrientsFor(barretta, { amount: 2, unit: 'porzione' }).kcal).toBe(360);
    expect(toBaseAmount(barretta, { amount: 40, unit: 'g' })).toBeNull();
  });

  it('i valori mancanti restano null dopo il calcolo', () => {
    const n = nutrientsFor(latte, { amount: 250, unit: 'g' });
    expect(n.sugars).toBeNull();
    expect(n.fiber).toBe(0);
  });

  it('rifiuta quantità non valide', () => {
    expect(toBaseAmount(mela, { amount: Number.NaN, unit: 'g' })).toBeNull();
    expect(toBaseAmount(mela, { amount: -5, unit: 'g' })).toBeNull();
  });

  it('propone le unità disponibili', () => {
    expect(unitOptions(mela).map((o) => o.label)).toEqual(['g', 'mela media']);
    expect(unitOptions(latte).map((o) => o.label)).toEqual(['g', 'ml']);
    expect(unitOptions(barretta).map((o) => o.label)).toEqual(['porzioni']);
  });

  it('descrive la quantità', () => {
    const f = (n: number) => String(n).replace('.', ',');
    expect(describeQuantity({ amount: 150, unit: 'g' }, 'g', f)).toBe('150 g');
    expect(describeQuantity({ amount: 2, unit: 'porzione', portion: { label: 'fetta', amount: 30 } }, 'g', f)).toBe('2 × fetta (30 g)');
    expect(describeQuantity({ amount: 1, unit: 'porzione' }, 'porzione', f)).toBe('1 porzione');
  });
});

describe('totali', () => {
  it('somma i valori noti e segnala quelli mancanti', () => {
    const t = sumNutrients([nutrients({ kcal: 100, sugars: 5 }), nutrients({ kcal: 50, sugars: null })]);
    expect(t.kcal).toEqual({ value: 150, incomplete: false, unknown: false });
    expect(t.sugars).toEqual({ value: 5, incomplete: true, unknown: false });
    expect(t.salt).toEqual({ value: 0, incomplete: true, unknown: true });
  });
});

describe('copia per il diario', () => {
  it('è indipendente dall’alimento originale', () => {
    const food: Food = { ...structuredClone(mela), synonyms: ['Pomo'] };
    const snap = snapshotOf(food);
    food.nutrients.kcal = 999;
    food.portions.push({ label: 'altra', amount: 1 });
    expect(snap.nutrients.kcal).toBe(52);
    expect(snap.portions).toHaveLength(1);
    expect('synonyms' in snap).toBe(false);
  });
});

describe('normalizzazione del testo', () => {
  it('ignora accenti, maiuscole e punteggiatura', () => {
    expect(normalizeText('Caffè, CRUDO à la Crème')).toBe('caffe crudo a la creme');
  });
});
