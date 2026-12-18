// Genera le icone PNG dell'app senza dipendenze esterne: `npm run icons`.
// Disegno: sfondo color miele con una goccia di nettare bianca (l'ambrosia degli dei).
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

type RGB = [number, number, number];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size: number, pixel: (x: number, y: number) => RGB): Buffer {
  const row = size * 3 + 1;
  const raw = Buffer.alloc(row * size);
  for (let y = 0; y < size; y++) {
    raw[y * row] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x, y);
      const i = y * row + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // profondità
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const TOP: RGB = [246, 170, 40];
const BOTTOM: RGB = [205, 105, 12];
const WHITE: RGB = [255, 255, 255];
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Goccia: cerchio in basso unito a un cono con la punta in alto. */
function insideDrop(px: number, py: number, size: number, scale: number): boolean {
  const cx = size / 2;
  const r = size * 0.2 * scale;
  const cy = size / 2 + size * 0.08 * scale;
  const d = size * 0.42 * scale; // distanza punta-centro
  if (Math.hypot(px - cx, py - cy) <= r) return true;
  const tipY = cy - d;
  const alpha = Math.asin(r / d);
  const coneLen = Math.sqrt(d * d - r * r) * Math.cos(alpha);
  const dy = py - tipY;
  return dy >= 0 && dy <= coneLen && Math.abs(px - cx) <= dy * Math.tan(alpha);
}

/** Riflesso: piccola mezzaluna color miele dentro la goccia. */
function insideShine(px: number, py: number, size: number, scale: number): boolean {
  const cx = size / 2 - size * 0.02 * scale;
  const cy = size / 2 + size * 0.1 * scale;
  const r = size * 0.13 * scale;
  const inner = Math.hypot(px - cx, py - cy) <= r;
  const cut = Math.hypot(px - (cx + size * 0.03 * scale), py - (cy - size * 0.03 * scale)) <= r;
  return inner && !cut;
}

function draw(size: number, scale: number): (x: number, y: number) => RGB {
  const S = 4;
  return (x, y) => {
    const bg = mix(TOP, BOTTOM, y / size);
    let drop = 0;
    let shine = 0;
    for (let sy = 0; sy < S; sy++) {
      for (let sx = 0; sx < S; sx++) {
        const px = x + (sx + 0.5) / S;
        const py = y + (sy + 0.5) / S;
        if (insideDrop(px, py, size, scale)) {
          drop++;
          if (insideShine(px, py, size, scale)) shine++;
        }
      }
    }
    const withDrop = mix(bg, WHITE, drop / (S * S));
    return mix(withDrop, mix(TOP, BOTTOM, 0.35), (shine / (S * S)) * 0.85).map(Math.round) as RGB;
  };
}

const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });
const files: [string, number, number][] = [
  ['favicon-32.png', 32, 1.1],
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['apple-touch-icon.png', 180, 1],
  ['icon-maskable-512.png', 512, 0.78],
];
for (const [name, size, scale] of files) {
  writeFileSync(new URL(name, out), png(size, draw(size, scale)));
  process.stdout.write(`ok ${name}\n`);
}
