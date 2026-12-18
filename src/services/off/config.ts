/**
 * Open Food Facts: unico servizio esterno dell'app, contattato solo su richiesta dell'utente
 * (ricerca con pulsante/Invio o codice a barre). Fonti verificate il 18/12/2026 (vedi CLAUDE.md).
 */
export const OFF_PRODUCT_HOST = 'https://world.openfoodfacts.org';
export const OFF_SEARCH_HOST = 'https://search.openfoodfacts.org';

/** API v3 consigliata dalla documentazione; v3.6 espone i nutrienti con unità e riferimento espliciti. */
export const OFF_API_VERSION = 'v3.6';

/**
 * Identificazione dell'app: il browser non permette di cambiare lo User-Agent, quindi si usa
 * l'intestazione X-User-Agent, ammessa dal CORS di Open Food Facts e letta dal loro server.
 * Contiene solo nome, versione e indirizzo del repository: nessun dato personale.
 */
export const OFF_CLIENT_ID = `Yumbrosia/${__APP_VERSION__} (https://github.com/antoniopisu/yumbrosia)`;

/** Limiti ufficiali per IP: 15 letture prodotto e 10 ricerche al minuto. Teniamo un margine. */
export const RATE_LIMITS = {
  product: { max: 14, windowMs: 60_000 },
  search: { max: 9, windowMs: 60_000 },
} as const;

export const REQUEST_TIMEOUT_MS = 10_000;

export const PRODUCT_FIELDS = [
  'code',
  'product_name',
  'product_name_it',
  'generic_name',
  'generic_name_it',
  'brands',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'serving_quantity',
  'serving_quantity_unit',
  'categories_tags',
  'last_modified_t',
  'nutrition',
].join(',');

export const SEARCH_FIELDS = [
  'code',
  'product_name',
  'product_name_it',
  'brands',
  'quantity',
  'product_quantity_unit',
  'nutriments',
].join(',');

export const OFF_ATTRIBUTION = 'Contiene dati da Open Food Facts, disponibili con licenza Open Database License (ODbL).';
export const OFF_LICENSE_URL = 'https://opendatacommons.org/licenses/odbl/1-0/';

export function offProductUrl(barcode: string): string {
  return `${OFF_PRODUCT_HOST}/product/${encodeURIComponent(barcode)}`;
}
