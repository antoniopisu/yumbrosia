import {
  OFF_API_VERSION,
  OFF_CLIENT_ID,
  OFF_PRODUCT_HOST,
  OFF_SEARCH_HOST,
  PRODUCT_FIELDS,
  RATE_LIMITS,
  REQUEST_TIMEOUT_MS,
  SEARCH_FIELDS,
} from './config';
import { mapOffProduct, mapSearchHit, type OffProductData, type OffSearchResult } from './mapper';
import { RateLimiter } from './rateLimiter';
import { productResponseSchema, saSearchResponseSchema, v1SearchResponseSchema } from './schema';

export type OffErrorKind = 'offline' | 'rate-limited' | 'timeout' | 'unavailable' | 'invalid' | 'http';

export class OffError extends Error {
  constructor(
    readonly kind: OffErrorKind,
    message: string,
    readonly retryInMs?: number,
  ) {
    super(message);
    this.name = 'OffError';
  }
}

/** Messaggio da mostrare all'utente per ogni tipo di errore. */
export function offErrorMessage(error: unknown): string {
  if (!(error instanceof OffError)) return 'Qualcosa è andato storto con Open Food Facts.';
  switch (error.kind) {
    case 'offline':
      return 'Sei offline: Open Food Facts non è raggiungibile. Puoi cercare tra gli alimenti salvati o crearne uno.';
    case 'rate-limited':
      return `Troppe richieste in poco tempo: riprova tra ${Math.max(1, Math.ceil((error.retryInMs ?? 60_000) / 1000))} secondi.`;
    case 'timeout':
      return 'Open Food Facts non ha risposto in tempo. Riprova tra poco.';
    case 'unavailable':
      return 'Open Food Facts non è disponibile in questo momento. Riprova più tardi.';
    case 'invalid':
      return 'Open Food Facts ha risposto con dati non validi.';
    case 'http':
      return error.message;
  }
}

export type ProductLookup = { status: 'found'; data: OffProductData } | { status: 'not-found' };

export interface OffClientDeps {
  fetch?: typeof fetch;
  online?: () => boolean;
  now?: () => number;
  timeoutMs?: number;
}

export function createOffClient(deps: OffClientDeps = {}) {
  const doFetch = deps.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const online = deps.online ?? (() => navigator.onLine);
  const now = deps.now ?? (() => Date.now());
  const timeoutMs = deps.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const limiters = {
    product: new RateLimiter(RATE_LIMITS.product.max, RATE_LIMITS.product.windowMs, now),
    search: new RateLimiter(RATE_LIMITS.search.max, RATE_LIMITS.search.windowMs, now),
  };

  async function request(url: string, kind: 'product' | 'search', external?: AbortSignal): Promise<Response> {
    if (!online()) throw new OffError('offline', 'offline');
    const slot = limiters[kind].tryAcquire();
    if (!slot.ok) throw new OffError('rate-limited', 'limite locale', slot.retryInMs);

    const controller = new AbortController();
    const state = { timedOut: false };
    const timer = setTimeout(() => {
      state.timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onAbort = () => controller.abort();
    external?.addEventListener('abort', onAbort);
    try {
      const response = await doFetch(url, {
        headers: { Accept: 'application/json', 'X-User-Agent': OFF_CLIENT_ID },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('Retry-After'));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 60_000;
        limiters[kind].blockFor(waitMs);
        throw new OffError('rate-limited', 'HTTP 429', waitMs);
      }
      if (response.status >= 500) throw new OffError('unavailable', `HTTP ${response.status}`);
      return response;
    } catch (error) {
      if (error instanceof OffError) throw error;
      if (state.timedOut) throw new OffError('timeout', 'timeout');
      if (external?.aborted) throw error;
      // Errore di rete (TypeError): connessione assente o server irraggiungibile.
      throw new OffError(online() ? 'unavailable' : 'offline', 'errore di rete');
    } finally {
      clearTimeout(timer);
      external?.removeEventListener('abort', onAbort);
    }
  }

  async function json(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      throw new OffError('invalid', 'JSON non valido');
    }
  }

  async function fetchProduct(barcode: string, signal?: AbortSignal): Promise<ProductLookup> {
    const url = `${OFF_PRODUCT_HOST}/api/${OFF_API_VERSION}/product/${encodeURIComponent(barcode)}.json?fields=${PRODUCT_FIELDS}`;
    const response = await request(url, 'product', signal);
    if (response.status !== 404 && !response.ok) throw new OffError('http', `Errore di Open Food Facts (HTTP ${response.status}).`);
    const parsed = productResponseSchema.safeParse(await json(response));
    if (!parsed.success) throw new OffError('invalid', 'risposta non valida');
    const notFound = response.status === 404 || parsed.data.result?.id === 'product_not_found' || !parsed.data.product;
    if (notFound || !parsed.data.product) return { status: 'not-found' };
    return { status: 'found', data: mapOffProduct(parsed.data.product, barcode) };
  }

  /** Ricerca testuale: Search-a-licious, con ripiego sulla v1 se il servizio non è disponibile. */
  async function search(query: string, signal?: AbortSignal): Promise<OffSearchResult[]> {
    const q = encodeURIComponent(query.trim());
    let hits;
    try {
      const response = await request(`${OFF_SEARCH_HOST}/search?q=${q}&langs=it&page_size=20&fields=${SEARCH_FIELDS}`, 'search', signal);
      if (!response.ok) throw new OffError('unavailable', `HTTP ${response.status}`);
      const parsed = saSearchResponseSchema.safeParse(await json(response));
      if (!parsed.success) throw new OffError('invalid', 'risposta non valida');
      hits = parsed.data.hits;
    } catch (error) {
      if (!(error instanceof OffError) || (error.kind !== 'unavailable' && error.kind !== 'invalid')) throw error;
      const response = await request(
        `${OFF_PRODUCT_HOST}/cgi/search.pl?search_terms=${q}&search_simple=1&action=process&json=1&page_size=20&lc=it&fields=${SEARCH_FIELDS}`,
        'search',
        signal,
      );
      if (!response.ok) throw new OffError('http', `Errore di Open Food Facts (HTTP ${response.status}).`);
      const parsed = v1SearchResponseSchema.safeParse(await json(response));
      if (!parsed.success) throw new OffError('invalid', 'risposta non valida');
      hits = parsed.data.products;
    }
    return hits.map(mapSearchHit).filter((r): r is OffSearchResult => r !== null);
  }

  return { fetchProduct, search };
}

export type OffClient = ReturnType<typeof createOffClient>;

/** Client condiviso dall'app: i limiti di frequenza valgono per tutta la sessione. */
export const offClient = createOffClient();
