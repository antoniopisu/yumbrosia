import { expect, test, type Page } from '@playwright/test';

async function continueInBrowser(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Installa Yumbrosia' })).toBeVisible();
  await page.getByRole('button', { name: 'Continua nel browser' }).click();
  await expect(page.getByText('Continuare in Safari?')).toBeVisible();
  await page.getByRole('button', { name: 'Continua', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Oggi', level: 1 })).toBeVisible();
}

test('in Safari propone prima l’installazione e ricorda la scelta', async ({ page }) => {
  await continueInBrowser(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Oggi', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Installa Yumbrosia' })).toHaveCount(0);
});

test('la barra inferiore porta alle cinque sezioni', async ({ page }) => {
  await continueInBrowser(page);
  const nav = page.getByRole('navigation', { name: 'Navigazione principale' });
  for (const name of ['Diario', 'Aggiungi', 'Progressi', 'Profilo', 'Oggi']) {
    await nav.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    await expect(nav.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
  }
});

test('il diario mostra i pasti e naviga tra i giorni', async ({ page }) => {
  await continueInBrowser(page);
  await page.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('link', { name: 'Diario' }).click();
  const meals = page.getByRole('list', { name: 'Pasti' });
  await expect(meals.getByRole('heading')).toHaveText(['Colazione', 'Pranzo', 'Cena', 'Spuntini']);
  await page.getByRole('link', { name: /Giorno precedente/ }).click();
  await expect(page.getByText('Ieri', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Torna a oggi' }).click();
  await expect(page.getByText('Oggi', { exact: true }).first()).toBeVisible();
});

test('le aree toccabili della barra sono almeno 44×44 px', async ({ page }) => {
  await continueInBrowser(page);
  const links = page.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('link');
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test('dopo il primo avvio funziona offline', async ({ page, context }) => {
  await continueInBrowser(page);
  // Aspetta che il service worker controlli la pagina e abbia completato il precache.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 10_000 })
    .toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Oggi', level: 1 })).toBeVisible();
  await page.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('link', { name: 'Profilo' }).click();
  await expect(page.getByRole('heading', { name: 'Profilo', level: 1 })).toBeVisible();
  await context.setOffline(false);
});
