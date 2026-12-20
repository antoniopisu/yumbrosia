import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Azioni fisse in basso (es. pulsante Salva). */
  footer?: ReactNode;
}

/** Aspetto del pannello, condiviso con la copia che scivola via alla chiusura. */
const PANEL = 'overflow-hidden rounded-t-3xl bg-bg p-0 text-text';
const EXIT_MS = 280;
/** Stessa curva dell'apertura (index.css): parte svelta e rallenta, come i fogli di iOS. */
const EXIT_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

interface ExitSnapshot {
  panel: HTMLElement;
  rect: DOMRect;
  scrolls: [HTMLElement, number][];
}

/**
 * Copia visiva del pannello, presa un attimo prima che React lo tolga dalla pagina: valori dei campi e
 * scorrimento compresi, senza id né nomi (non deve interferire con il resto della pagina).
 */
function snapshotSheet(dialog: HTMLDialogElement): ExitSnapshot | null {
  if (!dialog.open || typeof dialog.animate !== 'function') return null;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const rect = dialog.getBoundingClientRect();
  if (rect.height === 0) return null;
  const panel = document.createElement('div');
  panel.className = `${PANEL} flex flex-col`;
  for (const child of Array.from(dialog.children)) panel.append(child.cloneNode(true));
  const originals = dialog.querySelectorAll<HTMLElement>('*');
  const copies = panel.querySelectorAll<HTMLElement>('*');
  const scrolls: [HTMLElement, number][] = [];
  originals.forEach((original, i) => {
    const copy = copies[i];
    if (!copy) return;
    copy.removeAttribute('id');
    copy.removeAttribute('name');
    if (original.scrollTop > 0) scrolls.push([copy, original.scrollTop]);
    if (original instanceof HTMLInputElement && copy instanceof HTMLInputElement) {
      if (original.type === 'checkbox' || original.type === 'radio') copy.checked = original.checked;
      else if (original.type !== 'file') copy.value = original.value;
    } else if ((original instanceof HTMLTextAreaElement || original instanceof HTMLSelectElement) && (copy instanceof HTMLTextAreaElement || copy instanceof HTMLSelectElement)) {
      copy.value = original.value;
    }
  });
  return { panel, rect, scrolls };
}

/** La copia scivola giù e lo sfondo schiarisce; poi sparisce. Non riceve tocchi né è letta da VoiceOver. */
function playExit({ panel, rect, scrolls }: ExitSnapshot): void {
  const layer = document.createElement('div');
  layer.dataset.sheetExit = '';
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  // Sopra la barra dei tab (z-20), sotto avvisi e messaggi (z-30, z-40). Stili via CSSOM: la CSP li permette.
  Object.assign(layer.style, { position: 'fixed', inset: '0', zIndex: '25', pointerEvents: 'none' });
  const backdrop = document.createElement('div');
  Object.assign(backdrop.style, { position: 'absolute', inset: '0', background: 'rgb(0 0 0 / 0.45)' });
  Object.assign(panel.style, {
    position: 'absolute',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
  });
  layer.append(backdrop, panel);
  document.body.append(layer);
  for (const [element, top] of scrolls) element.scrollTop = top;
  const remove = () => layer.remove();
  const timing: KeyframeAnimationOptions = { duration: EXIT_MS, easing: EXIT_EASING, fill: 'forwards' };
  panel.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }], timing);
  backdrop.animate([{ opacity: 1 }, { opacity: 0 }], timing).finished.then(remove, remove);
  // Se la pagina va in background l'animazione si ferma: la copia sparisce comunque.
  window.setTimeout(remove, EXIT_MS + 300);
}

/**
 * Pannello dal basso basato su <dialog> nativo: gestione del focus, tasto Esc e
 * annuncio a VoiceOver sono quelli del sistema. Entra scorrendo dal basso e, quando si chiude
 * (Chiudi, Esc o dopo un salvataggio), ne scivola via una copia: la chiusura non è un salto.
 */
export function Sheet({ open, onClose, title, children, footer }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // showModal sposta il focus sul primo elemento (il pulsante Chiudi): il campo con autoFocus non lo riceverebbe,
      // perché React lo mette a fuoco quando il pannello è ancora chiuso. Lo si rimette a fuoco qui.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Il pannello viene tolto dalla pagina insieme al suo componente: qui è ancora visibile, se ne prende la copia.
  useLayoutEffect(() => {
    const dialog = ref.current;
    return () => {
      if (!dialog) return;
      const snapshot = snapshotSheet(dialog);
      if (!snapshot) return;
      queueMicrotask(() => {
        // Ancora nella pagina: era lo smontaggio simulato di StrictMode, non una chiusura.
        if (dialog.isConnected) return;
        // Un altro pannello ha preso il suo posto (es. dallo scanner al prodotto): basta la sua entrata.
        if (document.querySelector('dialog.sheet')) return;
        playExit(snapshot);
      });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        // Esc: si chiude come con il pulsante, così anche la chiusura è animata.
        event.preventDefault();
        onClose();
      }}
      className={`sheet m-0 mx-auto mt-auto max-h-[92dvh] w-full max-w-xl ${PANEL} backdrop:bg-black/45 open:flex open:flex-col`}
    >
      <header className="flex items-center gap-2 border-b border-separator bg-surface px-4 py-2">
        <h2 id={titleId} className="min-w-0 flex-1 truncate text-body font-semibold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="flex size-11 items-center justify-center rounded-full text-text-2 active:bg-surface-2"
          aria-label="Chiudi"
        >
          <X className="size-6" aria-hidden="true" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">{children}</div>
      {footer ? (
        <footer className="border-t border-separator bg-surface px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">{footer}</footer>
      ) : (
        <div className="pb-[env(safe-area-inset-bottom)]" />
      )}
    </dialog>
  );
}
