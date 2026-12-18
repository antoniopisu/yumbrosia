/**
 * Lettore di codici a barre con zxing-wasm (MIT, motore ZXing-C++ Apache 2.0), INCLUSO nel bundle:
 * non si usa BarcodeDetector (assente in Safari iOS) e il file .wasm non viene mai scaricato da un CDN
 * (comportamento predefinito della libreria, disattivato qui con locateFile).
 * Questo modulo si carica solo quando si apre lo scanner.
 */
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

let prepared = false;

function prepare(): void {
  if (prepared) return;
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
    },
  });
  prepared = true;
}

export interface DecodedBarcode {
  text: string;
  format: string;
}

/** Cerca un codice EAN/UPC in un fotogramma; null se non ne trova uno valido. */
export async function decodeFrame(image: ImageData): Promise<DecodedBarcode | null> {
  prepare();
  const results = await readBarcodes(image, {
    formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'],
    tryHarder: true,
    maxNumberOfSymbols: 1,
  });
  const valid = results.find((r) => r.isValid && /^\d{8,14}$/.test(r.text));
  return valid ? { text: valid.text, format: valid.format } : null;
}
