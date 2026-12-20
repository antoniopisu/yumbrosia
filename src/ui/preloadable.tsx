import { lazy, useState, type ComponentType } from 'react';

/**
 * Caricamento in sottofondo dei pezzi dell'app.
 *
 * Con React.lazy la prima apertura di una schermata passa da Suspense, che tiene "Caricamento…" per almeno
 * 300 ms anche se il codice arriva subito dalla cache. Qui i pezzi si caricano dopo l'avvio, uno alla volta e
 * nei momenti liberi: al primo tocco la schermata è già pronta e si disegna senza attese.
 */

type Task = () => Promise<unknown>;

const queue: Task[] = [];
let started = false;
let running = false;

function whenIdle(run: () => void): void {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 1500 });
  else window.setTimeout(run, 120);
}

function pump(): void {
  if (!started || running) return;
  const next = queue.shift();
  if (!next) return;
  running = true;
  whenIdle(() => {
    void next()
      .catch(() => undefined)
      .finally(() => {
        running = false;
        pump();
      });
  });
}

/** Avvia i caricamenti in sottofondo (una volta sola), lasciando prima respirare l'avvio. */
export function startPreloading(delayMs = 500): void {
  if (started) return;
  started = true;
  window.setTimeout(pump, delayMs);
}

/**
 * Aggiunge un lavoro da fare in sottofondo, dopo quelli già in coda. Se lo registra un pezzo appena arrivato
 * (es. i grafici dentro Progressi) passa davanti: serve subito a quella schermata.
 */
export function preloadLater(task: Task): void {
  if (running) queue.unshift(task);
  else queue.push(task);
  pump();
}

/**
 * Come React.lazy, ma il pezzo entra nella coda dei caricamenti in sottofondo. Se è già arrivato, il
 * componente si disegna subito, senza Suspense. Altrimenti si comporta come lazy.
 */
export function preloadable<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let loaded: ComponentType<P> | null = null;
  let pending: Promise<ComponentType<P>> | null = null;
  const fetchComponent = (): Promise<ComponentType<P>> =>
    (pending ??= load().then(
      (component) => (loaded = component),
      (error: unknown) => {
        // Un errore (es. rete assente al primo avvio) non resta in memoria: si riprova alla prossima apertura.
        pending = null;
        throw error;
      },
    ));
  const Lazy = lazy(() => fetchComponent().then((component) => ({ default: component })));

  function Preloaded(props: P) {
    // Scelta fatta al montaggio: passare da lazy al componente vero a metà vita farebbe perdere lo stato.
    const [Component] = useState<ComponentType<P>>(() => loaded ?? Lazy);
    return <Component {...props} />;
  }

  preloadLater(fetchComponent);
  return Preloaded;
}
