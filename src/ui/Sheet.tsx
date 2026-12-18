import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Azioni fisse in basso (es. pulsante Salva). */
  footer?: ReactNode;
}

/**
 * Pannello dal basso basato su <dialog> nativo: gestione del focus, tasto Esc e
 * annuncio a VoiceOver sono quelli del sistema.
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

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="sheet m-0 mx-auto mt-auto max-h-[92dvh] w-full max-w-xl overflow-hidden rounded-t-3xl bg-bg p-0 text-text backdrop:bg-black/45 open:flex open:flex-col"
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
