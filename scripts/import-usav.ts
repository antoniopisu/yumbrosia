/**
 * Converte l'Excel ufficiale della Banca dati svizzera dei valori nutritivi nel JSON compatto dell'app.
 *
 *   npm run import:usav             usa data/raw/usav-it.xlsx, scaricandolo se manca
 *   npm run import:usav -- --check  converte e valida senza scrivere
 *
 * La fonte (URL, versione, impronta SHA-256) è in data/usav-source.json. Se il file scaricato
 * ha un'impronta diversa, lo script si ferma: va verificata la nuova versione e aggiornata la fonte.
 * L'Excel non si committa (data/raw/ è in .gitignore).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import readXlsxFile from 'read-excel-file/node';
import { usavDatasetSchema, type UsavDataset } from '../src/data/usav/schema.ts';
import { convertSheet, EXPECTED_UNIT, type Cell } from './usav/convert.ts';
import { NUTRIENT_KEYS } from '../src/domain/nutrients.ts';

interface Source {
  name: string;
  publisher: string;
  version: string;
  releaseDate: string;
  url: string;
  downloadUrl: string;
  sha256: string;
  sheet: string;
  terms: string;
}

const root = new URL('../', import.meta.url);
const source = JSON.parse(readFileSync(new URL('data/usav-source.json', root), 'utf8')) as Source;
const rawFile = new URL('data/raw/usav-it.xlsx', root);
const outFile = new URL('src/data/usav/usav-data.json', root);
const checkOnly = process.argv.includes('--check');

function log(message: string): void {
  process.stdout.write(`${message}\n`);
}

async function download(): Promise<void> {
  log(`Scarico ${source.downloadUrl}`);
  const response = await fetch(source.downloadUrl, {
    headers: { 'User-Agent': 'yumbrosia-import/1 (+https://github.com/antoniopisu/yumbrosia)' },
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Download non riuscito: HTTP ${response.status}. Scarica il file a mano da ${source.url}`);
  mkdirSync(new URL('data/raw/', root), { recursive: true });
  writeFileSync(rawFile, Buffer.from(await response.arrayBuffer()));
}

async function main(): Promise<void> {
  if (!existsSync(rawFile)) await download();
  const bytes = readFileSync(rawFile);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== source.sha256) {
    throw new Error(
      `Impronta del file diversa da quella attesa.\n  attesa:  ${source.sha256}\n  trovata: ${sha256}\n` +
        'Probabilmente è uscita una nuova versione: verificala e aggiorna data/usav-source.json.',
    );
  }

  const sheets = (await readXlsxFile(rawFile.pathname)) as { sheet: string; data: Cell[][] }[];
  const sheet = sheets.find((s) => s.sheet === source.sheet);
  if (!sheet) throw new Error(`Foglio "${source.sheet}" non trovato. Fogli presenti: ${sheets.map((s) => s.sheet).join(', ')}`);
  const title = String(sheet.data[0]?.[0] ?? '');
  if (!title.includes(`V ${source.version}`)) throw new Error(`Il titolo del foglio non indica la versione ${source.version}: "${title}"`);

  const { foods, stats } = convertSheet(sheet.data);
  const dataset: UsavDataset = usavDatasetSchema.parse({
    format: 1,
    source: {
      name: source.name,
      publisher: source.publisher,
      version: source.version,
      releaseDate: source.releaseDate,
      url: source.url,
      downloadUrl: source.downloadUrl,
      sha256,
      terms: source.terms,
      basis: EXPECTED_UNIT,
    },
    nutrients: [...NUTRIENT_KEYS],
    foods,
  });

  log(`Alimenti: ${stats.rows} (con densità: ${stats.withDensity})`);
  log(`Valori in tracce: ${stats.traces}; valori "< x": ${stats.lessThan}`);
  log(`Valori mancanti per nutriente: ${NUTRIENT_KEYS.map((k) => `${k} ${stats.missing[k]}`).join(', ')}`);

  if (checkOnly) {
    log('Controllo completato, nessun file scritto.');
    return;
  }
  const json = `${JSON.stringify(dataset)}\n`;
  writeFileSync(outFile, json);
  log(`Scritto ${outFile.pathname.replace(root.pathname, '')} (${(json.length / 1024).toFixed(0)} KiB)`);
}

main().catch((error: unknown) => {
  process.stderr.write(`ERRORE: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
