import { ExternalLink, PencilLine, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useOffProduct } from '../../data/hooks';
import { setOffOverrides } from '../../data/offProducts';
import type { OffProductRow } from '../../data/types';
import { formatLongDate, toLocalDate } from '../../domain/dates';
import { NUTRIENT_INFO, NUTRIENT_KEYS, type Nutrients } from '../../domain/nutrients';
import { checkNutrition } from '../../domain/quality';
import { offProductUrl } from '../../services/off/config';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { Button } from '../../ui/Button';
import { NumberField } from '../../ui/fields';
import { NutrientTable } from '../../ui/nutrition';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/toast';
import { OffAttribution } from './OffSearch';

function CorrectionSheet({ row, onClose }: { row: OffProductRow; onClose: () => void }) {
  const [values, setValues] = useState<Nutrients>(row.overrides?.nutrients ?? row.data.nutrients);
  useEditingGuard(true);
  const basis = row.data.basis;
  return (
    <Sheet
      open
      onClose={onClose}
      title="Correggi i valori"
      footer={
        <div className="flex gap-2">
          {row.overrides ? (
            <Button
              variant="secondary"
              onClick={() => {
                void setOffOverrides(row.barcode, null).then(() => {
                  showToast('Ripristinati i valori di Open Food Facts');
                  onClose();
                });
              }}
            >
              Ripristina originali
            </Button>
          ) : null}
          <Button
            block
            onClick={() => {
              void setOffOverrides(row.barcode, values).then(() => {
                showToast('Valori corretti su questo iPhone');
                onClose();
              });
            }}
          >
            Salva
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-subhead text-text-2">
          Valori per {basis.amount} {basis.unit}. Le correzioni restano solo su questo dispositivo: non vengono inviate a Open
          Food Facts e non cambiano le voci già nel diario.
        </p>
        <div className="grid grid-cols-2 gap-3">
          {NUTRIENT_KEYS.map((key) => (
            <NumberField
              key={key}
              label={NUTRIENT_INFO[key].label}
              value={values[key]}
              onChange={(v) => setValues((n) => ({ ...n, [key]: v }))}
              suffix={NUTRIENT_INFO[key].unit}
              min={0}
            />
          ))}
        </div>
      </div>
    </Sheet>
  );
}

/** Dettagli di un prodotto Open Food Facts: fonte, data, avvisi di qualità, correzione locale. */
export function OffProductPanel({ barcode }: { barcode: string }) {
  const row = useOffProduct(barcode);
  const [correcting, setCorrecting] = useState(false);
  if (!row) return null;
  const current = row.overrides?.nutrients ?? row.data.nutrients;
  const issues = checkNutrition(current, row.data.basis);

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4 text-subhead" aria-label="Dati di Open Food Facts">
      {issues.length > 0 ? (
        <div className="flex gap-2.5 rounded-xl bg-accent-soft p-3 text-accent-on-soft" role="status">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{issues.some((i) => i.level === 'incoerente') ? 'Dati da verificare' : 'Dati incompleti'}</p>
            <ul className="mt-1 list-disc pl-4">
              {issues.map((i) => (
                <li key={i.code}>{i.message}</li>
              ))}
            </ul>
            <p className="mt-1">Controlla l’etichetta e, se serve, correggi i valori.</p>
          </div>
        </div>
      ) : null}
      {row.overrides ? (
        <p className="rounded-xl bg-surface-2 p-3">
          Stai usando valori <strong>corretti da te</strong> il {formatLongDate(toLocalDate(new Date(row.overrides.updatedAt)))}.
        </p>
      ) : null}
      <p className="text-text-2">
        Codice {row.barcode}
        {row.data.quantity ? ` · ${row.data.quantity}` : ''} · scaricato il {formatLongDate(toLocalDate(new Date(row.fetchedAt)))}.{' '}
        {row.data.notes.join(' ')}
      </p>
      {row.overrides ? (
        <details>
          <summary className="min-h-11 cursor-pointer content-center font-medium">Valori originali di Open Food Facts</summary>
          <NutrientTable nutrients={row.data.nutrients} qualifiers={row.data.qualifiers} />
        </details>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setCorrecting(true)}>
          <PencilLine className="size-4" aria-hidden="true" /> Correggi i valori
        </Button>
        <a
          href={offProductUrl(row.barcode)}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-medium text-accent"
        >
          Apri su Open Food Facts <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </div>
      <OffAttribution />
      {correcting ? <CorrectionSheet row={row} onClose={() => setCorrecting(false)} /> : null}
    </section>
  );
}
