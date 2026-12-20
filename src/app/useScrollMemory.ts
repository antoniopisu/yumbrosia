import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Posizione di scorrimento tra una schermata e l'altra, come nelle app iOS:
 * una schermata nuova si apre dall'inizio; tornando indietro si ritrova il punto in cui la si era lasciata.
 */

export interface ScrollMemory {
  /** Ultima posizione verticale vista per ogni percorso. */
  positions: Map<string, number>;
  /** Da dove si è arrivati a ogni percorso: tornarci vuol dire "indietro". */
  cameFrom: Map<string, string>;
}

export function createScrollMemory(): ScrollMemory {
  return { positions: new Map(), cameFrom: new Map() };
}

/** "/profilo" è sopra "/profilo/obiettivi". La Home "/" non è sopra le altre schermate: sono tab alla pari. */
function isAbove(parent: string, child: string): boolean {
  return parent !== '/' && child.startsWith(`${parent}/`);
}

/**
 * Dove portare lo scorrimento passando da `from` a `to`. `traversal` = Indietro/Avanti del browser.
 * Aggiorna la memoria: un'apertura nuova dimentica la posizione precedente di quella schermata.
 */
export function scrollTargetFor(memory: ScrollMemory, from: string, to: string, traversal: boolean): number {
  const goingBack = traversal || isAbove(to, from) || memory.cameFrom.get(from) === to;
  if (goingBack) return memory.positions.get(to) ?? 0;
  memory.cameFrom.set(to, from);
  memory.positions.delete(to);
  return 0;
}

/**
 * Porta lo scorrimento a `target`. Se la schermata non è ancora alta abbastanza (i dati arrivano dal database
 * in qualche fotogramma) riprova per poco, e smette appena l'utente tocca lo schermo.
 */
function scrollToWhenPossible(target: number): () => void {
  window.scrollTo(0, target);
  if (target === 0 || window.scrollY >= target - 1) return () => undefined;
  let frames = 0;
  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('wheel', stop);
  };
  const retry = () => {
    window.scrollTo(0, target);
    if (window.scrollY >= target - 1 || ++frames > 30) stop();
    else raf = requestAnimationFrame(retry);
  };
  raf = requestAnimationFrame(retry);
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('wheel', stop, { passive: true });
  return stop;
}

export function useScrollMemory(location: string): void {
  const memory = useRef<ScrollMemory | null>(null);
  const current = useRef(location);
  /** Hash raggiunto con Indietro/Avanti del browser (evento popstate), finché non lo si usa. */
  const traversedTo = useRef<string | null>(null);

  useEffect(() => {
    // Lo scorrimento lo decide l'app: il browser non deve ripristinarlo da sé.
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const onScroll = () => {
      memory.current ??= createScrollMemory();
      memory.current.positions.set(current.current, window.scrollY);
    };
    const onPopState = () => {
      traversedTo.current = window.location.hash.replace(/^#/, '') || '/';
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  // Prima che la schermata nuova compaia: niente fotogramma nella posizione sbagliata.
  useLayoutEffect(() => {
    const from = current.current;
    if (from === location) return;
    current.current = location;
    memory.current ??= createScrollMemory();
    const traversal = traversedTo.current === location;
    traversedTo.current = null;
    return scrollToWhenPossible(scrollTargetFor(memory.current, from, location, traversal));
  }, [location]);
}
