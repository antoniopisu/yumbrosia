import { expect, type Page } from '@playwright/test';

/** Primo avvio in Safari: salta la guida all'installazione. */
export async function continueInBrowser(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Installa Yumbrosia' })).toBeVisible();
  await page.getByRole('button', { name: 'Continua nel browser' }).click();
  await expect(page.getByText('Continuare in Safari?')).toBeVisible();
  await page.getByRole('button', { name: 'Continua', exact: true }).click();
}

/** Onboarding con dati di prova inventati (adulto, 80,5 kg, 178 cm, attività moderata, calo). */
export async function completeOnboarding(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Ciao!' })).toBeVisible();
  await page.getByRole('button', { name: 'Iniziamo' }).click();
  await page.getByLabel('Data di nascita').fill('1990-05-10');
  await page.getByText('Maschile', { exact: true }).click();
  await page.getByLabel('Altezza').fill('178');
  await page.getByLabel('Peso').fill('80,5');
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByText('Moderato', { exact: false }).first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByText('Perdere peso').click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await expect(page.getByRole('heading', { name: 'I tuoi obiettivi' })).toBeVisible();
}

export async function startApp(page: Page): Promise<void> {
  await continueInBrowser(page);
  await completeOnboarding(page);
  await page.getByRole('button', { name: 'Salva e inizia' }).click();
  await expect(page.getByRole('heading', { name: 'Oggi', level: 1 })).toBeVisible();
}

export function nav(page: Page) {
  return page.getByRole('navigation', { name: 'Navigazione principale' });
}
