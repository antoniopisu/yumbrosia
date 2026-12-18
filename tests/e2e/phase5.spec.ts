import { expect, test } from '@playwright/test';
import { nav, startApp } from './helpers.ts';

test('ricetta con ingredienti crudi, peso da cotto e porzioni; poi nel diario', async ({ page }) => {
  await startApp(page);
  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  await page.getByRole('link', { name: 'Nuova ricetta' }).click();
  await page.getByLabel('Nome').fill('Riso in bianco di prova');
  await page.getByLabel('Porzioni').fill('2');
  await page.getByLabel('Peso da cotto').fill('500');

  await page.getByRole('button', { name: 'Aggiungi ingrediente' }).click();
  await page.getByRole('searchbox', { name: 'Cerca un ingrediente' }).fill('riso parboiled secco');
  await page.getByRole('dialog', { name: 'Aggiungi ingrediente' }).getByRole('button', { name: /^Riso tipo parboiled, secco/ }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Ingrediente' });
  await expect(sheet.getByRole('radio', { name: 'Crudo (o secco)' })).toBeChecked();
  await sheet.getByLabel('Quantità').fill('200');
  await sheet.getByRole('button', { name: 'Aggiungi', exact: true }).click();

  const list = page.getByRole('button', { name: /^Riso.*200 g.*crudo/ });
  await expect(list).toBeVisible();
  const kcalText = await list.textContent();
  const total = Number(/(\d+(?:\.\d+)?)\s*kcal/.exec((kcalText ?? '').replace(/\./g, ''))?.[1]);
  expect(total).toBeGreaterThan(600);
  await expect(page.getByText('Una porzione (250 g)')).toBeVisible();
  await expect(page.getByText('100 g di piatto pronto')).toBeVisible();
  await page.getByRole('button', { name: 'Salva ricetta' }).click();
  await expect(page.getByRole('heading', { name: 'Ricette', level: 1 })).toBeVisible();

  // Nel diario: una porzione
  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  await page.getByRole('searchbox', { name: 'Cerca un alimento' }).fill('riso in bianco di prova');
  await page.getByRole('button', { name: /Riso in bianco di prova.*Ricetta/ }).click();
  const add = page.getByRole('dialog', { name: 'Aggiungi al diario' });
  await add.getByLabel('Unità').selectOption({ label: 'porzione (250 g)' });
  await add.getByLabel('Quantità').fill('1');
  await add.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await expect(page.getByText(new RegExp(`^${Math.round(total / 2)} kcal mangiate`))).toBeVisible();
});

test('pasto salvato dal diario e riaggiunto con un tocco', async ({ page }) => {
  await startApp(page);
  await page.getByRole('link', { name: 'Aggiungi a Pranzo' }).click();
  await page.getByRole('button', { name: 'Aggiunta rapida' }).click();
  const quick = page.getByRole('dialog', { name: 'Aggiunta rapida' });
  await quick.getByLabel('Calorie').fill('600');
  await quick.getByLabel('Descrizione').fill('Panino');
  await quick.getByRole('button', { name: 'Aggiungi', exact: true }).click();

  await nav(page).getByRole('link', { name: 'Diario' }).click();
  await page.getByRole('button', { name: 'Salva Pranzo come pasto' }).click();
  const save = page.getByRole('dialog', { name: 'Salva come pasto' });
  await save.getByLabel('Nome del pasto').fill('Pranzo in ufficio');
  await save.getByRole('button', { name: 'Salva' }).click();

  await page.getByRole('link', { name: 'Aggiungi a Cena' }).click();
  await page.getByRole('button', { name: /Pranzo in ufficio/ }).click();
  await page.getByRole('button', { name: /Aggiungi a Cena/ }).click();
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await expect(page.getByText(/^1\.200 kcal mangiate/)).toBeVisible();
});

test('peso con media a 7 giorni, acqua e attività nel budget solo se attivato', async ({ page }) => {
  await startApp(page);

  // Peso
  await nav(page).getByRole('link', { name: 'Progressi' }).click();
  await page.locator('section', { has: page.getByRole('heading', { name: 'Peso' }) }).getByRole('button', { name: 'Registra' }).click();
  await page.getByRole('dialog', { name: 'Registra il peso' }).getByLabel('Peso').fill('80,4');
  await page.getByRole('dialog', { name: 'Registra il peso' }).getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByText('Media 7 giorni')).toBeVisible();
  await expect(page.getByText('80,4 kg').first()).toBeVisible();

  // Acqua dalla Home
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await page.getByRole('button', { name: '+250 ml' }).click();
  await page.getByRole('button', { name: '+500 ml' }).click();
  await page.getByRole('button', { name: 'Togli l’ultima aggiunta d’acqua' }).click();
  await expect(page.getByText('0,25 L di 2,5 L')).toBeVisible();

  // Attività: con l'opzione spenta l'obiettivo non cambia
  const target = await page.getByText(/obiettivo [\d.]+ kcal/).textContent();
  await nav(page).getByRole('link', { name: 'Diario' }).click();
  await page.getByRole('button', { name: 'Aggiungi attività' }).click();
  const act = page.getByRole('dialog', { name: 'Nuova attività' });
  await act.getByLabel('Attività').fill('Camminata');
  await act.getByLabel('Calorie consumate').fill('300');
  await act.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByText(/non cambiano l’obiettivo/)).toBeVisible();
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  expect(await page.getByText(/obiettivo [\d.]+ kcal/).textContent()).toBe(target);

  // Con l'opzione attiva l'obiettivo sale di 300
  await nav(page).getByRole('link', { name: 'Profilo' }).click();
  await page.getByRole('switch', { name: /Somma le calorie dell’attività/ }).click();
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await expect(page.getByText(/con 300 di attività/)).toBeVisible();
  const base = Number((/obiettivo ([\d.]+) kcal/.exec(target ?? '')?.[1] ?? '0').replace(/\./g, ''));
  await expect(page.getByText(new RegExp(`obiettivo ${(base + 300).toLocaleString('it-IT', { useGrouping: 'always' }).replace('.', '\\.')} kcal`))).toBeVisible();
});
