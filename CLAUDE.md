# Yumbrosia

PWA personale in italiano per calorie, macro e obiettivi. Si installa sulla schermata Home
dell'iPhone ed è pubblicata su GitHub Pages: `https://antoniopisu.github.io/yumbrosia/`.
Nessun backend: tutti i dati personali stanno in IndexedDB sul dispositivo.

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run dev` | server di sviluppo (senza service worker né CSP) |
| `npm run lint` | ESLint con regole type-aware, React hooks e accessibilità |
| `npm run typecheck` | TypeScript su app (`tsconfig.json`) e config/script (`tsconfig.node.json`) |
| `npm test` | unit test Vitest (jsdom, fake-indexeddb, fuso `Europe/Rome`) |
| `npm run build` | build di produzione in `dist/` con service worker e CSP |
| `npm run e2e` | Playwright su WebKit con profilo iPhone 15 (richiede la build), compreso il controllo axe-core in chiaro e scuro |
| `npm run check` | tutto quanto sopra, in ordine |
| `npm run icons` | rigenera le icone PNG in `public/icons/` |
| `npm run import:usav` | scarica (se manca) l'Excel svizzero, verifica l'impronta, converte in `src/data/usav/usav-data.json` (`-- --check` per solo validare) |

Fine fase = `npm run check` verde + prova nel browser + commit.
CI: `.github/workflows/ci.yml` esegue gli stessi controlli e pubblica su Pages da `main`.

## Struttura

```
src/app/        shell: router (hash), barra inferiore, avviso aggiornamento, guida installazione
src/features/   schermate (today, diary, add, progress, profile, install, …)
src/domain/     funzioni PURE: date, formati, nutrienti, quantità/unità, energia (Mifflin), obiettivi, diario (nessun I/O)
src/data/       Dexie: schema versionato, migrazioni, repository, hook (useLiveQuery); usav/ = banca dati svizzera
src/services/   PWA, archiviazione, install, ricerca (MiniSearch); poi Open Food Facts, scanner, backup
src/ui/         componenti propri (nessuna libreria UI)
tests/          setup, stub, unit trasversali, e2e Playwright
scripts/        script Node (TypeScript eseguito direttamente da Node ≥ 24); usav/convert.ts conversione pura e testata
```

## Convenzioni (non negoziabili)

- **Privacy**: nessun backend, account, analytics, tracker, font o script da CDN. Nessun `console.*`
  nell'app (lint). Nessun dato personale reale nel repository, nei test o nelle fixture.
- **Rete**: `fetch` & co. sono vietati dal lint fuori da `src/services/off/` e `src/data/usav/`.
  La CSP in `vite.config.ts` elenca le uniche destinazioni (`connect-src`): l'app e i due host di Open Food Facts.
  OFF si contatta SOLO su azione esplicita (pulsante/Invio, codice a barre), mai mentre si scrive, e mai se
  `settings.offEnabled` è falso. Limiti locali 14 letture/9 ricerche al minuto (`RateLimiter`), timeout 10 s,
  429 blocca per `Retry-After`. Identificazione con header `X-User-Agent` (il browser non permette lo User-Agent;
  il server OFF lo legge, vedi `conf/nginx/snippets/productopener-mappings.include`).
- **Open Food Facts** (`src/services/off/`): API v3.6, nutrienti da `nutrition.input_sets` (etichetta, nell'unità di
  vendita) o `aggregated_set`; kJ→kcal con 4,184; sale = sodio × 2,5; modificatore `<` → qualificatore.
  Prodotti salvati in `offProducts` (fonte e data), correzioni dell'utente in `overrides` (mai inviate).
  Controlli di plausibilità in `src/domain/quality.ts`. Attribuzione ODbL in ricerca, dettaglio prodotto e Fonti.
  Nessuna immagine dei prodotti. Nei test nessuna richiesta reale: fixture inventate e `page.route` in Playwright.
- **Scanner**: `zxing-wasm/reader` caricato solo all'apertura; il `.wasm` è un asset del bundle (precache) e
  `locateFile` impedisce il download dal CDN predefinito. CSP con `'wasm-unsafe-eval'`. La fotocamera si spegne
  alla chiusura, su `visibilitychange` e `pagehide`. Due letture uguali di fila prima di accettare un codice.
- **Origine condivisa**: `antoniopisu.github.io` ospita anche Conti (database `conti`, cache `conti-*`).
  Ogni nome di database/cache/chiave usa il prefisso `yumbrosia`. Non cancellare mai database o cache
  di altri; la cancellazione totale tocca solo i nostri. `persist()` e lo spazio usato valgono per l'intera origine.
- **Database**: `src/data/schema.ts`. Non modificare mai una versione pubblicata: aggiungerne una nuova
  in fondo a `SCHEMA_VERSIONS`, con `upgrade` se trasforma dati, e un test di migrazione
  (il test generico in `db.test.ts` apre ogni versione precedente e verifica l'arrivo all'ultima).
- **Date**: il giorno del diario è una `LocalDate` `YYYY-MM-DD` locale (`src/domain/dates.ts`),
  mai un timestamp UTC. L'aritmetica sui giorni passa da `addDays`/`daysBetween` (sicure con l'ora legale).
  Settimana da lunedì. Gli istanti (es. "salvato alle") sono stringhe ISO.
  Nelle schermate "oggi" si legge con `useToday()` (`src/services/clock.ts`), non con `todayLocal()` durante il
  disegno: l'app installata resta sospesa per ore e deve passare al giorno nuovo a mezzanotte e alla riapertura.
  `todayLocal()` va bene per i valori iniziali dei moduli e nel codice non React.
- **Numeri**: i calcoli lavorano sui valori pieni; si arrotonda solo in `src/domain/format.ts`.
  Formato italiano con raggruppamento forzato (`1.850 kcal`). Valore mancante = `null`, mostrato come "—", mai 0.
- **Aggiornamenti**: service worker in modalità prompt. Ogni modulo di inserimento chiama
  `useEditingGuard(true)` finché ha modifiche non salvate: l'avviso di aggiornamento resta nascosto.
- **UI**: aree toccabili ≥ 44×44 px, input ≥ 16 px, contrasto AA verificato da
  `tests/unit/contrast.test.ts` sui token di `src/styles/index.css`, `prefers-reduced-motion` rispettato.
  Icone: Lucide (ISC), incluse nel bundle. Nessuna immagine dei prodotti: solo icone per categoria.
  Nei pannelli (`Sheet`, `<dialog>` nativo) il campo da mettere a fuoco usa `autoFocus` dei nostri campi, che
  aggiungono `data-autofocus`: `showModal()` altrimenti porterebbe il focus sul pulsante Chiudi.
  Chiusura animata senza toccare chi usa `Sheet`: allo smontaggio ne scivola via una copia inerte
  (`[data-sheet-exit]`, aria-hidden, nessun tocco) mentre la vera è già tolta; Esc passa da `onClose` come Chiudi.
  Nei test e2e le animazioni sono ridotte (`reducedMotion` in `playwright.config.ts`), tranne in `fluidity.spec.ts`.
  Macronutrienti sempre con gli stessi colori: proteine `--chart-1`, carboidrati `--chart-2`, grassi `--chart-3`;
  oltre l'obiettivo il colore è `--chart-above` (arancio, mai rosso). Negativi con il segno meno tipografico (−).
- **Scorrimento**: lo gestisce l'app (`src/app/useScrollMemory.ts`, `history.scrollRestoration = 'manual'`): una
  schermata nuova si apre dall'inizio; tornando alla pagina sopra, a quella da cui si era venuti o con Indietro del
  browser si ritrova la posizione. Nessuno stato "Caricamento…" visibile mentre si leggono i dati: spazio vuoto.
- **Lingua**: interfaccia, commenti e messaggi di commit in italiano.
- **Import con estensione `.ts`**: solo nei file condivisi con gli script Node (`src/domain/nutrients.ts`,
  `src/data/usav/schema.ts`), perché Node esegue il TypeScript senza bundler.
- **Valori nutrizionali**: `number | null`; tracce e `<x` valgono 0 con qualificatore (`tr`, `<0.6`) mostrato all'utente.
  I totali con dati mancanti si mostrano come "≥ X". Le voci del diario contengono una copia (`FoodSnapshot`)
  dell'alimento: modificare o eliminare l'alimento non cambia lo storico.
- **Unità**: g ↔ ml solo con densità nota (126 alimenti svizzeri la hanno); porzioni sempre in unità di base.
- **Backup** (`src/data/backup/`): formato JSON versionato (`app`, `kind`, `format`, `schemaVersion`,
  `appVersion`, `exportedAt`, `data`), validato con Zod prima di toccare i dati. **Ogni nuova tabella con dati
  dell'utente va aggiunta a `backupDataSchema` (con `.default([])`), a `createBackup` e ad `applyBackup`**, con
  test del ciclo esporta/importa. Import in UNA transazione Dexie (sostituzione o unione; nell'unione vince
  `updatedAt`/`createdAt` più recente, altrimenti resta il dato presente). Backup con schema più recente: rifiutati.
  Cifratura: PBKDF2-HMAC-SHA256 600.000 iterazioni + AES-GCM 256, sale 16 byte e IV 12 byte nuovi a ogni export.
  Esportazione in due tocchi (Prepara → Salva) perché `navigator.share` richiede un tocco recente.
  `meta` non va nel backup: contiene solo stato del dispositivo (installazione, persist, ultimo backup).
- **Ricette** (`src/domain/recipes.ts`): ingredienti con copia dei valori e stato crudo/cotto (il nome della banca
  dati lo suggerisce: "secco" conta come crudo, "bollito/al vapore/…" come cotto). Con il peso da cotto la ricetta
  diventa un alimento per 100 g con porzione in grammi; senza, un alimento per porzione. Un nutriente mancante in un
  ingrediente resta mancante nella ricetta.
- **Progressi**: una pesata al giorno (id = data), misure con id `tipo:data`, acqua e attività come voci libere.
  Media mobile a 7 giorni di calendario sui soli giorni con dato. Le kcal dell'attività entrano nell'obiettivo solo
  con `settings.activityInBudget` (spento di default); le kcal le inserisce l'utente, nessuna stima.
- **Statistiche** (`src/domain/stats.ts`): un giorno è "registrato", "parziale" (segnato dall'utente, con kcal
  mancanti, o il giorno in corso) o "vuoto". Solo i registrati entrano in medie, aderenza (±10% dell'obiettivo) e
  stima. I giorni vuoti non valgono mai 0: nei grafici sono buchi. 7/30 giorni per giorno, 90/365 per settimana.
- **Stima adattiva** (`src/domain/adaptive.ts`): finestra di 28 giorni fino a ieri; servono ≥21 giorni registrati,
  ≥8 pesate distribuite su ≥21 giorni. Fabbisogno = media mangiata − pendenza del peso (regressione) × 7.700;
  intervallo al 95% da errore della media e della pendenza. La proposta di obiettivi si applica solo con
  "Applica da oggi" (piano con origine "adattivo"), con le stesse regole di sicurezza della proposta iniziale.
- **Grafici** (`src/features/charts/`, caricati in lazy loading): SVG propri, un solo asse y, barre/linee/punti,
  tooltip al tocco, sintesi testuale per VoiceOver e tabella "Mostra i dati". Colori: categoriali slot 1–3 della
  palette validata (`--chart-1..3`), divergente blu/grigio/arancio per l'aderenza (niente rosso: tono neutro).
  Palette verificata con lo script del metodo dataviz (CVD e contrasto; in chiaro 2 colori < 3:1 → etichette
  dirette e tabella obbligatorie).
- **Caricamento pigro**: in `src/app/App.tsx` solo Oggi, barra, guida e banner sono nel codice iniziale; le altre
  schermate sono `preloadable` (`src/ui/preloadable.tsx`), non `lazy`: dopo l'avvio si caricano in sottofondo, una
  alla volta nei momenti liberi (prima i tab, poi banca dati e indice di ricerca, poi le sottopagine), e se sono già
  arrivate si disegnano senza Suspense. `React.lazy` da solo terrebbe il "Caricamento…" per almeno 300 ms
  (`FALLBACK_THROTTLE_MS` di React). Il router usa una posizione differita (`useDeferredValue`): se un pezzo non è
  ancora arrivato resta visibile la schermata precedente. Zod, MiniSearch, il client OFF e la banca dati svizzera
  restano fuori dal codice iniziale: non importarli da `data/hooks.ts` né da Oggi (il catalogo è in `data/catalog.ts`).
  L'indice di ricerca si costruisce una volta e si riusa finché non cambiano alimenti personali, prodotti o ricette.
- **Accessibilità**: `tests/e2e/a11y.spec.ts` fallisce su violazioni axe gravi o critiche (`AXE_ALL=1` per vedere
  anche le minori). Il nome accessibile di un pulsante deve contenere il testo visibile (WCAG 2.5.3).
- **Tempi**: `nowIso()` è strettamente crescente nella sessione (ordinamenti e "togli l'ultima" senza ambiguità).
- **Cancellazione totale**: elimina solo il database `yumbrosia` (non le cache dell'app né altri database).
- **Pasti nascosti**: restano nello storico. Diario e Oggi mostrano i pasti visibili più quelli nascosti (o
  sconosciuti, "Altro pasto") che hanno voci quel giorno (`mealsForDay` in `src/data/meals.ts`): una voce che conta
  nei totali non sparisce mai dalla vista. Almeno un pasto resta sempre visibile.
- **Obiettivi**: `goalPlans` con `startDate`; un piano nello stesso giorno sostituisce il precedente; l'obiettivo di un
  giorno è l'ultimo piano con data ≤ giorno, più l'eventuale valore del giorno della settimana (0 = lunedì).

## Decisioni prese (18/12/2026)

- Nome **Yumbrosia** (yum + ambrosia, "cibo degli dei"), repository `yumbrosia`, stile sobrio iOS,
  font di sistema, accento color miele, anello delle calorie in Home.
- Stack: React 19, TypeScript **6.0** strict (typescript-eslint non supporta ancora la 7), Vite 8,
  Tailwind 4, Dexie 4, vite-plugin-pwa 2, Zod 4, wouter (hash router), Vitest 5, Playwright WebKit,
  ESLint **9** (eslint-plugin-jsx-a11y non supporta ancora la 10).
- Banca dati svizzera: nel repository solo il JSON convertito, con attribuzione; l'Excel originale
  non si committa (`data/raw/`, lo script lo riscarica e ne verifica l'impronta).
- Open Food Facts: header `X-User-Agent: Yumbrosia/<versione> (https://github.com/antoniopisu/yumbrosia)`;
  ricerca testuale con Search-a-licious e ripiego sulla v1 `/cgi/search.pl`; niente immagini.
- Profilo con data di nascita (non età). Minorenni: solo obiettivi manuali con avviso.
- Nutrienti: kcal, proteine, carboidrati, grassi, fibre + zuccheri, grassi saturi, sale.
- Totali con valori mancanti: "almeno X" con segnalazione. Tracce e `<x` contano 0 ma restano indicati.
- `npm audit`: 4 vulnerabilità moderate in `glob`/`minimatch` via `workbox-build`, solo in fase di build
  (non finiscono nell'app). Ricontrollare a ogni aggiornamento di vite-plugin-pwa.

## Fonti verificate per i calcoli (18/12/2026)

- Mifflin-St Jeor (PubMed 2305711): uomini 10·kg + 6,25·cm − 5·anni + 5; donne … − 161. Ricavata su 19–78 anni.
- EFSA DRV Finder (dati ufficiali `data.json`), adulti: grassi 20–35 %E, carboidrati 45–60 %E, proteine PRI 0,83 g/kg,
  fibre AI 25 g, acqua totale AI 2,0 L (donne) / 2,5 L (uomini) compresa quella degli alimenti.
- Reg. (UE) 1169/2011 all. XIV: carboidrati 4, proteine 4, grassi 9, fibre 2, alcol 7, polioli 2,4 kcal/g.
- Scelte dell'app (dichiarate come stime): fattori di attività 1,2–1,9; calo proposto 0,5% del peso/settimana
  (mai oltre 1%), aumento 0,25%; 7.700 kcal/kg; mai sotto il metabolismo basale in automatico; ripartizione
  proposta grassi 30%, carboidrati 50%, proteine il resto ma ≥ 0,83 g/kg.
- Excel USAV v7.1, foglio "Alimenti generici": 1.216 alimenti, tutti "per 100 g di parte edibile", colonna Densità
  (126 valori), valori `nd` (mancante), `tr.` (tracce), `<x`. Sinonimi separati da `;`. Impronta in `data/usav-source.json`.

## Fatti verificati per le fasi successive (18/12/2026)

- Banca dati svizzera v7.1 (01/07/2026), un file Excel per lingua:
  https://naehrwertdaten.ch/it/downloads/ → `Banca_dati_svizzera_dei_valori_nutritivi.xlsx`.
  Uso consentito anche commerciale e in app diario "con l'indicazione della fonte"; la pagina
  "Informazioni giuridiche" (2019) chiede autorizzazione scritta per la riproduzione: tensione segnalata,
  l'utente ha scelto di procedere con attribuzione. Valori per 100 g di parte edibile; nessuna tabella
  di densità trovata. Codifica di tracce/`<`/mancanti da verificare sul file.
- Open Food Facts (ri-verificato in fase 4): v3.6 con `nutrition.aggregated_set.per` sempre "100g" o "100ml" e
  `input_sets` dell'etichetta (`per`, `per_quantity`, `per_unit`, `source`), valori con `unit` e `modifier`.
  Search-a-licious restituisce anche `nutriments` nei risultati e accetta `X-User-Agent` nel CORS (max-age 600).
  CORS reale verificato da WebKit (lettura prodotto e ricerca). Condizioni d'uso: citare Open Food Facts e la
  licenza ODbL con link; uso "1 chiamata = 1 azione reale dell'utente"; copia locale per uso personale ammessa.
- Open Food Facts: API v3 consigliata (v2 deprecata). v3 prodotto assente → HTTP 404 e
  `result.id = "product_not_found"`. Dalla v3.6 i nutrienti sono in `product.nutrition`
  (`aggregated_set`, `input_sets`) e `nutriments` è vuoto: decidere la versione in fase 4.
  Ricerca testuale: non in v2/v3; v1 `/cgi/search.pl` (legacy) o Search-a-licious
  `https://search.openfoodfacts.org/search?q=…&langs=it&page_size=…&fields=…` (v0.1.0).
  Limiti: 15 letture prodotto/min e 10 ricerche/min per IP; possibile ban IP; 503 per limiti globali.
  CORS: `Access-Control-Allow-Origin: *` su world.openfoodfacts.org; `X-User-Agent` è tra gli header ammessi.
  Licenze: ODbL (database), DbCL (contenuti), CC BY-SA (immagini). Staging: world.openfoodfacts.net (auth off/off).
- Backup (verificato il 18/12/2026): OWASP Password Storage Cheat Sheet, PBKDF2-HMAC-SHA256 600.000 iterazioni;
  MDN AesGcmParams, IV di 96 bit unico per ogni cifratura; MDN Navigator.share, file con `canShare({files})`,
  `AbortError` se l'utente annulla, `NotAllowedError` senza interazione recente. Versione iOS del supporto ai file
  non leggibile su MDN: si rileva a runtime con download come ripiego.
- Scanner: `zxing-wasm` (MIT) build `zxing-wasm/reader` (~1 MB wasm). Di default scarica il wasm da jsDelivr:
  usare `prepareZXingModule({ overrides: { locateFile } })` con il file incluso nel bundle. Serve `'wasm-unsafe-eval'` in CSP.

## Fasi

1. ✅ Base, PWA, database, CI/deploy, guida installazione
2. ✅ Importazione alimenti, ricerca, profilo, obiettivi, diario
3. ✅ Backup e ripristino
4. ✅ Open Food Facts e codice a barre
5. ✅ Ricette, pasti salvati, peso, acqua, attività
6. ✅ Grafici, riepiloghi, stima adattiva
7. ✅ Accessibilità, prestazioni, rifiniture, README

## Prestazioni (fase 7)

- Codice iniziale ~383 KB (121 KB gzip, era 646/196): soprattutto React e Dexie. Zod in un pezzo separato
  (~92 KB), catalogo/ricerca ~23 KB, grafici ~29 KB, lettore di codici 43 KB + wasm 959 KB (in precache).
- Fluidità (20/12/2026, WebKit con profilo iPhone 15 e 120 giorni di dati): prima apertura di una schermata da
  ~310 ms ("Caricamento…") a 15–30 ms; cambio di schermata successivo 15–30 ms; nessun fotogramma perso scrivendo
  nella ricerca. Script di misura fuori dal repository: ripeterle con Playwright se cambia la navigazione.

## Verificabile solo su iPhone reale

Installazione e modalità standalone, separazione dei dati Safari/app, esito di `persist()`,
barra di stato in chiaro/scuro, safe area, fotocamera, foglio di condivisione (Salva in File / iCloud), scelta
del file di backup dall'app File, VoiceOver,
aggiornamento in standalone, avvio offline dall'icona.
