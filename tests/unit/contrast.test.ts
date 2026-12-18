import { describe, expect, it } from 'vitest';
import css from '../../src/styles/index.css?raw';

/**
 * Verifica WCAG AA (4,5:1 per il testo normale) delle coppie di colori usate nell'interfaccia,
 * leggendo i token direttamente da src/styles/index.css, per il tema chiaro e quello scuro.
 */

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const match of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/gi)) {
    const [, name, value] = match;
    if (name && value) out[name] = value;
  }
  return out;
}

const lightBlock = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
const darkBlock = /prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** [testo, sfondo] */
const PAIRS: readonly [string, string][] = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'surface-2'],
  ['text-2', 'bg'],
  ['text-2', 'surface'],
  ['text-2', 'surface-2'],
  ['accent', 'bg'],
  ['accent', 'surface'],
  ['accent-text', 'accent'],
  ['accent-on-soft', 'accent-soft'],
  ['danger', 'surface'],
  ['bg', 'danger'],
  ['success', 'surface'],
];

describe.each([
  ['chiaro', tokens(lightBlock)],
  ['scuro', tokens(darkBlock)],
])('contrasto tema %s', (_name, t) => {
  it('trova i token nel CSS', () => {
    expect(Object.keys(t).length).toBeGreaterThan(10);
  });

  it.each(PAIRS)('%s su %s raggiunge 4,5:1', (fg, bg) => {
    const a = t[fg];
    const b = t[bg];
    expect(a, `token --${fg} mancante`).toBeDefined();
    expect(b, `token --${bg} mancante`).toBeDefined();
    expect(contrast(a ?? '', b ?? '')).toBeGreaterThanOrEqual(4.5);
  });
});
