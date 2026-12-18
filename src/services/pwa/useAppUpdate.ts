import { useRegisterSW } from 'virtual:pwa-register/react';

const HOUR = 60 * 60 * 1000;

/**
 * Registrazione del service worker in modalità "prompt": una nuova versione
 * viene scaricata in background ma si attiva solo quando l'utente tocca "Aggiorna".
 * I dati sono in IndexedDB e non vengono toccati dall'aggiornamento.
 */
export function useAppUpdate(): {
  updateAvailable: boolean;
  applyUpdate: () => void;
  dismiss: () => void;
} {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = (): void => {
        if (!navigator.onLine) return;
        registration.update().catch(() => {
          // Rete assente o server irraggiungibile: si riprova al prossimo controllo.
        });
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
      setInterval(check, HOUR);
    },
  });

  return {
    updateAvailable: needRefresh,
    applyUpdate: () => {
      void updateServiceWorker(true);
    },
    dismiss: () => {
      setNeedRefresh(false);
    },
  };
}
