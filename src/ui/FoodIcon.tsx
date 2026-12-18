import {
  Apple,
  Beef,
  Cake,
  Carrot,
  ChefHat,
  CookingPot,
  Croissant,
  CupSoda,
  Droplets,
  Egg,
  Fish,
  Flame,
  Ham,
  Milk,
  Nut,
  Package,
  Pill,
  Popcorn,
  Shapes,
  Sprout,
  UtensilsCrossed,
  Wheat,
  Wine,
  type LucideIcon,
} from 'lucide-react';
import type { FoodSource } from '../domain/foods';

/** Icona per categoria principale della banca dati svizzera (nessuna immagine dei prodotti). */
const BY_CATEGORY: Record<string, LucideIcon> = {
  Cibi: CookingPot,
  Verdure: Carrot,
  'Carne e frattaglie': Beef,
  Dolciumi: Cake,
  'Prodotti a base di cereali, legumi e patate': Wheat,
  'Latte e prodotti di latte': Milk,
  Frutta: Apple,
  'Pane, fiocchi e cereali per la prima colazione': Croissant,
  'Prodotti carnei e insaccati': Ham,
  'Grassi e oli': Droplets,
  Pesce: Fish,
  'Alimenti proteici a base vegetale e alternative ai prodotti animali': Sprout,
  Diversi: Shapes,
  'Bevande alcoliche': Wine,
  'Bevande analcoliche': CupSoda,
  'Noci, semi e frutti oleosi': Nut,
  'Snack salati': Popcorn,
  Uova: Egg,
  'Alimenti speciali': Pill,
};

const SPECIAL: Record<'quick' | 'recipe' | 'off' | 'default', LucideIcon> = { quick: Flame, recipe: ChefHat, off: Package, default: UtensilsCrossed };

/** Chiave dell'icona: la categoria principale, oppure "quick", "recipe" o "default". */
export function iconKey(category: string | undefined, source?: FoodSource | 'quick'): string {
  if (source === 'quick' || source === 'recipe' || source === 'off') return source;
  const main = category?.split('/')[0];
  return main && main in BY_CATEGORY ? main : 'default';
}

const ICONS: Record<string, LucideIcon> = { ...BY_CATEGORY, ...SPECIAL };

export function FoodIcon({ category, source, size = 'md' }: { category?: string | undefined; source?: FoodSource | 'quick'; size?: 'sm' | 'md' }) {
  const Icon = ICONS[iconKey(category, source)] ?? UtensilsCrossed;
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-on-soft ${size === 'sm' ? 'size-8' : 'size-10'}`}
      aria-hidden="true"
    >
      <Icon className={size === 'sm' ? 'size-4' : 'size-5'} />
    </span>
  );
}
