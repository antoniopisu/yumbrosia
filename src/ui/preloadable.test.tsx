import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { preloadable, startPreloading } from './preloadable';

function Ready() {
  return <p>Schermata pronta</p>;
}

describe('schermate caricate in sottofondo', () => {
  it('dopo il caricamento in sottofondo si disegnano subito, senza passare da “Caricamento…”', async () => {
    const load = vi.fn(() => Promise.resolve(Ready));
    const Screen = preloadable(load);
    expect(load).not.toHaveBeenCalled();
    startPreloading(0);
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    await Promise.resolve();

    render(
      <Suspense fallback={<p>Caricamento…</p>}>
        <Screen />
      </Suspense>,
    );
    expect(screen.getByText('Schermata pronta')).toBeInTheDocument();
    expect(screen.queryByText('Caricamento…')).not.toBeInTheDocument();
  });

  it('se si apre prima che arrivi, funziona come un caricamento normale e lo fa una volta sola', async () => {
    let resolve: (c: typeof Ready) => void = () => undefined;
    const load = vi.fn(() => new Promise<typeof Ready>((r) => (resolve = r)));
    const Screen = preloadable(load);
    render(
      <Suspense fallback={<p>Caricamento…</p>}>
        <Screen />
      </Suspense>,
    );
    expect(screen.getByText('Caricamento…')).toBeInTheDocument();
    resolve(Ready);
    expect(await screen.findByText('Schermata pronta')).toBeInTheDocument();
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  });

  it('un errore di caricamento non resta in memoria: si riprova', async () => {
    const load = vi.fn<() => Promise<typeof Ready>>().mockRejectedValueOnce(new Error('rete assente')).mockResolvedValue(Ready);
    const Screen = preloadable(load);
    // Il primo tentativo (in sottofondo) fallisce in silenzio.
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    render(
      <Suspense fallback={<p>Caricamento…</p>}>
        <Screen />
      </Suspense>,
    );
    expect(await screen.findByText('Schermata pronta')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
