import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding, continueInBrowser, nav, startApp } from './helpers.ts';

/**
 * Controllo automatico di accessibilità (axe-core, regole WCAG 2.x A/AA) sulle schermate principali,
 * in tema chiaro e scuro. Non sostituisce una prova con VoiceOver sull'iPhone, ma intercetta
 * etichette mancanti, contrasti insufficienti, ruoli ARIA sbagliati e simili.
 */
async function audit(page: Page, where: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const problems = results.violations
    .filter((v) => process.env.AXE_ALL === '1' || v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${where}: ${v.id} (${v.impact}) — ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(problems, problems.join('\n')).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`tema ${scheme === 'light' ? 'chiaro' : 'scuro'}`, () => {
    test.use({ colorScheme: scheme });

    test('guida all’installazione e onboarding', async ({ page }) => {
      await page.goto('./');
      await expect(page.getByRole('heading', { name: 'Installa Yumbrosia' })).toBeVisible();
      await audit(page, 'guida');
      await continueInBrowser(page);
      await completeOnboarding(page);
      await audit(page, 'onboarding, riepilogo');
    });

    test('schermate principali e pannelli', async ({ page }) => {
      await startApp(page);
      await page.getByRole('button', { name: '+250 ml' }).click();
      await audit(page, 'Oggi');

      await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
      await page.getByRole('searchbox', { name: 'Cerca un alimento' }).fill('mela');
      await expect(page.getByRole('button', { name: /^Mela, cruda/ })).toBeVisible();
      await audit(page, 'Aggiungi con risultati');
      await page.getByRole('button', { name: /^Mela, cruda/ }).click();
      await expect(page.getByRole('dialog', { name: 'Aggiungi al diario' })).toBeVisible();
      await audit(page, 'pannello alimento');
      await page.getByRole('dialog', { name: 'Aggiungi al diario' }).getByRole('button', { name: 'Aggiungi', exact: true }).click();

      await nav(page).getByRole('link', { name: 'Diario' }).click();
      await expect(page.getByRole('list', { name: 'Pasti' })).toBeVisible();
      await audit(page, 'Diario');

      await nav(page).getByRole('link', { name: 'Progressi' }).click();
      await expect(page.getByRole('heading', { name: 'Riepilogo settimanale' })).toBeVisible();
      await audit(page, 'Progressi');

      await nav(page).getByRole('link', { name: 'Profilo' }).click();
      await audit(page, 'Profilo');
      for (const [link, heading] of [
        [/Obiettivi nutrizionali/, 'Obiettivi'],
        [/Backup e ripristino/, 'Backup'],
        [/Privacy/, 'Privacy'],
        [/Fonti dei dati/, 'Fonti dei dati'],
      ] as const) {
        await nav(page).getByRole('link', { name: 'Profilo' }).click();
        await page.getByRole('link', { name: link }).click();
        await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
        await audit(page, heading);
      }
    });

    test('editor di ricette e alimenti', async ({ page }) => {
      await startApp(page);
      await nav(page).getByRole('link', { name: 'Aggiungi' }).click();
      await page.getByRole('link', { name: 'Nuova ricetta' }).click();
      await expect(page.getByRole('heading', { name: 'Nuova ricetta', level: 1 })).toBeVisible();
      await audit(page, 'Nuova ricetta');
      await page.goto('./#/alimenti/nuovo');
      await expect(page.getByRole('heading', { name: 'Nuovo alimento', level: 1 })).toBeVisible();
      await audit(page, 'Nuovo alimento');
    });
  });
}
