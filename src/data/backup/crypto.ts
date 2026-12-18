import { BACKUP_FORMAT, type EncryptedBackup } from './schema';

/**
 * Cifratura facoltativa dei backup con Web Crypto (nessuna libreria esterna).
 * - Chiave: PBKDF2-HMAC-SHA256, 600.000 iterazioni (raccomandazione OWASP), sale casuale di 16 byte.
 * - Cifrario: AES-GCM a 256 bit, IV casuale di 12 byte (96 bit, raccomandato dalla specifica), mai riusato:
 *   ogni esportazione genera sale e IV nuovi.
 * AES-GCM autentica i dati: una password sbagliata o un file alterato fanno fallire la decifratura.
 */
export const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export class WrongPasswordError extends Error {
  constructor() {
    super('Password errata oppure file danneggiato.');
    this.name = 'WrongPasswordError';
  }
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptText(plaintext: string, password: string, iterations = PBKDF2_ITERATIONS): Promise<EncryptedBackup> {
  if (!password) throw new Error('Password vuota');
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(password, salt, iterations);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext)));
  return {
    app: 'yumbrosia',
    kind: 'encrypted-backup',
    format: BACKUP_FORMAT,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
    data: toBase64(data),
  };
}

export async function decryptText(envelope: EncryptedBackup, password: string): Promise<string> {
  const key = await deriveKey(password, fromBase64(envelope.kdf.salt), envelope.kdf.iterations);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(envelope.cipher.iv) }, key, fromBase64(envelope.data));
    return new TextDecoder().decode(plain);
  } catch {
    throw new WrongPasswordError();
  }
}
