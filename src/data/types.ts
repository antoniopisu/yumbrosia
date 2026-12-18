/** Riga chiave/valore della tabella meta. */
export interface MetaRow {
  key: string;
  value: unknown;
}

/** Valori ammessi in meta, per chiave. Gli istanti sono stringhe ISO 8601. */
export interface MetaValues {
  /** L'utente ha scelto di usare l'app in Safari invece di installarla. */
  installChoice: { choice: 'browser'; at: string };
  /** Esito dell'ultima richiesta di archiviazione persistente. */
  persist: { granted: boolean; at: string };
}

export type MetaKey = keyof MetaValues;

export interface MealSlot {
  id: string;
  name: string;
  order: number;
  archived: boolean;
}

/** Pasti predefiniti, con id stabili (utili anche per unire i backup). */
export const DEFAULT_MEAL_SLOTS: readonly MealSlot[] = [
  { id: 'colazione', name: 'Colazione', order: 0, archived: false },
  { id: 'pranzo', name: 'Pranzo', order: 1, archived: false },
  { id: 'cena', name: 'Cena', order: 2, archived: false },
  { id: 'spuntini', name: 'Spuntini', order: 3, archived: false },
];
