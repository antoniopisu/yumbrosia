import { describe, expect, it, vi } from 'vitest';
import { barcodeCandidates, isPlausibleBarcode, isValidGtin, upcEToUpcA } from '../../domain/barcode';
import { checkNutrition } from '../../domain/quality';
import { emptyNutrients } from '../../domain/nutrients';
import { createOffClient, OffError, offErrorMessage } from './client';
import { OFF_CLIENT_ID } from './config';
import { mapOffProduct, mapSearchHit } from './mapper';
import { RateLimiter } from './rateLimiter';
import { offProductSchema } from './schema';

// Prodotti di prova INVENTATI, con la struttura della API v3.6 (nessun dato reale di Open Food Facts).
const bibita = offProductSchema.parse({
  code: '8000000000017',
  product_name: 'Drink test',
  product_name_it: 'Bibita di prova',
  brands: 'Marca Prova, Altra',
  quantity: '330 ml',
  product_quantity: 330,
  product_quantity_unit: 'ml',
  serving_quantity: 330,
  serving_quantity_unit: 'ml',
  last_modified_t: 1797512554,
  nutrition: {
    aggregated_set: { per: '100g', preparation: 'as_sold', nutrients: { 'energy-kcal': { value: 44, unit: 'kcal' }, carbohydrates: { value: 10.9, unit: 'g' } } },
    input_sets: [
      { per: '100ml', per_quantity: 100, per_unit: 'ml', preparation: 'as_sold', source: 'packaging', nutrients: { 'energy-kj': { value: 180, unit: 'kJ' }, carbohydrates: { value: 10.6, unit: 'g' }, sugars: { value: 10.6, unit: 'g' }, fat: { value: 0, unit: 'g' }, proteins: { value: 0, unit: 'g' }, sodium: { value: 10, unit: 'mg' } } },
      { per: '100g', per_quantity: 100, per_unit: 'g', preparation: 'as_sold', source: 'estimate', nutrients: { sugars: { value: 0, unit: 'g', modifier: '~' } } },
    ],
  },
});

const crema = offProductSchema.parse({
  code: '8000000000024',
  product_name: 'Crema di prova',
  brands: ['xx:Marca'],
  product_quantity: '400',
  product_quantity_unit: 'g',
  nutrition: {
    aggregated_set: {
      per: '100g',
      preparation: 'as_sold',
      nutrients: {
        'energy-kcal': { value: 540, unit: 'kcal' },
        proteins: { value: 6, unit: 'g' },
        carbohydrates: { value: 57, unit: 'g' },
        sugars: { value: 56, unit: 'g' },
        fat: { value: 31, unit: 'g' },
        'saturated-fat': { value: 10.5, unit: 'g' },
        fiber: { value: 0.5, unit: 'g', modifier: '<' },
        salt: { value: 107, unit: 'mg' },
      },
    },
  },
});

describe('conversione dei prodotti Open Food Facts', () => {
  it('bibita: usa l’etichetta per 100 ml, kcal dai kJ e sale dal sodio', () => {
    const p = mapOffProduct(bibita, '8000000000017');
    expect(p.name).toBe('Bibita di prova');
    expect(p.brand).toBe('Marca Prova');
    expect(p.basis).toEqual({ unit: 'ml', amount: 100 });
    expect(p.nutrients.kcal).toBeCloseTo(180 / 4.184);
    expect(p.nutrients.salt).toBeCloseTo(0.025);
    expect(p.nutrients.fiber).toBeNull();
    expect(p.portions).toEqual([{ label: 'porzione', amount: 330 }]);
    expect(p.notes.join(' ')).toMatch(/kJ/);
    expect(p.notes.join(' ')).toMatch(/sodio/);
  });

  it('crema: dati aggregati per 100 g, milligrammi e valori "<"', () => {
    const p = mapOffProduct(crema, '8000000000024');
    expect(p.basis).toEqual({ unit: 'g', amount: 100 });
    expect(p.nutrients.salt).toBeCloseTo(0.107);
    expect(p.nutrients.fiber).toBe(0);
    expect(p.qualifiers).toEqual({ fiber: '<0.5' });
    expect(p.brand).toBe('Marca');
    expect(p.portions).toEqual([{ label: 'confezione', amount: 400 }]);
  });

  it('solo valori per porzione: la porzione diventa la base', () => {
    const p = mapOffProduct(
      offProductSchema.parse({
        product_name: 'Barretta',
        nutrition: { input_sets: [{ per: 'serving', per_quantity: 40, per_unit: 'g', source: 'packaging', nutrients: { 'energy-kcal': { value: 180, unit: 'kcal' } } }] },
      }),
      '8000000000031',
    );
    expect(p.basis).toEqual({ unit: 'g', amount: 40 });
    expect(p.nutrients.kcal).toBe(180);
    expect(p.portions).toEqual([{ label: 'porzione', amount: 40 }]);
  });

  it('senza valori nutrizionali: tutto mancante, mai zero', () => {
    const p = mapOffProduct(offProductSchema.parse({ generic_name: 'Senza tabella' }), '8000000000048');
    expect(p.name).toBe('Senza tabella');
    expect(Object.values(p.nutrients).every((v) => v === null)).toBe(true);
  });

  it('campi con tipi sbagliati non fanno fallire tutto', () => {
    const parsed = offProductSchema.parse({ product_name: 42, serving_quantity: 'abc', nutrition: 'rotto' });
    expect(mapOffProduct(parsed, '8000000000055').name).toBe('Prodotto 8000000000055');
  });

  it('risultati di ricerca', () => {
    expect(mapSearchHit({ code: '8000000000017', product_name: 'Bibita', brands: ['xx:Marca'], nutriments: { 'energy-kj_100g': 418.4 } })).toEqual({
      barcode: '8000000000017',
      name: 'Bibita',
      brand: 'Marca',
      kcal: expect.closeTo(100, 6) as number,
    });
    expect(mapSearchHit({ code: '' })).toBeNull();
  });
});

describe('controlli di qualità', () => {
  const base = { unit: 'g' as const, amount: 100 };
  it('dati coerenti: nessuna segnalazione', () => {
    expect(checkNutrition({ ...emptyNutrients(), kcal: 540, protein: 6, carbs: 57, sugars: 56, fat: 31, satFat: 10.5, fiber: 0, salt: 0.1 }, base)).toEqual([]);
  });
  it('kcal lontane da quelle stimate dai macro', () => {
    const issues = checkNutrition({ ...emptyNutrients(), kcal: 100, protein: 20, carbs: 50, fat: 20 }, base);
    expect(issues.map((i) => i.code)).toContain('kcal-incoerenti');
  });
  it('dati mancanti e incongruenze evidenti', () => {
    const codes = checkNutrition({ ...emptyNutrients(), sugars: 30, carbs: 20, satFat: 9, fat: 5, protein: 60, salt: 30 }, base).map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(['kcal-mancanti', 'zuccheri', 'saturi', 'oltre-100']));
  });
});

describe('codici a barre', () => {
  it('cifra di controllo GS1', () => {
    expect(isValidGtin('4006381333931')).toBe(true);
    expect(isValidGtin('4006381333932')).toBe(false);
    expect(isValidGtin('96385074')).toBe(true);
    expect(isValidGtin('036000291452')).toBe(true);
  });
  it('UPC-E espanso in UPC-A', () => {
    expect(upcEToUpcA('04252614')).toBe('042100005264');
    expect(upcEToUpcA('12345678')).toBeNull();
  });
  it('varianti da cercare', () => {
    expect(barcodeCandidates('036000291452')).toEqual(['0036000291452', '036000291452']);
    expect(barcodeCandidates(' 4006381333931 ')).toEqual(['4006381333931']);
    expect(barcodeCandidates('04252614')).toEqual(['04252614', '0042100005264']);
    expect(barcodeCandidates('123')).toEqual([]);
    expect(isPlausibleBarcode('4006381333931')).toBe(true);
    expect(isPlausibleBarcode('4006381333930')).toBe(false);
  });
});

describe('limiti di frequenza', () => {
  it('finestra scorrevole', () => {
    let t = 0;
    const limiter = new RateLimiter(2, 60_000, () => t);
    expect(limiter.tryAcquire().ok).toBe(true);
    t = 10_000;
    expect(limiter.tryAcquire().ok).toBe(true);
    t = 20_000;
    expect(limiter.tryAcquire()).toEqual({ ok: false, retryInMs: 40_000 });
    t = 60_001;
    expect(limiter.tryAcquire().ok).toBe(true);
    limiter.blockFor(30_000);
    expect(limiter.tryAcquire()).toMatchObject({ ok: false });
    t = 90_002;
    expect(limiter.tryAcquire().ok).toBe(true);
  });
});

const asText = (u: RequestInfo | URL) => (typeof u === 'string' ? u : u instanceof URL ? u.href : u.url);

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

describe('client Open Food Facts', () => {
  it('prodotto trovato: v3.6, campi richiesti e identificazione dell’app', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(jsonResponse({ status: 'success', result: { id: 'product_found' }, product: crema })));
    const client = createOffClient({ fetch: fetchMock });
    const r = await client.fetchProduct('8000000000024');
    expect(r.status).toBe('found');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(asText(url ?? '')).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v3\.6\/product\/8000000000024\.json\?fields=/);
    expect((init?.headers as Record<string, string>)['X-User-Agent']).toBe(OFF_CLIENT_ID);
    expect(init?.credentials).toBe('omit');
  });

  it('prodotto non trovato (404)', async () => {
    const client = createOffClient({ fetch: () => Promise.resolve(jsonResponse({ status: 'failure', result: { id: 'product_not_found' } }, 404)) });
    expect(await client.fetchProduct('8000000000062')).toEqual({ status: 'not-found' });
  });

  it('429: blocca le richieste e indica quando riprovare', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse({}, 429, { 'Retry-After': '30' })));
    const client = createOffClient({ fetch: fetchMock });
    await expect(client.fetchProduct('1')).rejects.toMatchObject({ kind: 'rate-limited', retryInMs: 30_000 });
    await expect(client.fetchProduct('1')).rejects.toMatchObject({ kind: 'rate-limited' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('503, rete assente, offline e timeout', async () => {
    await expect(createOffClient({ fetch: () => Promise.resolve(jsonResponse({}, 503)) }).fetchProduct('1')).rejects.toMatchObject({ kind: 'unavailable' });
    await expect(createOffClient({ fetch: () => Promise.reject(new TypeError('Load failed')) }).fetchProduct('1')).rejects.toMatchObject({ kind: 'unavailable' });
    const offline = vi.fn();
    await expect(createOffClient({ fetch: offline, online: () => false }).fetchProduct('1')).rejects.toMatchObject({ kind: 'offline' });
    expect(offline).not.toHaveBeenCalled();
    const hanging = (_u: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
    await expect(createOffClient({ fetch: hanging, timeoutMs: 20 }).fetchProduct('1')).rejects.toMatchObject({ kind: 'timeout' });
  });

  it('risposte non valide', async () => {
    const client = createOffClient({ fetch: () => Promise.resolve(new Response('<html>', { status: 200 })) });
    await expect(client.fetchProduct('1')).rejects.toMatchObject({ kind: 'invalid' });
  });

  it('limite locale: la decima ricerca nello stesso minuto non parte', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse({ hits: [] })));
    const client = createOffClient({ fetch: fetchMock, now: () => 1000 });
    for (let i = 0; i < 9; i++) await client.search('pasta');
    await expect(client.search('pasta')).rejects.toMatchObject({ kind: 'rate-limited' });
    expect(fetchMock).toHaveBeenCalledTimes(9);
  });

  it('ricerca: Search-a-licious, con ripiego sulla v1 se non risponde', async () => {
    const urls: string[] = [];
    const client = createOffClient({
      fetch: (url) => {
        urls.push(asText(url));
        return Promise.resolve(
          urls.length === 1 ? jsonResponse({}, 503) : jsonResponse({ products: [{ code: '8000000000017', product_name: 'Bibita' }] }),
        );
      },
    });
    const results = await client.search('bibita prova');
    expect(urls[0]).toMatch(/^https:\/\/search\.openfoodfacts\.org\/search\?q=bibita%20prova&langs=it/);
    expect(urls[1]).toMatch(/^https:\/\/world\.openfoodfacts\.org\/cgi\/search\.pl\?search_terms=bibita%20prova/);
    expect(results.map((r) => r.name)).toEqual(['Bibita']);
  });

  it('messaggi per l’utente', () => {
    expect(offErrorMessage(new OffError('rate-limited', 'x', 12_400))).toMatch(/13 secondi/);
    expect(offErrorMessage(new OffError('offline', 'x'))).toMatch(/offline/);
  });
});
