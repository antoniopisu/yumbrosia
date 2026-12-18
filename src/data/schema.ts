import type { Transaction } from 'dexie';

/**
 * Schema IndexedDB versionato.
 *
 * REGOLE (vedi CLAUDE.md):
 * - Non modificare MAI una versione già pubblicata: aggiungine una nuova in fondo.
 * - Ogni versione nuova che trasforma dati ha una funzione `upgrade` e un test di migrazione.
 * - Il nome del database ha il prefisso dell'app: l'origine antoniopisu.github.io
 *   è condivisa con altre app e i loro database non vanno mai toccati.
 */
export const DB_NAME = 'yumbrosia';

export interface SchemaVersion {
  version: number;
  /** Indici Dexie: la prima voce è la chiave primaria. `null` elimina una tabella. */
  stores: Record<string, string | null>;
  upgrade?: (tx: Transaction) => Promise<void> | void;
}

export const SCHEMA_VERSIONS: readonly SchemaVersion[] = [
  {
    version: 1,
    stores: {
      /** Impostazioni e stato dell'app, chiave/valore. */
      meta: 'key',
      /** Profilo (una sola riga, id "me"). */
      profile: 'id',
      /** Obiettivi nutrizionali con data di inizio: l'obiettivo di un giorno è l'ultimo con startDate ≤ giorno. */
      goalPlans: 'id, startDate',
      /** Obiettivi di peso a termine. */
      weightGoals: 'id, startDate',
      /** Pasti (colazione, pranzo, cena, spuntini e personalizzati). */
      mealSlots: 'id, order',
      /** Alimenti creati a mano. */
      customFoods: 'id, barcode, updatedAt',
      /** Prodotti Open Food Facts consultati (separati dalla banca dati svizzera). */
      offProducts: 'barcode, fetchedAt',
      /** Ricette. */
      recipes: 'id, updatedAt',
      /** Preferiti, recenti e frequenti, per riferimento alimento ("fonte:id"). */
      foodUsage: 'ref, lastUsedAt',
      /** Voci del diario: ogni voce contiene una copia dei valori nutrizionali. */
      diaryEntries: 'id, date, [date+mealId]',
      /** Pasti salvati. */
      savedMeals: 'id',
      /** Note e stato della giornata (es. "incompleta"). */
      dayInfo: 'date',
      weights: 'id, date',
      measurements: 'id, date, [kind+date]',
      water: 'id, date',
      activities: 'id, date',
      /** Stime adattive del fabbisogno. */
      estimates: 'id, computedAt',
    },
  },
];

export const LATEST_SCHEMA_VERSION = SCHEMA_VERSIONS[SCHEMA_VERSIONS.length - 1]?.version ?? 1;
