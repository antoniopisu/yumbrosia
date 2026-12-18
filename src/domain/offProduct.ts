import type { Basis, Portion } from './foods';
import type { Nutrients, Qualifiers } from './nutrients';

/** Dati di un prodotto Open Food Facts, già convertiti nel formato dell'app (senza correzioni locali). */
export interface OffProductData {
  barcode: string;
  name: string;
  brand?: string;
  quantity?: string;
  basis: Basis;
  nutrients: Nutrients;
  qualifiers?: Qualifiers;
  portions: Portion[];
  /** Note sui dati: quale tabella nutrizionale è stata usata e quali conversioni sono state fatte. */
  notes: string[];
  categories?: string[];
  /** Ultima modifica su Open Food Facts (secondi Unix), se nota. */
  lastModified: number | null;
}
