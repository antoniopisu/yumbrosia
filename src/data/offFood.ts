import type { Food } from '../domain/foods';
import type { OffProductRow } from './types';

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
