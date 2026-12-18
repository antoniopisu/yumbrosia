import { Globe } from 'lucide-react';
import { useState } from 'react';
import { openOffResult } from '../../data/offProducts';
import { formatNumber } from '../../domain/format';
import type { Food } from '../../domain/foods';
import { offClient, offErrorMessage } from '../../services/off/client';
import { OFF_ATTRIBUTION, OFF_LICENSE_URL } from '../../services/off/config';
import type { OffSearchResult } from '../../services/off/mapper';
import { Button } from '../../ui/Button';
import { FoodIcon } from '../../ui/FoodIcon';

type State = { kind: 'idle' } | { kind: 'loading'; query: string } | { kind: 'done'; query: string; results: OffSearchResult[] } | { kind: 'error'; query: string; message: string };

export function OffAttribution() {
  return (
    <p className="px-4 text-center text-footnote text-text-2">
      {OFF_ATTRIBUTION.replace(' (ODbL).', '')}{' '}
      (
      <a href={OFF_LICENSE_URL} target="_blank" rel="noreferrer noopener" className="text-accent underline">
        ODbL
      </a>
      ),{' '}
      <a href="https://openfoodfacts.org" target="_blank" rel="noreferrer noopener" className="text-accent underline">
        openfoodfacts.org
      </a>
      .
    </p>
  );
}

/**
 * Ricerca di prodotti confezionati su Open Food Facts. Parte SOLO col pulsante (o Invio nel campo):
 * mai a ogni tasto, per rispettare il limite di 10 ricerche al minuto.
 */
export function OffSearch({ query, trigger, onFood }: { query: string; trigger: number; onFood: (food: Food) => void }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [opening, setOpening] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [lastTrigger, setLastTrigger] = useState(trigger);
  const q = query.trim();

  const run = () => {
    if (!q) return;
    setState({ kind: 'loading', query: q });
    setOpenError(null);
    offClient.search(q).then(
      (results) => setState({ kind: 'done', query: q, results }),
      (error: unknown) => setState({ kind: 'error', query: q, message: offErrorMessage(error) }),
    );
  };

  // Invio nel campo di ricerca (contatore incrementato dal genitore): stato derivato, senza effetti.
  if (trigger !== lastTrigger) {
    setLastTrigger(trigger);
    if (q && state.kind !== 'loading') run();
  }

  const open = (r: OffSearchResult) => {
    setOpening(r.barcode);
    setOpenError(null);
    openOffResult(r.barcode).then(
      (food) => {
        setOpening(null);
        if (food) onFood(food);
        else setOpenError('Questo prodotto non è più disponibile su Open Food Facts.');
      },
      (error: unknown) => {
        setOpening(null);
        setOpenError(offErrorMessage(error));
      },
    );
  };

  const stale = state.kind !== 'idle' && state.query !== q;

  return (
    <section aria-label="Open Food Facts" className="flex flex-col gap-2">
      {state.kind === 'idle' || stale || state.kind === 'error' ? (
        <Button variant="secondary" onClick={run} disabled={!q}>
          <Globe className="size-5" aria-hidden="true" /> Cerca “{q}” su Open Food Facts
        </Button>
      ) : null}
      {state.kind === 'loading' && !stale ? (
        <p className="text-center text-subhead text-text-2" role="status">
          Ricerca su Open Food Facts…
        </p>
      ) : null}
      {state.kind === 'error' && !stale ? (
        <p className="rounded-xl bg-surface p-3 text-subhead" role="alert">
          {state.message}
        </p>
      ) : null}
      {state.kind === 'done' && !stale ? (
        state.results.length === 0 ? (
          <p className="rounded-xl bg-surface p-3 text-center text-subhead text-text-2">Nessun prodotto trovato su Open Food Facts.</p>
        ) : (
          <>
            <h2 className="px-4 text-footnote font-medium text-text-2 uppercase">Open Food Facts</h2>
            <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
              {state.results.map((r) => (
                <li key={r.barcode}>
                  <button
                    type="button"
                    disabled={opening !== null}
                    onClick={() => open(r)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2 disabled:opacity-60"
                  >
                    <FoodIcon source="off" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{r.name}</span>
                      <span className="block truncate text-footnote text-text-2">
                        Open Food Facts · {r.kcal === null ? 'kcal n.d.' : `${formatNumber(r.kcal)} kcal/100 g o ml`}
                        {r.brand ? ` · ${r.brand}` : ''}
                        {r.quantity ? ` · ${r.quantity}` : ''}
                      </span>
                    </span>
                    {opening === r.barcode ? <span className="text-footnote text-text-2">…</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )
      ) : null}
      {openError ? (
        <p className="rounded-xl bg-surface p-3 text-subhead" role="alert">
          {openError}
        </p>
      ) : null}
      {state.kind === 'done' && !stale ? <OffAttribution /> : null}
    </section>
  );
}
