import { useState } from 'react';

/** Stato controllabile dai test al posto del vero service worker. */
export const pwaStub = {
  needRefresh: false,
  updateCalls: 0,
  reset(): void {
    this.needRefresh = false;
    this.updateCalls = 0;
  },
};

export function useRegisterSW() {
  const needRefresh = useState(pwaStub.needRefresh);
  const offlineReady = useState(false);
  return {
    needRefresh,
    offlineReady,
    updateServiceWorker: (): Promise<void> => {
      pwaStub.updateCalls++;
      return Promise.resolve();
    },
  };
}
