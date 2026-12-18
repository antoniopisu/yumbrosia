import { expect, test } from '@playwright/test';
import { completeOnboarding, continueInBrowser, nav, startApp } from './helpers.ts';

test('onboarding: formula visibile e obiettivi calcolati', async ({ page }) => {
  await continueInBrowser(page);
  await completeOnboarding(page);
  // 10 × 80,5 + 6,25 × 178 − 5 × età + 5, con attività moderata (× 1,55)
  await expect(page.getByText(/Mifflin-St Jeor: 10 × 80,5 \+ 6,25 × 178 − 5 × \d+ \+ 5/)).toBeVisible();
  await expect(page.getByText('Metabolismo basale')).toBeVisible();
  const kcal = Number((await page.getByLabel('Calorie').inputValue()).replace(/\D/g, ''));
  expect(kcal).toBeGreaterThan(2000);
  expect(kcal).toBeLessThan(2600);
  await page.getByRole('button', { name: 'Salva e inizia' }).click();
  await expect(page.getByText('kcal rimanenti')).toBeVisible();
  await expect(page.getByText(`obiettivo ${kcal.toLocaleString('it-IT', { useGrouping: 'always' })} kcal`)).toBeVisible();
});

test('aggiunta, modifica ed eliminazione con annulla; i dati restano dopo il riavvio', async ({ page }) => {
  await startApp(page);

  // Aggiungi 150 g di mela a pranzo
  await page.getByRole('link', { name: 'Aggiungi a Pranzo' }).click();
  const meal = page.getByRole('group', { name: 'Pasto' });
  await expect(meal.getByRole('radio', { name: 'Pranzo' })).toBeChecked();
  // Le pillole dei pasti sono alte almeno 44 px
  expect((await meal.locator('label', { hasText: 'Cena' }).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await page.getByRole('searchbox', { name: 'Cerca un alimento' }).fill('mela cruda');
  await page.getByRole('button', { name: /^Mela, cruda/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Aggiungi al diario' });
  // Il pannello entra scorrendo dal basso: si misura a animazione finita.
  await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  // Quantità e unità affiancate devono avere la stessa altezza (44 px).
  const quantityBox = await sheet.getByLabel('Quantità').boundingBox();
  const unitBox = await sheet.getByLabel('Unità').boundingBox();
  expect(quantityBox?.height).toBe(44);
  expect(unitBox?.height).toBe(quantityBox?.height);
  expect(unitBox?.y).toBe(quantityBox?.y);
  await sheet.getByLabel('Quantità').fill('150');
  await expect(sheet.getByRole('row', { name: 'Energia 78 kcal' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  await expect(page.getByText('Aggiunto a Pranzo')).toBeVisible();

  // Nel diario
  await nav(page).getByRole('link', { name: 'Diario' }).click();
  const entry = page.getByRole('button', { name: /Mela, cruda.*150 g.*78/ });
  await expect(entry).toBeVisible();

  // Modifica la quantità
  await entry.click();
  const edit = page.getByRole('dialog', { name: 'Modifica voce' });
  await edit.getByLabel('Quantità').fill('200');
  await edit.getByRole('button', { name: 'Salva' }).click();
  const edited = page.getByRole('button', { name: /Mela, cruda.*200 g.*104/ });
  await expect(edited).toBeVisible();

  // Elimina e annulla
  await edited.click();
  await page.getByRole('dialog', { name: 'Modifica voce' }).getByRole('button', { name: 'Elimina voce' }).click();
  await expect(edited).toHaveCount(0);
  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(edited).toBeVisible();

  // Riavvio: i dati sono in IndexedDB
  await page.reload();
  await expect(page.getByRole('button', { name: /Mela, cruda.*200 g.*104/ })).toBeVisible();
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await expect(page.getByText(/104 kcal mangiate/)).toBeVisible();
});

test('alimento personale e aggiunta rapida', async ({ page }) => {
  await startApp(page);
  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  await page.getByRole('link', { name: 'Nuovo alimento' }).click();
  await page.getByLabel('Nome').fill('Barretta di prova');
  await page.getByText('Una porzione').click();
  await page.getByLabel('Nome porzione').fill('barretta');
  await page.getByLabel('Peso (facoltativo)').fill('40');
  await page.getByLabel('Energia').fill('180');
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByText('Alimento creato')).toBeVisible();

  // Cambio pasto con le pillole: il pannello eredita la scelta
  await page.getByRole('group', { name: 'Pasto' }).getByText('Cena').click();
  await expect(page.getByRole('radio', { name: 'Cena' })).toBeChecked();
  await page.getByRole('searchbox', { name: 'Cerca un alimento' }).fill('barretta prova');
  await page.getByRole('button', { name: /Barretta di prova.*Personale/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Aggiungi al diario' });
  await expect(sheet.getByRole('row', { name: 'Energia 450 kcal' })).toBeVisible(); // 100 g = 2,5 barrette
  await expect(sheet.getByRole('combobox').last()).toHaveValue('cena');
  await sheet.getByLabel('Unità').selectOption({ index: 1 });
  await expect(sheet.getByRole('row', { name: 'Energia 180 kcal' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Aggiungi', exact: true }).click();

  await page.getByRole('searchbox', { name: 'Cerca un alimento' }).fill('');
  await page.getByRole('button', { name: 'Aggiunta rapida' }).click();
  const quick = page.getByRole('dialog', { name: 'Aggiunta rapida' });
  await quick.getByLabel('Calorie').fill('120');
  await quick.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  await nav(page).getByRole('link', { name: 'Oggi' }).click();
  await expect(page.getByText(/300 kcal mangiate/)).toBeVisible();
});

test('un pasto nascosto con voci resta nel diario finché ha voci; il cursore va subito nel campo', async ({ page }) => {
  await startApp(page);
  await page.getByRole('link', { name: 'Aggiungi a Spuntini' }).click();
  await page.getByRole('button', { name: 'Aggiunta rapida' }).click();
  const quick = page.getByRole('dialog', { name: 'Aggiunta rapida' });
  // All'apertura il cursore è nel campo Calorie (non sul pulsante Chiudi).
  await expect(quick.getByLabel('Calorie')).toBeFocused();
  await page.keyboard.type('150');
  await quick.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  await expect(page.getByText('Calorie aggiunte')).toBeVisible();

  // Nascondi Spuntini dal Profilo
  await nav(page).getByRole('link', { name: 'Profilo' }).click();
  await page.getByRole('link', { name: /^Pasti Nomi/ }).click();
  await page.getByRole('button', { name: 'Nascondi Spuntini' }).click();
  await expect(page.getByRole('button', { name: 'Mostra Spuntini' })).toBeVisible();

  // Il diario mostra ancora la voce (che conta nel totale), senza il pulsante per aggiungere
  await nav(page).getByRole('link', { name: 'Diario' }).click();
  await expect(page.getByRole('heading', { name: 'Spuntini' })).toBeVisible();
  await expect(page.getByText('pasto nascosto', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /Aggiunta rapida.*150/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Aggiungi a Spuntini' })).toHaveCount(0);

  // In Aggiungi non è più tra i pasti proposti
  await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
  await expect(page.getByRole('group', { name: 'Pasto' }).getByRole('radio', { name: 'Spuntini' })).toHaveCount(0);
});
