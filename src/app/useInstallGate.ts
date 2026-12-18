import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback } from 'react';
import { db } from '../data/db';
import { setMeta } from '../data/meta';
import { isStandalone } from '../services/install';

export type GateState = 'loading' | 'guide' | 'app';

/**
 * In Safari mostra la guida all'installazione prima di tutto il resto,
 * a meno che l'utente abbia scelto esplicitamente di continuare nel browser.
 */
export function useInstallGate(): { state: GateState; continueInBrowser: () => void } {
  const standalone = isStandalone();
  // null = letto e assente; undefined = ancora in caricamento.
  const choice = useLiveQuery(async () => (await db.meta.get('installChoice')) ?? null, []);

  const continueInBrowser = useCallback(() => {
    void setMeta('installChoice', { choice: 'browser', at: new Date().toISOString() });
  }, []);

  if (standalone) return { state: 'app', continueInBrowser };
  if (choice === undefined) return { state: 'loading', continueInBrowser };
  return { state: choice ? 'app' : 'guide', continueInBrowser };
}
