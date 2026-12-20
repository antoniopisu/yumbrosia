import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end su WebKit con profilo iPhone. Attenzione: è il motore di Safari su macOS/Linux,
 * non Safari per iOS. Installazione, fotocamera, foglio di condivisione e modalità standalone
 * si verificano solo su un iPhone reale.
 * Richiede una build già fatta (`npm run build`).
 */
const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}/yumbrosia/`;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: BASE_URL,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    // Animazioni ridotte: alla chiusura dei pannelli non resta la copia che scivola via, con testi doppi.
    // Le animazioni vere hanno un test apposito (fluidity.spec.ts).
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
  },
  projects: [{ name: 'iphone-webkit', use: { ...devices['iPhone 15'] } }],
});
