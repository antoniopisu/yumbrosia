import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Prefisso unico per database, cache e manifest.
 * antoniopisu.github.io è un'origine condivisa con altre app (es. Conti):
 * non usare mai nomi generici e non toccare database o cache altrui.
 */
const APP_ID = 'yumbrosia';
const BASE = `/${APP_ID}/`;

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const build = (process.env.APP_BUILD ?? 'locale').slice(0, 7);

/**
 * Content-Security-Policy, solo nella build (in sviluppo Vite inietta stili inline).
 * connect-src elenca TUTTE le destinazioni di rete ammesse: l'app stessa e Open Food Facts.
 * 'wasm-unsafe-eval' serve solo a compilare il lettore di codici a barre (WebAssembly incluso nel bundle).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' https://world.openfoodfacts.org https://search.openfoodfacts.org",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'yumbrosia-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      );
    },
  };
}

export default defineConfig({
  base: BASE,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(build),
  },
  build: {
    sourcemap: false,
  },
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon-32.png'],
      manifest: {
        id: BASE,
        name: 'Yumbrosia',
        short_name: 'Yumbrosia',
        description: 'Diario di calorie, macro e obiettivi. I dati restano sul tuo iPhone.',
        lang: 'it',
        dir: 'ltr',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f2f2f7',
        theme_color: '#f2f2f7',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Il nome della cache contiene il prefisso dell'app e lo scope: non collide con altre app.
        cacheId: APP_ID,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,json,wasm}'],
        navigateFallback: 'index.html',
        // Nessuna cache runtime: le risposte di rete esterne non passano dal service worker.
        runtimeCaching: [],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
});
