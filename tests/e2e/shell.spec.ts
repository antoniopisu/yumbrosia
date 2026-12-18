import { expect, test } from '@playwright/test';
import { continueInBrowser, nav, startApp } from './helpers.ts';

test('in Safari propone prima l’installazione e ricorda la scelta', async ({ page }) => {
  await continueInBrowser(page);
  await expect(page.getByRole('heading', { name: 'Ciao!' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Ciao!' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Installa Yumbrosia' })).toHaveCount(0);
});

test('la barra inferiore porta alle cinque sezioni', async ({ page }) => {
  await startApp(page);
  for (const name of ['Diario', 'Aggiungi', 'Progressi', 'Profilo', 'Oggi']) {
    await nav(page).getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    await expect(nav(page).getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
  }
});

test('il diario mostra i pasti e naviga tra i giorni', async ({ page }) => {
  await startApp(page);
  await nav(page).getByRole('link', { name: 'Diario' }).click();
  const meals = page.getByRole('list', { name: 'Pasti' });
  await expect(meals.getByRole('heading', { level: 2 })).toHaveText(['Colazione', 'Pranzo', 'Cena', 'Spuntini']);
  await page.getByRole('link', { name: /Giorno precedente/ }).click();
  await expect(page.getByText('Ieri', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Torna a oggi' }).click();
  await expect(page.getByText('Oggi', { exact: true }).first()).toBeVisible();
});

test('le aree toccabili della barra sono almeno 44×44 px', async ({ page }) => {
  await startApp(page);
  for (const link of await nav(page).getByRole('link').all()) {
    const box = await link.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test('dopo il primo avvio funziona offline, con i dati e la banca dati alimenti', async ({ page, context }) => {
  await startApp(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 10_000 }).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Oggi', level: 1 })).toBeVisible();
  await expect(page.getByText('kcal rimanenti')).toBeVisible();
  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  await page.getByRole('searchbox', { name: 'Cerca un alimento' }).fill('pane');
  await expect(page.getByRole('button', { name: /^Pane/ }).first()).toBeVisible();
  await context.setOffline(false);
});
