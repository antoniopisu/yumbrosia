import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { msUntilNextDay, useToday } from './clock';

function Today() {
  return <p>{useToday()}</p>;
}

describe('giorno corrente', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('passa al giorno nuovo a mezzanotte, senza ricaricare', () => {
    vi.setSystemTime(new Date(2026, 11, 18, 23, 59, 0));
    render(<Today />);
    expect(screen.getByText('2026-12-18')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(61_000);
    });
    expect(screen.getByText('2026-12-19')).toBeInTheDocument();
  });

  it('si aggiorna quando l’app torna in primo piano (es. riaperta il mattino dopo)', () => {
    vi.setSystemTime(new Date(2026, 11, 18, 22, 0, 0));
    render(<Today />);
    // L'app sospesa non fa scattare i timer: il tempo passa "di colpo".
    vi.setSystemTime(new Date(2026, 11, 19, 8, 0, 0));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByText('2026-12-19')).toBeInTheDocument();
  });

  it('calcola l’attesa fino a mezzanotte anche nel giorno del cambio dell’ora', () => {
    // 29/3/2026 a Roma dura 23 ore: alle 12 mancano 12 ore (più il margine).
    expect(msUntilNextDay(new Date(2026, 2, 28, 12, 0, 0))).toBe(12 * 3_600_000 + 500);
    expect(msUntilNextDay(new Date(2026, 2, 29, 0, 0, 0))).toBe(23 * 3_600_000 + 500);
  });
});
