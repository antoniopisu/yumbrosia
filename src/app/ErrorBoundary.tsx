import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';

interface State {
  failed: boolean;
}

/**
 * Se una schermata va in errore, si mostra un messaggio calmo invece di una pagina bianca.
 * I dati sono in IndexedDB e non vengono toccati. Nessun dettaglio dell'errore finisce nei log.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Volutamente vuoto: niente log (potrebbero contenere dati personali).
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto flex min-h-[70dvh] w-full max-w-xl flex-col items-center justify-center gap-3 px-6 text-center" role="alert">
        <TriangleAlert className="size-10 text-accent" aria-hidden="true" />
        <h1 className="text-title font-semibold">Qualcosa non ha funzionato</h1>
        <p className="text-subhead text-text-2">I tuoi dati sono al sicuro sul dispositivo. Ricaricare di solito risolve.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-2 min-h-11 rounded-xl bg-accent px-5 font-semibold text-accent-text active:opacity-80"
        >
          Ricarica
        </button>
      </main>
    );
  }
}
