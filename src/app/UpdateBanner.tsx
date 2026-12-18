import { Sparkles } from 'lucide-react';
import { useIsEditing } from '../services/pwa/editingGuard';
import { useAppUpdate } from '../services/pwa/useAppUpdate';
import { Button } from '../ui/Button';

/**
 * Avviso "Nuova versione disponibile". Non compare mai durante un inserimento
 * e l'aggiornamento parte solo quando lo chiedi tu.
 */
export function UpdateBanner() {
  const { updateAvailable, applyUpdate, dismiss } = useAppUpdate();
  const editing = useIsEditing();
  if (!updateAvailable || editing) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-30 mx-auto max-w-xl rounded-2xl bg-surface p-4 pb-3 shadow-lg ring-1 ring-separator"
    >
      <div className="flex items-start gap-3">
        <Sparkles className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-subhead">
          <span className="block font-semibold">Nuova versione disponibile</span>
          <span className="block text-text-2">L’aggiornamento richiede un attimo. I tuoi dati restano dove sono.</span>
        </p>
      </div>
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="plain" onClick={dismiss}>
          Dopo
        </Button>
        <Button onClick={applyUpdate}>Aggiorna</Button>
      </div>
    </div>
  );
}
