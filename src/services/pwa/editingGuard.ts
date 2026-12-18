import { useEffect, useSyncExternalStore } from 'react';

/**
 * Conta i moduli di inserimento aperti. Finché ce n'è almeno uno,
 * l'avviso di aggiornamento resta nascosto: l'aggiornamento ricarica la pagina
 * e non deve mai interrompere un inserimento.
 */
let openEditors = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): boolean {
  return openEditors > 0;
}

/** Da usare nei componenti che contengono un inserimento non ancora salvato. */
export function useEditingGuard(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    openEditors++;
    emit();
    return () => {
      openEditors--;
      emit();
    };
  }, [active]);
}

export function useIsEditing(): boolean {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
