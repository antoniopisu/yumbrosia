import { Barcode, ChefHat, Flame, PencilLine, Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { Screen } from '../../ui/Screen';

interface Option {
  label: string;
  detail: string;
  icon: ReactNode;
}

const OPTIONS: readonly Option[] = [
  { label: 'Cerca un alimento', detail: 'Banca dati svizzera, prodotti salvati e tuoi alimenti', icon: <Search className="size-5" /> },
  { label: 'Scansiona un codice a barre', detail: 'Prodotti confezionati da Open Food Facts', icon: <Barcode className="size-5" /> },
  { label: 'Aggiunta rapida', detail: 'Solo calorie, senza alimento', icon: <Flame className="size-5" /> },
  { label: 'Nuovo alimento', detail: 'Valori per 100 g, 100 ml o porzione', icon: <PencilLine className="size-5" /> },
  { label: 'Nuova ricetta', detail: 'Ingredienti, peso da cotto e porzioni', icon: <ChefHat className="size-5" /> },
];

export function AddScreen() {
  return (
    <Screen title="Aggiungi">
      <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface" aria-label="Modi per aggiungere">
        {OPTIONS.map((o) => (
          <li key={o.label} className="flex min-h-14 items-center gap-3 px-4 py-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-on-soft" aria-hidden="true">
              {o.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block">{o.label}</span>
              <span className="block text-footnote text-text-2">{o.detail}</span>
            </span>
            <span className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-footnote text-text-2">In arrivo</span>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
