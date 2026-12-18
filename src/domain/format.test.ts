import { describe, expect, it } from 'vitest';
import { formatBytes, formatGrams, formatKcal, formatNumber, parseDecimal } from './format';

describe('formattazione italiana', () => {
  it('usa la virgola decimale e il punto delle migliaia', () => {
    expect(formatNumber(1234.56, 1)).toBe('1.234,6');
    expect(formatNumber(0.5, 1)).toBe('0,5');
    expect(formatNumber(2, 1, 1)).toBe('2,0');
  });

  it('arrotonda solo in visualizzazione e non mostra -0', () => {
    expect(formatNumber(-0.04, 1)).toBe('0');
    expect(formatNumber(1999.6)).toBe('2.000');
  });

  it('i negativi usano il segno meno tipografico, e si rileggono', () => {
    expect(formatNumber(-0.33, 2)).toBe('\u22120,33');
    expect(parseDecimal('\u22120,33')).toBe(-0.33);
    expect(parseDecimal('-2')).toBe(-2);
  });

  it('un valore mancante non diventa mai 0', () => {
    expect(formatNumber(null)).toBe('—');
    expect(formatKcal(null)).toBe('—');
    expect(formatGrams(null)).toBe('—');
    expect(formatNumber(Number.NaN)).toBe('—');
  });

  it('formatta kcal, grammi e byte', () => {
    expect(formatKcal(1850.4)).toBe('1.850 kcal');
    expect(formatGrams(12.35)).toBe('12,4 g');
    expect(formatBytes(512)).toBe('512 byte');
    expect(formatBytes(1_500_000)).toBe('1,5 MB');
  });

  it('legge numeri con virgola o punto', () => {
    expect(parseDecimal('1,5')).toBe(1.5);
    expect(parseDecimal(' 12.25 ')).toBe(12.25);
    expect(parseDecimal('80')).toBe(80);
    expect(parseDecimal(',5')).toBe(0.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('1,2,3')).toBeNull();
  });
});
