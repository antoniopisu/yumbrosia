import { expect, test, type Page, type Request } from '@playwright/test';
import { nav, startApp } from './helpers.ts';

/**
 * Open Food Facts simulato: nessuna richiesta reale parte dai test.
 * Prodotti INVENTATI con la struttura della API v3.6.
 */
const PRODUCTS: Record<string, unknown> = {
  '4006381333931': {
    code: '4006381333931',
    product_name_it: 'Biscotti di prova',
    brands: 'Marca Prova',
    quantity: '250 g',
    product_quantity: 250,
    product_quantity_unit: 'g',
    nutrition: {
      aggregated_set: {
        per: '100g',
        preparation: 'as_sold',
        nutrients: {
          'energy-kcal': { value: 480, unit: 'kcal' },
          proteins: { value: 7, unit: 'g' },
          carbohydrates: { value: 68, unit: 'g' },
          sugars: { value: 24, unit: 'g' },
          fat: { value: 20, unit: 'g' },
          'saturated-fat': { value: 9, unit: 'g' },
          fiber: { value: 3, unit: 'g' },
          salt: { value: 0.6, unit: 'g' },
        },
      },
    },
  },
  '96385074': {
    code: '96385074',
    product_name: 'Snack incoerente',
    nutrition: {
      aggregated_set: {
        per: '100g',
        nutrients: { 'energy-kcal': { value: 100, unit: 'kcal' }, proteins: { value: 20, unit: 'g' }, carbohydrates: { value: 50, unit: 'g' }, fat: { value: 20, unit: 'g' } },
      },
    },
  },
};

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'X-User-Agent', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };

async function mockOff(page: Page): Promise<Request[]> {
  const requests: Request[] = [];
  await page.route(/https:\/\/(world|search)\.openfoodfacts\.org\/.*/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    requests.push(request);
    const url = new URL(request.url());
    if (url.hostname === 'search.openfoodfacts.org') {
      return route.fulfill({
        status: 200,
        headers: { ...CORS, 'Content-Type': 'application/json' },
        body: JSON.stringify({ hits: [{ code: '96385074', product_name: 'Snack incoerente', brands: ['xx:Marca'], nutriments: { 'energy-kcal_100g': 100 } }] }),
      });
    }
    const code = /\/product\/(\d+)\.json/.exec(url.pathname)?.[1] ?? '';
    const product = PRODUCTS[code];
    return route.fulfill({
      status: product ? 200 : 404,
      headers: { ...CORS, 'Content-Type': 'application/json' },
      body: JSON.stringify(product ? { status: 'success', result: { id: 'product_found' }, product } : { status: 'failure', result: { id: 'product_not_found' } }),
    });
  });
  return requests;
}

async function openScanner(page: Page) {
  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  await page.getByRole('button', { name: 'Codice a barre' }).click();
  await expect(page.getByRole('dialog', { name: 'Codice a barre' })).toBeVisible();
}

test('codice a barre scritto a mano: prodotto trovato, salvato e aggiunto', async ({ page }) => {
  const requests = await mockOff(page);
  await startApp(page);
  await openScanner(page);
  await page.getByLabel('Oppure scrivi il codice').fill('4006381333931');
  await page.getByRole('button', { name: 'Cerca', exact: true }).click();

  const sheet = page.getByRole('dialog', { name: 'Aggiungi al diario' });
  await expect(sheet.getByText('Biscotti di prova')).toBeVisible();
  await expect(sheet.getByText(/Contiene dati da Open Food Facts/)).toBeVisible();
  await expect(sheet.getByText('Dati da verificare')).toHaveCount(0);
  expect(requests).toHaveLength(1);
  expect(requests[0]?.url()).toMatch(/\/api\/v3\.6\/product\/4006381333931\.json/);
  expect(await requests[0]?.headerValue('x-user-agent')).toMatch(/^Yumbrosia\/\d+\.\d+\.\d+ \(https:\/\/github\.com\/antoniopisu\/yumbrosia\)$/);

  await sheet.getByLabel('Unità').selectOption({ label: 'confezione (250 g)' });
  await sheet.getByLabel('Quantità').fill('0,2');
  await expect(sheet.getByRole('row', { name: 'Energia 240 kcal' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await expect(page.getByText(/^240 kcal mangiate/)).toBeVisible();

  // Seconda volta: trovato sul dispositivo, nessuna nuova richiesta (funziona anche offline)
  await openScanner(page);
  await page.getByLabel('Oppure scrivi il codice').fill('4006381333931');
  await page.getByRole('button', { name: 'Cerca', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Aggiungi al diario' }).getByText('Biscotti di prova')).toBeVisible();
  expect(requests).toHaveLength(1);
});

test('prodotto non trovato: si crea l’alimento con il codice già inserito', async ({ page }) => {
  await mockOff(page);
  await startApp(page);
  await openScanner(page);
  await page.getByLabel('Oppure scrivi il codice').fill('8000000000019');
  await page.getByRole('button', { name: 'Cerca', exact: true }).click();
  await expect(page.getByText('Prodotto non trovato su Open Food Facts')).toBeVisible();
  await page.getByRole('button', { name: 'Crea l’alimento' }).click();
  await expect(page.getByRole('heading', { name: 'Nuovo alimento', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Codice a barre')).toHaveValue('8000000000019');
});

test('ricerca testuale solo con Invio; dati incoerenti segnalati e corretti in locale', async ({ page }) => {
  const requests = await mockOff(page);
  await startApp(page);
  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  const search = page.getByRole('searchbox', { name: 'Cerca un alimento' });
  await search.pressSequentially('snack', { delay: 30 });
  await page.waitForTimeout(500);
  expect(requests).toHaveLength(0); // nessuna richiesta mentre si scrive

  await search.press('Enter');
  await expect(page.getByRole('button', { name: /Snack incoerente/ })).toBeVisible();
  expect(requests.map((r) => new URL(r.url()).hostname)).toEqual(['search.openfoodfacts.org']);

  await page.getByRole('button', { name: /Snack incoerente/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Aggiungi al diario' });
  await expect(sheet.getByText('Dati da verificare')).toBeVisible();
  await expect(sheet.getByText(/lontane da quelle stimate/)).toBeVisible();

  await sheet.getByRole('button', { name: 'Correggi i valori' }).click();
  const fix = page.getByRole('dialog', { name: 'Correggi i valori' });
  await fix.getByLabel('Energia').fill('460');
  await fix.getByRole('button', { name: 'Salva' }).click();
  await expect(sheet.getByText(/corretti da te/)).toBeVisible();
  await expect(sheet.getByText('Dati da verificare')).toHaveCount(0);
  await expect(sheet.getByRole('row', { name: 'Energia 460 kcal' }).first()).toBeVisible();
});

test('con Open Food Facts disattivato non parte nessuna richiesta', async ({ page }) => {
  const requests = await mockOff(page);
  await startApp(page);
  await nav(page).getByRole('link', { name: 'Profilo' }).click();
  await page.getByRole('link', { name: /Privacy/ }).click();
  await page.getByRole('switch', { name: 'Usa Open Food Facts' }).click();
  await expect(page.getByText(/Disattivato: nessuna richiesta/)).toBeVisible();

  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  await page.getByRole('searchbox', { name: 'Cerca un alimento' }).fill('biscotti');
  await page.getByRole('searchbox', { name: 'Cerca un alimento' }).press('Enter');
  await expect(page.getByText(/ricerca dei prodotti confezionati su Open Food Facts è disattivata/)).toBeVisible();

  await page.getByRole('searchbox', { name: 'Cerca un alimento' }).fill('');
  await page.getByRole('button', { name: 'Codice a barre' }).click();
  await page.getByLabel('Oppure scrivi il codice').fill('4006381333931');
  await page.getByRole('button', { name: 'Cerca', exact: true }).click();
  await expect(page.getByText('Open Food Facts è disattivato')).toBeVisible();
  expect(requests).toHaveLength(0);
});

test('offline: messaggio chiaro, nessuna richiesta', async ({ page, context }) => {
  const requests = await mockOff(page);
  await startApp(page);
  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  await context.setOffline(true);
  await page.getByRole('searchbox', { name: 'Cerca un alimento' }).fill('biscotti');
  await page.getByRole('button', { name: /su Open Food Facts/ }).click();
  await expect(page.getByText(/Sei offline/)).toBeVisible();
  expect(requests).toHaveLength(0);
  await context.setOffline(false);
});
