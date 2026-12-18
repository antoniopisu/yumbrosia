import { useSyncExternalStore } from 'react';
import { todayLocal, type LocalDate } from '../domain/dates';

/**
 * Il giorno di oggi come stato React.
 *
 * Su iPhone un'app installata resta sospesa in memoria anche per ore: riaprendola il mattino dopo,
 * Oggi, Diario e Aggiungi devono passare al nuovo giorno senza ricaricare la pagina.
 * La data si ricontrolla quando l'app torna in primo piano e allo scoccare della mezzanotte.
 * React confronta il valore (una stringa): le schermate si ridisegnano solo se il giorno è cambiato.
 */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Millisecondi fino a poco dopo la prossima mezzanotte locale (sicuro con l'ora legale). */
export function msUntilNextDay(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime() + 500;
}

function schedule(): void {
  clearTimeout(timer);
  timer = listeners.size > 0 ? setTimeout(notify, msUntilNextDay()) : undefined;
}

function notify(): void {
  for (const listener of listeners) listener();
  schedule();
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', notify);
    window.addEventListener('pageshow', notify);
    schedule();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', notify);
      window.removeEventListener('pageshow', notify);
      schedule();
    }
  };
}

export function useToday(): LocalDate {
  return useSyncExternalStore(subscribe, todayLocal, todayLocal);
}
