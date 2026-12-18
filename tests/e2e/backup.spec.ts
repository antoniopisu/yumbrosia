import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { completeOnboarding, continueInBrowser, nav, startApp } from './helpers.ts';

// Il foglio di condivisione di iOS non si può simulare: qui si usa il ripiego del download.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
});

test('backup cifrato, cancellazione totale con doppia conferma e ripristino', async ({ page }) => {
  await startApp(page);

  // Un dato da proteggere
  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  await page.getByRole('button', { name: 'Aggiunta rapida' }).click();
  const quick = page.getByRole('dialog', { name: 'Aggiunta rapida' });
  await quick.getByLabel('Calorie').fill('250');
  await quick.getByRole('button', { name: 'Aggiungi', exact: true }).click();

  // Promemoria in Home
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await expect(page.getByRole('heading', { name: 'Non hai ancora un backup' })).toBeVisible();
  await page.getByRole('link', { name: 'Fai il backup' }).click();
  await expect(page.getByRole('heading', { name: 'Backup', level: 1 })).toBeVisible();

  // Esportazione cifrata
  await page.getByText('Proteggi con una password').click();
  await page.getByLabel('Password (almeno 8 caratteri)').fill('prova-segreta-123');
  await page.getByLabel('Ripeti la password').fill('prova-segreta-123');
  const backupCard = page.locator('section', { has: page.getByRole('heading', { name: 'Backup completo' }) });
  await backupCard.getByRole('button', { name: 'Prepara il file' }).click();
  const downloadPromise = page.waitForEvent('download');
  await backupCard.getByRole('button', { name: 'Salva' }).click({ timeout: 20_000 });
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^yumbrosia-backup-\d{4}-\d{2}-\d{2}-cifrato\.json$/);
  const backupPath = test.info().outputPath('backup.json');
  await download.saveAs(backupPath);
  const content = readFileSync(backupPath, 'utf8');
  expect(content).toContain('"kind":"encrypted-backup"');
  expect(content).not.toContain('Aggiunta rapida');
  await expect(page.getByText(/Ultimo backup oggi/)).toBeVisible();

  // CSV del diario
  const csvCard = page.locator('section', { has: page.getByRole('heading', { name: 'Diario in CSV' }) });
  await csvCard.getByRole('button', { name: 'Prepara il file' }).click();
  const csvPromise = page.waitForEvent('download');
  await csvCard.getByRole('button', { name: 'Salva' }).click();
  const csvPath = test.info().outputPath('diario.csv');
  await (await csvPromise).saveAs(csvPath);
  expect(readFileSync(csvPath, 'utf8')).toMatch(/^\uFEFFdata;pasto;alimento/);

  // Il promemoria non c'è più
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await expect(page.getByRole('heading', { name: 'Non hai ancora un backup' })).toHaveCount(0);

  // Cancellazione totale: due conferme
  await nav(page).getByRole('link', { name: 'Profilo' }).click();
  await page.getByRole('link', { name: /Backup e ripristino/ }).click();
  await page.getByRole('button', { name: 'Cancella tutti i dati' }).click();
  const confirm = page.getByRole('dialog', { name: 'Cancellare tutti i dati?' });
  await confirm.getByRole('button', { name: 'Continua' }).click();
  const final = confirm.getByRole('button', { name: 'Cancella definitivamente' });
  await expect(final).toBeDisabled();
  await confirm.getByLabel('Per confermare scrivi CANCELLA').fill('CANCELLA');
  await final.click();

  // Si riparte da zero
  await continueInBrowser(page);
  await completeOnboarding(page);
  await page.getByRole('button', { name: 'Salva e inizia' }).click();
  await expect(page.getByText(/^0 kcal mangiate/)).toBeVisible();

  // Ripristino: password sbagliata, poi giusta, anteprima e sostituzione
  await nav(page).getByRole('link', { name: 'Profilo' }).click();
  await page.getByRole('link', { name: /Backup e ripristino/ }).click();
  await page.getByLabel('Scegli un file di backup').setInputFiles(backupPath);
  await page.getByLabel('Password del backup').fill('sbagliata');
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByText('Password errata oppure file danneggiato.')).toBeVisible({ timeout: 20_000 });
  await page.getByLabel('Password del backup').fill('prova-segreta-123');
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByText(/^Nel backup del/)).toBeVisible({ timeout: 20_000 });
  await page.getByText('Sostituisci', { exact: true }).click();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Sostituisci i dati' }).click();
  await expect(page.getByText(/^Fatto:/)).toBeVisible();

  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await expect(page.getByText(/^250 kcal mangiate/)).toBeVisible();
});

test('un file che non è un backup viene rifiutato senza toccare i dati', async ({ page }) => {
  await startApp(page);
  await nav(page).getByRole('link', { name: 'Profilo' }).click();
  await page.getByRole('link', { name: /Backup e ripristino/ }).click();
  await page.getByLabel('Scegli un file di backup').setInputFiles({ name: 'altro.json', mimeType: 'application/json', buffer: Buffer.from('{"ciao":1}') });
  await expect(page.getByText('Il file non è un backup di Yumbrosia.')).toBeVisible();
});
