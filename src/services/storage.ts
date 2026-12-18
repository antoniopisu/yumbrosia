import { getMeta, setMeta } from '../data/meta';

/**
 * Archiviazione persistente: chiede al browser di non cancellare i dati quando lo spazio scarseggia.
 * Nota: vale per l'intera origine antoniopisu.github.io, quindi anche per le altre app ospitate lì.
 */
export type PersistStatus = 'persistente' | 'non-persistente' | 'non-supportato';

function storageManager(): StorageManager | null {
  if (typeof navigator === 'undefined' || !('storage' in navigator)) return null;
  return typeof navigator.storage.persisted === 'function' ? navigator.storage : null;
}

export async function getPersistStatus(): Promise<PersistStatus> {
  const storage = storageManager();
  if (!storage) return 'non-supportato';
  try {
    return (await storage.persisted()) ? 'persistente' : 'non-persistente';
  } catch {
    return 'non-supportato';
  }
}

/** Chiede la persistenza e registra l'esito in meta. */
export async function requestPersist(): Promise<PersistStatus> {
  const storage = storageManager();
  if (!storage || typeof storage.persist !== 'function') return 'non-supportato';
  let granted = false;
  try {
    granted = await storage.persist();
  } catch {
    granted = false;
  }
  await setMeta('persist', { granted, at: new Date().toISOString() });
  return granted ? 'persistente' : 'non-persistente';
}

/** Al primo avvio (o se non ancora concessa) prova a ottenere la persistenza, senza insistere a ogni apertura. */
export async function ensurePersistOnce(): Promise<void> {
  if ((await getPersistStatus()) !== 'non-persistente') return;
  const last = await getMeta('persist');
  if (last && !last.granted && Date.now() - Date.parse(last.at) < 24 * 60 * 60 * 1000) return;
  await requestPersist();
}

export interface StorageUsage {
  usage: number;
  quota: number;
}

export async function getStorageUsage(): Promise<StorageUsage | null> {
  const storage = storageManager();
  if (!storage || typeof storage.estimate !== 'function') return null;
  try {
    const { usage, quota } = await storage.estimate();
    return usage !== undefined && quota !== undefined ? { usage, quota } : null;
  } catch {
    return null;
  }
}
