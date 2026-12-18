# Yumbrosia

Diario personale di calorie, macronutrienti e obiettivi, pensato per iPhone.
Si installa sulla schermata Home, funziona offline e **non ha server né account**: i dati restano sul dispositivo.

**App:** https://antoniopisu.github.io/yumbrosia/

> Yumbrosia fornisce stime a scopo informativo e non è un dispositivo medico. Le formule valgono per adulti in
> salute: in caso di minore età, gravidanza, allattamento o patologie chiedi consiglio a un medico o a un dietista.

## Installazione su iPhone

1. Apri l’indirizzo qui sopra con **Safari**.
2. Tocca **Condividi** (se non lo vedi, tocca prima il pulsante **⋯** nella barra di Safari).
3. Scegli **Aggiungi alla schermata Home**; se c’è l’opzione **Apri come app web**, lasciala attiva.
4. Tocca **Aggiungi** e apri Yumbrosia dall’icona.

Conviene installarla **prima** di iniziare: su iPhone i dati inseriti in Safari e quelli dell’app installata possono
restare separati. Gli aggiornamenti arrivano da soli: quando compare “Nuova versione disponibile”, tocca **Aggiorna**
(i dati non vengono toccati).

## Cosa fa

- **Profilo e obiettivi**: metabolismo basale con Mifflin-St Jeor e formula visibile, fabbisogno stimato, obiettivi
  di calorie, proteine, carboidrati, grassi, fibre e acqua modificabili a mano e anche diversi per giorno della
  settimana. Lo storico degli obiettivi ha una data di inizio: cambiarli non altera i giorni passati.
  In automatico non propone mai meno del metabolismo basale né un calo oltre l’1% del peso a settimana.
- **Obiettivo di peso** a termine, con traguardi ogni 4 settimane e proiezione (indicata come stima).
- **Diario**: pasti personalizzabili; grammi, millilitri (solo con densità nota) o porzioni con anteprima immediata;
  aggiunta rapida di calorie; preferiti, recenti e frequenti; pasti salvati; copia di pasti e giornate; note;
  eliminazione con “Annulla”. Ogni voce conserva una copia dei valori: correggere un alimento non cambia lo storico.
- **Ricerca** tra 1.216 alimenti della banca dati svizzera, i tuoi alimenti, i prodotti salvati e le ricette:
  ignora accenti e maiuscole, tollera errori di battitura, mostra sempre la fonte.
- **Prodotti confezionati** da Open Food Facts, solo su richiesta (pulsante o Invio, mai mentre scrivi) o con il
  **codice a barre** (fotocamera o codice scritto a mano). Dati incoerenti segnalati e correggibili solo in locale.
- **Ricette** con ingredienti crudi/cotti, peso finale da cotto, porzioni, valori per porzione e per 100 g.
- **Progressi**: peso con media mobile a 7 giorni, misure corporee, acqua, attività inserite a mano (le calorie
  entrano nell’obiettivo solo se lo attivi), grafici a 7, 30, 90 giorni e un anno, riepilogo settimanale e, dopo tre
  settimane di dati, una stima del fabbisogno reale con il suo intervallo di incertezza. I giorni non registrati non
  valgono zero.
- **Backup**: file JSON completo e versionato (con cifratura facoltativa AES-GCM), diario in CSV, salvataggio con il
  foglio di condivisione di iOS (File, iCloud Drive), ripristino con anteprima, unione o sostituzione.

## Privacy

- Nessun account, server, statistica d’uso, tracciamento, font o script esterni.
- Tutti i dati personali stanno in IndexedDB su questo dispositivo e non finiscono mai nel repository.
- L’unico servizio esterno è **Open Food Facts**: riceve solo il testo cercato o il codice a barre e il nome
  dell’app. Si può disattivare in Profilo → Privacy.
- La fotocamera si usa solo mentre lo scanner è aperto; le immagini non vengono salvate né inviate.
- Una Content Security Policy limita le connessioni all’app stessa e a Open Food Facts.

**Fai un backup regolare** (Profilo → Backup e ripristino): i dati esistono solo sull’iPhone. L’app ricorda il backup
dopo 7 giorni.

## Limiti noti

- Nessuna integrazione con Apple Salute e nessuna notifica programmata: una web app non può farle in modo affidabile.
- iOS chiede il permesso della fotocamera a ogni sessione dell’app installata.
- Lo spazio e l’archiviazione persistente valgono per l’intero dominio `antoniopisu.github.io`.
- L’accessibilità è verificata con test automatici (axe-core) e controlli di contrasto; la prova con VoiceOver va
  fatta sull’iPhone. La dimensione del testo di sistema (Dynamic Type) non viene seguita.
- La stima adattiva presuppone che nei giorni registrati sia stato segnato tutto e usa circa 7.700 kcal per kg.

## Fonti dei dati e licenze

- **Banca dati svizzera dei valori nutritivi**, versione 7.1 (01/07/2026), Ufficio federale della sicurezza
  alimentare e di veterinaria USAV — [naehrwertdaten.ch](https://naehrwertdaten.ch/it/). Uso consentito, anche in
  applicazioni diario alimentare, con l’indicazione della fonte. Valori per 100 g di parte edibile; dati mancanti,
  tracce e valori “<” sono riportati come tali.
- **Open Food Facts** — [openfoodfacts.org](https://openfoodfacts.org): database con licenza
  [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/), contenuti con Database Contents
  License (DbCL); le immagini (CC BY-SA) non sono usate. I prodotti sono tenuti separati dai dati svizzeri.
- **Riferimenti per i calcoli**: Mifflin MD, St Jeor ST et al., *Am J Clin Nutr* 1990;51:241-7; valori dietetici di
  riferimento EFSA per adulti; Regolamento (UE) n. 1169/2011 (fattori di conversione energetica, sale = sodio × 2,5).

### Software di terze parti

| Libreria | Licenza |
|---|---|
| React, React DOM | MIT |
| Dexie, dexie-react-hooks | Apache 2.0 |
| wouter | Unlicense |
| Lucide | ISC |
| MiniSearch | MIT |
| Zod | MIT |
| zxing-wasm (motore ZXing-C++) | MIT (Apache 2.0) |
| Workbox | MIT |

Strumenti di sviluppo: Vite, TypeScript, Tailwind CSS, Vitest, Testing Library, Playwright, axe-core, ESLint,
vite-plugin-pwa, read-excel-file.

## Sviluppo

Requisiti: Node.js 24 o successivo (la CI usa la versione in `.nvmrc`).

```bash
npm ci
npm run dev      # server di sviluppo
npm run check    # lint, tipi, test unitari, build ed end-to-end (WebKit, profilo iPhone)
```

Altri comandi:

| Comando | Cosa fa |
|---|---|
| `npm test` | test unitari (Vitest) |
| `npm run e2e` | test end-to-end con Playwright (richiede `npm run build`) |
| `npm run import:usav` | riscarica e converte la banca dati svizzera, verificandone l’impronta |
| `npm run icons` | rigenera le icone |

Struttura: `src/domain` (calcoli puri), `src/data` (IndexedDB con schema versionato e backup), `src/services`
(Open Food Facts, scanner, ricerca, PWA), `src/features` (schermate), `src/ui` (componenti).
Convenzioni, decisioni e fonti verificate sono in [CLAUDE.md](CLAUDE.md).

Ogni push su `main` esegue tutti i controlli e pubblica su GitHub Pages
([workflow](.github/workflows/ci.yml)).

## Licenza

Il repository non dichiara ancora una licenza per il proprio codice: in assenza di indicazioni valgono tutti i
diritti riservati. I dati e le librerie di terze parti restano soggetti alle rispettive licenze indicate sopra.
