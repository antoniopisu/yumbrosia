import type { ReactNode } from 'react';

interface ScreenProps {
  title: string;
  subtitle?: string;
  /** Contenuto a destra del titolo (pulsanti). */
  actions?: ReactNode;
  /** Riga sopra il titolo, es. un pulsante "Indietro". */
  leading?: ReactNode;
  children: ReactNode;
}

/** Schermata con titolo grande in stile iOS e margini per safe area e barra inferiore. */
export function Screen({ title, subtitle, actions, leading, children }: ScreenProps) {
  return (
    <main
      className="mx-auto w-full max-w-xl px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+6.5rem)]"
      aria-labelledby="screen-title"
    >
      {leading ? <div className="mb-1 min-h-11">{leading}</div> : null}
      <header className="mb-5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 id="screen-title" className="text-large-title font-bold tracking-tight">
            {title}
          </h1>
          {subtitle ? <p className="text-subhead text-text-2">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </header>
      <div className="flex flex-col gap-6">{children}</div>
    </main>
  );
}
