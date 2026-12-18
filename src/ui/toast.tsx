import { useEffect, useSyncExternalStore } from 'react';

interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

let current: Toast | null = null;
let counter = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

/** Mostra un messaggio breve, con un'eventuale azione (es. "Annulla"). */
export function showToast(message: string, action?: Toast['action']): void {
  current = action ? { id: ++counter, message, action } : { id: ++counter, message };
  emit();
}

export function dismissToast(): void {
  current = null;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const DURATION_MS = 5000;

export function Toaster() {
  const toast = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      if (current?.id === toast.id) dismissToast();
    }, DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div
      className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-40 mx-auto max-w-xl"
      role="status"
      aria-live="polite"
    >
      {toast ? (
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-text py-1.5 pr-1.5 pl-4 text-subhead text-bg shadow-lg">
          <span className="min-w-0 flex-1 py-2">{toast.message}</span>
          {toast.action ? (
            <button
              type="button"
              className="min-h-11 rounded-xl px-3 font-semibold text-accent-soft active:opacity-70"
              onClick={() => {
                toast.action?.run();
                dismissToast();
              }}
            >
              {toast.action.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
