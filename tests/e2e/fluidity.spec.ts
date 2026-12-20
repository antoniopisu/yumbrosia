import { expect, test, type Page } from '@playwright/test';
import { nav, startApp } from './helpers.ts';

/** Aspetta che il caricamento in sottofondo abbia portato le schermate (e i grafici) dalla rete o dalla cache. */
async function waitForPreload(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const urls = performance.getEntriesByType('resource').map((r) => r.name);
      return ['DiaryScreen', 'AddScreen', 'ProgressScreen', 'ProfileScreen', 'ChartsPanel', 'PrivacyScreen'].every((n) => urls.some((u) => u.includes(`/${n}-`)));
    },
    undefined,
    { timeout: 20_000 },
  );
  // Il tempo di eseguire il modulo arrivato.
  await page.waitForTimeout(200);
}

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

test('dopo l’avvio le schermate si aprono senza passare da “Caricamento…”', async ({ page }) => {
  await startApp(page);
  await waitForPreload(page);
  await page.evaluate(() => {
    const w = window as unknown as { busySeen: number };
    w.busySeen = 0;
    new MutationObserver(() => {
      if (document.querySelector('[aria-busy="true"]') || (document.querySelector('main')?.textContent ?? '').includes('Caricamento')) w.busySeen++;
    }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  for (const name of ['Diario', 'Aggiungi', 'Progressi', 'Profilo']) {
    await nav(page).getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  }
  await page.getByRole('link', { name: /^Privacy/ }).click();
  await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { busySeen: number }).busySeen)).toBe(0);
});

test('una schermata nuova si apre dall’inizio; tornando indietro si ritrova il punto', async ({ page }) => {
  await startApp(page);
  await nav(page).getByRole('link', { name: 'Profilo' }).click();
  await expect(page.getByRole('heading', { name: 'Profilo', level: 1 })).toBeVisible();

  // Profilo scorso fino a Privacy: Privacy si apre dall'inizio.
  const privacy = page.getByRole('link', { name: /^Privacy/ });
  await privacy.scrollIntoViewIfNeeded();
  const saved = await scrollY(page);
  expect(saved).toBeGreaterThan(100);
  await privacy.click();
  await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();
  expect(await scrollY(page)).toBe(0);

  // Indietro: il Profilo torna dov'era.
  await page.getByRole('main').getByRole('link', { name: 'Profilo' }).click();
  await expect(page.getByRole('heading', { name: 'Profilo', level: 1 })).toBeVisible();
  await expect.poll(() => scrollY(page)).toBe(saved);

  // Un altro tab non eredita lo scorrimento.
  await nav(page).getByRole('link', { name: 'Diario' }).click();
  await expect(page.getByRole('heading', { name: 'Diario', level: 1 })).toBeVisible();
  expect(await scrollY(page)).toBe(0);
});

test.describe('con le animazioni attive', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('il pannello si chiude scivolando via e non blocca i tocchi', async ({ page }) => {
    await startApp(page);
    await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
    const ghost = page.locator('[data-sheet-exit]');

    for (const close of ['button', 'Escape'] as const) {
      await page.getByRole('button', { name: 'Aggiunta rapida' }).click();
      const sheet = page.getByRole('dialog', { name: 'Aggiunta rapida' });
      await expect(sheet).toBeVisible();
      await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
      if (close === 'button') await sheet.getByRole('button', { name: 'Chiudi' }).click();
      else await page.keyboard.press('Escape');

      // La copia che scivola via: nascosta a VoiceOver, poi tolta dalla pagina.
      await expect(ghost).toHaveAttribute('aria-hidden', 'true');
      await expect(sheet).toBeHidden();
      await expect(ghost).toHaveCount(0);
    }

    // Durante l'uscita i tocchi passano: si può cambiare schermata subito.
    await page.getByRole('button', { name: 'Aggiunta rapida' }).click();
    await page.getByRole('dialog', { name: 'Aggiunta rapida' }).getByRole('button', { name: 'Chiudi' }).click();
    await nav(page).getByRole('link', { name: 'Diario' }).click();
    await expect(page.getByRole('heading', { name: 'Diario', level: 1 })).toBeVisible();
  });
});
