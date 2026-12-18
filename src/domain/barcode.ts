/**
 * Codici a barre EAN/UPC: controllo della cifra di controllo e varianti da cercare.
 * (GS1: somma pesata 3/1 dalle cifre a destra, cifra di controllo = complemento a 10.)
 */

export function onlyDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

/** Verifica la cifra di controllo di un GTIN (EAN-8, UPC-A, EAN-13, GTIN-14). */
export function isValidGtin(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop() ?? -1;
  let sum = 0;
  digits.reverse().forEach((d, i) => {
    sum += d * (i % 2 === 0 ? 3 : 1);
  });
  return (10 - (sum % 10)) % 10 === check;
}

/** Espande un UPC-E (8 cifre) nel corrispondente UPC-A (12 cifre), o null se non è un UPC-E valido. */
export function upcEToUpcA(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const s = code.charAt(0);
  const d = code.slice(1, 7);
  const c = code.charAt(7);
  const last = Number(d.charAt(5));
  let body: string;
  if (last <= 2) body = `${d.slice(0, 2)}${d.charAt(5)}0000${d.slice(2, 5)}`;
  else if (last === 3) body = `${d.slice(0, 3)}00000${d.slice(3, 5)}`;
  else if (last === 4) body = `${d.slice(0, 4)}00000${d.charAt(4)}`;
  else body = `${d.slice(0, 5)}0000${d.charAt(5)}`;
  const upcA = `${s}${body}${c}`;
  return isValidGtin(upcA) ? upcA : null;
}

/**
 * Codici da provare per un prodotto, in ordine. Open Food Facts usa di norma 13 cifre:
 * un UPC-A (12) si prova anche con lo 0 iniziale, un UPC-E anche espanso.
 */
export function barcodeCandidates(raw: string): string[] {
  const code = onlyDigits(raw);
  if (code.length < 8 || code.length > 14) return [];
  const out: string[] = [];
  const add = (c: string | null) => {
    if (c && !out.includes(c)) out.push(c);
  };
  if (code.length === 12) {
    add(`0${code}`);
    add(code);
  } else if (code.length === 8) {
    add(code);
    const upcA = upcEToUpcA(code);
    if (upcA) add(`0${upcA}`);
  } else {
    add(code);
  }
  return out;
}

/** Il codice è plausibile? (lunghezza giusta e cifra di controllo corretta) */
export function isPlausibleBarcode(raw: string): boolean {
  const code = onlyDigits(raw);
  return isValidGtin(code) || (code.length === 8 && upcEToUpcA(code) !== null);
}
