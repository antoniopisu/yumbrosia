/**
 * Formattazione all'italiana. Qui, e solo qui, si arrotonda: i calcoli lavorano
 * sempre sui valori pieni.
 */

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(min: number, max: number): Intl.NumberFormat {
  const key = `${min}:${max}`;
  let f = formatters.get(key);
  if (!f) {
    // useGrouping 'always': "1.850" anche a 4 cifre (la regola CLDR italiana non raggruppa sotto 10.000
    // e i motori possono differire: così il risultato è lo stesso su Safari, Chrome e Node).
    f = new Intl.NumberFormat('it-IT', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: 'always' });
    formatters.set(key, f);
  }
  return f;
}

/** Numero con virgola decimale e punto delle migliaia. `null` diventa "—". */
export function formatNumber(value: number | null, maxDecimals = 0, minDecimals = 0): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const out = formatter(minDecimals, maxDecimals).format(value);
  // Evita "-0" dopo l'arrotondamento; per i negativi il segno meno tipografico (−), largo quanto il +.
  return /^-0([,.]0*)?$/.test(out) ? out.slice(1) : out.replace(/^-/, '\u2212');
}

export function formatKcal(value: number | null): string {
  return value === null ? '—' : `${formatNumber(value)} kcal`;
}

export function formatGrams(value: number | null, maxDecimals = 1): string {
  return value === null ? '—' : `${formatNumber(value, maxDecimals)} g`;
}

const bytesUnits = ['byte', 'kB', 'MB', 'GB'] as const;

export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < bytesUnits.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${formatNumber(value, unit === 0 ? 0 : 1)} ${bytesUnits[unit] ?? 'byte'}`;
}

/**
 * Legge un numero scritto da una persona: accetta virgola o punto come separatore
 * decimale e spazi. Restituisce null se il testo non è un numero.
 * Il punto delle migliaia non è ammesso (ambiguo con il punto decimale): "1.500" = 1,5.
 */
export function parseDecimal(text: string): number | null {
  const cleaned = text.trim().replace(/\s+/g, '').replace(/^\u2212/, '-').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}
