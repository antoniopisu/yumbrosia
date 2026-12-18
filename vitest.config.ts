import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify('test'),
    __APP_BUILD__: JSON.stringify('test'),
  },
  resolve: {
    alias: {
      // Il modulo virtuale esiste solo con il plugin PWA: nei test usiamo uno stub controllabile.
      'virtual:pwa-register/react': fileURLToPath(new URL('./tests/stubs/pwa-register.ts', import.meta.url)),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/unit/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    // Fuso con ora legale: i test sulle date devono passare anche nei giorni di cambio dell'ora.
    env: { TZ: 'Europe/Rome' },
    // Il CSS va letto davvero (test di contrasto sui token): di default Vitest lo svuota.
    css: { include: [/index\.css/] },
  },
});
