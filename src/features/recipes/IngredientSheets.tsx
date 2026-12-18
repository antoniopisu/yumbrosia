import { Search, Trash2 } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { useFoodUsage } from '../../data/hooks';
import { useFoodCatalog } from '../../data/catalog';
import type { FoodUsage } from '../../data/types';
import { formatNumber } from '../../domain/format';
import { nutrientsFor, snapshotOf, SOURCE_LABEL, unitOptions, type Food, type FoodSnapshot, type Quantity } from '../../domain/foods';
import { COOK_STATE_LABEL, detectCookState, type CookState, type RecipeIngredient } from '../../domain/recipes';
import { Button } from '../../ui/Button';
import { Choice, NumberField, Select } from '../../ui/fields';
import { FoodIcon } from '../../ui/FoodIcon';
import { Sheet } from '../../ui/Sheet';

/** Scelta di un ingrediente tra gli alimenti sul dispositivo (banca dati svizzera, personali, prodotti salvati). */
export function IngredientPicker({ excludeRef, onPick, onClose }: { excludeRef?: string; onPick: (food: Food) => void; onClose: () => void }) {
  const catalog = useFoodCatalog();
  const usage = useFoodUsage();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const usageMap = useMemo(() => usage ?? new Map<string, FoodUsage>(), [usage]);
  const results = useMemo(
    () => (catalog.index && deferred.trim() ? catalog.index.search(deferred, usageMap).filter((f) => f.ref !== excludeRef).slice(0, 40) : []),
    [catalog.index, deferred, usageMap, excludeRef],
  );
  return (
    <Sheet open onClose={onClose} title="Aggiungi ingrediente">
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-2" aria-hidden="true" />
          <input
            type="search"
            aria-label="Cerca un ingrediente"
            placeholder="Cerca un ingrediente"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 w-full appearance-none rounded-xl bg-surface pr-3 pl-10 text-text placeholder:text-text-2"
          />
        </div>
        <p className="text-footnote text-text-2">
          Suggerimento: scegli la versione <strong>cruda o secca</strong> se pesi gli ingredienti prima di cucinarli. I prodotti
          confezionati si trovano qui dopo averli aperti una volta da Aggiungi o con il codice a barre.
        </p>
        {results.length > 0 ? (
          <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
            {results.map((f) => {
              const state = detectCookState(f.name);
              return (
                <li key={f.ref}>
                  <button type="button" onClick={() => onPick(f)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2">
                    <FoodIcon category={f.category} source={f.source} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{f.name}</span>
                      <span className="block truncate text-footnote text-text-2">
                        {SOURCE_LABEL[f.source]}
                        {state !== 'altro' ? ` · ${COOK_STATE_LABEL[state]}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : deferred.trim() && catalog.index ? (
          <p className="text-center text-subhead text-text-2">Nessun risultato.</p>
        ) : null}
      </div>
    </Sheet>
  );
}

function unitKeyOf(food: FoodSnapshot, quantity: Quantity): string {
  if (quantity.unit !== 'porzione' || !quantity.portion) return quantity.unit;
  const i = food.portions.findIndex((p) => p.label === quantity.portion?.label && p.amount === quantity.portion.amount);
  return i >= 0 ? `porzione:${i}` : quantity.unit;
}

/** Quantità e stato (crudo/cotto) di un ingrediente, con anteprima delle calorie. */
export function IngredientSheet({
  food,
  initial,
  onSave,
  onRemove,
  onClose,
}: {
  food: Food | FoodSnapshot;
  initial?: RecipeIngredient;
  onSave: (ingredient: Omit<RecipeIngredient, 'id'>) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const options = useMemo(() => unitOptions(food), [food]);
  const [unitKey, setUnitKey] = useState(initial ? unitKeyOf(food, initial.quantity) : (options[0]?.key ?? 'g'));
  const option = options.find((o) => o.key === unitKey) ?? options[0];
  const [amount, setAmount] = useState<number | null>(initial?.quantity.amount ?? option?.defaultAmount ?? 100);
  const [state, setState] = useState<CookState>(initial?.state ?? detectCookState(food.name));
  const quantity = option && amount !== null && amount > 0 ? option.quantity(amount) : null;
  const preview = quantity ? nutrientsFor(food, quantity) : null;

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial ? 'Modifica ingrediente' : 'Ingrediente'}
      footer={
        <div className="flex gap-2">
          {onRemove ? (
            <Button variant="secondary" onClick={onRemove} aria-label="Togli ingrediente">
              <Trash2 className="size-5" aria-hidden="true" />
            </Button>
          ) : null}
          <Button
            block
            disabled={!quantity}
            onClick={() => {
              if (quantity) onSave({ food: snapshotOf(food), quantity, state });
            }}
          >
            {initial ? 'Salva' : 'Aggiungi'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <FoodIcon category={food.category} source={food.source} />
          <div className="min-w-0">
            <p className="font-semibold">{food.name}</p>
            <p className="text-footnote text-text-2">{SOURCE_LABEL[food.source]}</p>
          </div>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-32 shrink-0">
            <NumberField label="Quantità" value={amount} onChange={setAmount} min={0} autoFocus={!initial} />
          </div>
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-subhead font-medium">Unità</span>
            <Select
              value={unitKey}
              onChange={(e) => {
                const next = options.find((o) => o.key === e.target.value);
                setUnitKey(e.target.value);
                if (next) setAmount(next.defaultAmount);
              }}
            >
              {options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <Choice<CookState>
          label="L’ingrediente è pesato"
          value={state}
          onChange={setState}
          options={[
            { value: 'crudo', label: 'Crudo (o secco)' },
            { value: 'cotto', label: 'Cotto' },
            { value: 'altro', label: 'Non indicato' },
          ]}
        />
        {state !== detectCookState(food.name) && detectCookState(food.name) !== 'altro' ? (
          <p className="-mt-2 text-footnote text-accent-on-soft">
            Il nome dell’alimento indica “{COOK_STATE_LABEL[detectCookState(food.name)]}”: i valori nutrizionali sono quelli di
            quello stato. Se lo pesi {state}, scegli la voce {state} corrispondente.
          </p>
        ) : null}
        <p className="rounded-xl bg-surface p-3 text-subhead" aria-live="polite">
          {preview?.kcal === null || !preview ? 'Inserisci una quantità.' : `${formatNumber(preview.kcal)} kcal per questa quantità`}
        </p>
      </div>
    </Sheet>
  );
}
