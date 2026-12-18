import { Apple, Coffee, Moon, Sandwich, UtensilsCrossed, type LucideIcon } from 'lucide-react';

/** Icone dei pasti predefiniti (id stabili); i pasti personalizzati usano le posate. */
const BY_MEAL: Record<string, LucideIcon> = {
  colazione: Coffee,
  pranzo: Sandwich,
  cena: Moon,
  spuntini: Apple,
};

/** Icona decorativa del pasto, nello stesso riquadro color miele delle righe del Profilo. */
export function MealIcon({ mealId, muted = false }: { mealId: string; muted?: boolean }) {
  const Icon = BY_MEAL[mealId] ?? UtensilsCrossed;
  return (
    <span
      className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${muted ? 'bg-surface-2 text-text-2' : 'bg-accent-soft text-accent-on-soft'}`}
      aria-hidden="true"
    >
      <Icon className="size-5" />
    </span>
  );
}
