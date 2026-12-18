import { expect, test, type Page } from '@playwright/test';
import { nav, startApp } from './helpers.ts';

/**
 * Inserisce direttamente in IndexedDB 28 giorni di dati di prova (inventati):
 * circa 2200 kcal al giorno e un calo di peso di 0,05 kg al giorno, pesate a giorni alterni.
 */
async function seedFourWeeks(page: Page) {
  await page.evaluate(async () => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const open = () =>
      new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('yumbrosia');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB"));
      });
    const db = await open();
    const tx = db.transaction(['diaryEntries', 'weights', 'goalPlans'], 'readwrite');
    const entries = tx.objectStore('diaryEntries');
    const weights = tx.objectStore('weights');
    // Obiettivi in vigore da due mesi, come se l'app fosse in uso da tempo.
    const plans = tx.objectStore('goalPlans');
    const start = new Date();
    start.setDate(start.getDate() - 60);
    plans.getAll().onsuccess = (e) => {
      for (const plan of (e.target as IDBRequest<{ startDate: string }[]>).result) plans.put({ ...plan, startDate: local(start) });
    };
    const now = new Date().toISOString();
    for (let i = 1; i <= 28; i++) {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const date = local(d);
      const kcal = 2200 + (i % 3 === 0 ? 150 : -75);
      entries.put({
        id: `seed-${i}`,
        date,
        mealId: 'pranzo',
        order: 0,
        createdAt: now,
        updatedAt: now,
        kind: 'quick',
        quick: { label: 'Dati di prova', nutrients: { kcal, protein: 110, carbs: 250, sugars: null, fat: 80, satFat: null, fiber: null, salt: null } },
      });
      if (i % 2 === 0) weights.put({ id: date, date, kg: 80 + 0.05 * i, createdAt: now, updatedAt: now });
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB"));
    });
    db.close();
  });
  await page.reload();
}

test('senza abbastanza dati la stima mostra cosa manca, con tono neutro', async ({ page }) => {
  await startApp(page);
  await page.getByRole('button', { name: '+250 ml' }).click();
  await nav(page).getByRole('link', { name: 'Progressi' }).click();
  await expect(page.getByRole('heading', { name: 'Fabbisogno stimato dai tuoi dati' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Giorni registrati completi' })).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByRole('heading', { name: 'Riepilogo settimanale' })).toBeVisible();
});

test('grafici, riepilogo settimanale e stima adattiva applicata solo dopo conferma', async ({ page }) => {
  await startApp(page);
  await seedFourWeeks(page);
  await nav(page).getByRole('link', { name: 'Progressi' }).click();

  // Grafici accessibili, con giorni vuoti esclusi
  await expect(page.getByRole('img', { name: /Grafico a barre delle calorie\. Media [\d.]+ kcal nei 2\d giorni registrati su 30/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /Calendario dell’aderenza\. Su \d+ giorni registrati/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /Grafico del peso\. 14 pesate/ })).toBeVisible();

  // Tabella dei dati
  const kcalCard = page.getByRole('region', { name: 'Calorie al giorno' });
  await kcalCard.getByText('Mostra i dati').click();
  await expect(kcalCard.getByRole('table')).toBeVisible();

  // Un anno: medie settimanali
  await page.getByRole('group', { name: 'Periodo dei grafici' }).getByText('1 anno').click();
  await expect(page.getByRole('heading', { name: 'Calorie, media settimanale' })).toBeVisible();

  // Stima adattiva: valore plausibile e intervallo
  const card = page.getByRole('region', { name: 'Fabbisogno stimato dai tuoi dati' });
  await expect(card.getByText(/kcal al giorno/)).toBeVisible();
  const value = Number(((await card.locator('p.font-rounded').textContent()) ?? '').replace(/\D/g, ''));
  expect(value).toBeGreaterThan(2500);
  expect(value).toBeLessThan(2700);
  await expect(card.getByText(/Probabilmente tra/)).toBeVisible();

  // Proposta: niente cambia finché non si conferma
  await card.getByRole('button', { name: 'Vedi una proposta di obiettivi' }).click();
  const sheet = page.getByRole('dialog', { name: 'Proposta di obiettivi' });
  await sheet.getByRole('button', { name: 'Non ora' }).click();
  await nav(page).getByRole('link', { name: 'Profilo' }).click();
  await page.getByRole('link', { name: /Obiettivi nutrizionali/ }).click();
  await expect(page.getByText(/calcolati\.$/)).toBeVisible();

  await nav(page).getByRole('link', { name: 'Progressi' }).click();
  await page.getByRole('region', { name: 'Fabbisogno stimato dai tuoi dati' }).getByRole('button', { name: 'Vedi una proposta di obiettivi' }).click();
  await page.getByRole('dialog', { name: 'Proposta di obiettivi' }).getByRole('button', { name: 'Applica da oggi' }).click();
  await nav(page).getByRole('link', { name: 'Profilo' }).click();
  await page.getByRole('link', { name: /Obiettivi nutrizionali/ }).click();
  await expect(page.getByText(/dalla stima adattiva\.$/)).toBeVisible();
});
