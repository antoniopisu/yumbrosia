import { PackageSearch } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { lookupBarcode, type BarcodeLookup } from '../../data/offProducts';
import type { Food } from '../../domain/foods';
import { offErrorMessage } from '../../services/off/client';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { ScannerSheet } from './ScannerSheet';

type Step = { kind: 'scan' } | { kind: 'searching'; code: string } | { kind: 'result'; code: string; result: BarcodeLookup } | { kind: 'error'; code: string; message: string };

/**
 * Codice a barre → prodotto: fotocamera o codice scritto a mano, poi ricerca sul dispositivo
 * e (se attivo) su Open Food Facts. Se il prodotto non esiste, propone di crearlo con il codice già inserito.
 */
export function BarcodeFlow({ initialCode, onFood, onClose }: { initialCode?: string; onFood: (food: Food) => void; onClose: () => void }) {
  const [step, setStep] = useState<Step>(initialCode ? { kind: 'searching', code: initialCode } : { kind: 'scan' });
  const [, navigate] = useLocation();
  const emitFood = useEffectEvent((food: Food) => onFood(food));

  useEffect(() => {
    if (step.kind !== 'searching') return;
    const controller = new AbortController();
    lookupBarcode(step.code, undefined, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        if (result.kind === 'local' || result.kind === 'found') emitFood(result.food);
        else setStep({ kind: 'result', code: step.code, result });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setStep({ kind: 'error', code: step.code, message: offErrorMessage(error) });
      },
    );
    return () => controller.abort();
  }, [step]);

  if (step.kind === 'scan') return <ScannerSheet onClose={onClose} onCode={(code) => setStep({ kind: 'searching', code })} />;

  const createHref = (code: string) => `/alimenti/nuovo/codice/${code}`;
  const footer =
    step.kind === 'searching' ? null : (
      <div className="flex gap-2">
        <Button variant="secondary" block onClick={() => setStep({ kind: 'scan' })}>
          Altro codice
        </Button>
        {step.kind === 'error' ? (
          <Button block onClick={() => setStep({ kind: 'searching', code: step.code })}>
            Riprova
          </Button>
        ) : (
          <Button block onClick={() => navigate(createHref(step.code))}>
            Crea l’alimento
          </Button>
        )}
      </div>
    );

  return (
    <Sheet open onClose={onClose} title="Codice a barre" footer={footer}>
      <div className="flex flex-col items-center gap-3 py-4 text-center" role="status">
        <PackageSearch className="size-10 text-accent" aria-hidden="true" />
        <p className="font-mono text-subhead tabular">{step.code}</p>
        {step.kind === 'searching' ? <p>Cerco il prodotto…</p> : null}
        {step.kind === 'result' && step.result.kind === 'not-found' ? (
          <>
            <p className="font-semibold">Prodotto non trovato su Open Food Facts</p>
            <p className="text-subhead text-text-2">Puoi crearlo tu con i valori dell’etichetta: il codice è già inserito.</p>
          </>
        ) : null}
        {step.kind === 'result' && step.result.kind === 'disabled' ? (
          <>
            <p className="font-semibold">Open Food Facts è disattivato</p>
            <p className="text-subhead text-text-2">
              Il codice non è tra i tuoi alimenti. Puoi crearlo a mano o riattivare la ricerca in{' '}
              <Link href="/profilo/privacy" className="text-accent underline">
                Privacy
              </Link>
              .
            </p>
          </>
        ) : null}
        {step.kind === 'error' ? (
          <>
            <p className="font-semibold">Ricerca non riuscita</p>
            <p className="text-subhead text-text-2">{step.message}</p>
            <Button variant="plain" onClick={() => navigate(createHref(step.code))}>
              Crea l’alimento a mano
            </Button>
          </>
        ) : null}
      </div>
    </Sheet>
  );
}
