import { Plus, Trash2 } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useLocation, useParams } from 'wouter';
import { deleteCustomFood, saveCustomFood, type CustomFoodInput } from '../../data/customFoods';
import { db } from '../../data/db';
import type { CustomFood } from '../../data/types';
import { onlyDigits } from '../../domain/barcode';
import { formatNumber } from '../../domain/format';
import type { BaseUnit, Portion } from '../../domain/foods';
import { estimateKcal, NUTRIENT_INFO, NUTRIENT_KEYS, emptyNutrients, type Nutrients } from '../../domain/nutrients';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { Button } from '../../ui/Button';
import { Choice, NumberField, Select, TextField } from '../../ui/fields';
import { Screen } from '../../ui/Screen';
import { showToast } from '../../ui/toast';
import { BackLink } from '../../ui/BackLink';

type BasisChoice = '100g' | '100ml' | 'porzione';

function basisChoiceOf(food: CustomFood | undefined): BasisChoice {
  if (!food) return '100g';
  if (food.basis.unit === 'porzione') return 'porzione';
  if (food.basis.unit === 'ml' && food.basis.amount === 100) return '100ml';
  if (food.basis.unit === 'g' && food.basis.amount === 100) return '100g';
  return 'porzione';
}

function Editor({ existing, initialName, initialBarcode }: { existing: CustomFood | undefined; initialName: string; initialBarcode: string }) {
  const [, navigate] = useLocation();
  const [name, setName] = useState(existing?.name ?? initialName);
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [barcode, setBarcode] = useState(existing?.barcode ?? initialBarcode);
  const [basisChoice, setBasisChoice] = useState<BasisChoice>(basisChoiceOf(existing));
  // Per porzione: nome e peso (facoltativo) della porzione a cui si riferiscono i valori.
  const definedOnPortion = existing && basisChoiceOf(existing) === 'porzione';
  const [portionLabel, setPortionLabel] = useState(definedOnPortion ? (existing.portions[0]?.label ?? 'porzione') : 'porzione');
  const [portionAmount, setPortionAmount] = useState<number | null>(definedOnPortion && existing.basis.unit !== 'porzione' ? existing.basis.amount : null);
  const [portionUnit, setPortionUnit] = useState<'g' | 'ml'>(existing?.basis.unit === 'ml' ? 'ml' : 'g');
  const [nutrients, setNutrients] = useState<Nutrients>(existing?.nutrients ?? emptyNutrients());
  const [portions, setPortions] = useState<Portion[]>(definedOnPortion ? existing.portions.slice(1) : (existing?.portions ?? []));
  const [density, setDensity] = useState<number | null>(existing?.density ?? null);
  const [saving, setSaving] = useState(false);
  useEditingGuard(true);

  const kcalOk = nutrients.kcal !== null && nutrients.kcal >= 0;
  const valid = name.trim().length > 0 && kcalOk && (basisChoice !== 'porzione' || portionLabel.trim().length > 0);
  const estimated = estimateKcal(nutrients);
  const mismatch = estimated !== null && nutrients.kcal !== null && Math.abs(estimated - nutrients.kcal) > Math.max(15, nutrients.kcal * 0.15);
  const baseUnit: BaseUnit = basisChoice === '100ml' ? 'ml' : basisChoice === '100g' ? 'g' : portionAmount ? portionUnit : 'porzione';

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    let basis: CustomFoodInput['basis'];
    let allPortions = portions.filter((p) => p.label.trim() && p.amount > 0);
    if (basisChoice === '100g') basis = { unit: 'g', amount: 100 };
    else if (basisChoice === '100ml') basis = { unit: 'ml', amount: 100 };
    else if (portionAmount && portionAmount > 0) {
      basis = { unit: portionUnit, amount: portionAmount };
      allPortions = [{ label: portionLabel.trim(), amount: portionAmount }, ...allPortions];
    } else basis = { unit: 'porzione', amount: 1 };
    const input: CustomFoodInput = { name: name.trim(), basis, nutrients, portions: basis.unit === 'porzione' ? [] : allPortions, density };
    if (basis.unit === 'porzione') input.portions = [{ label: portionLabel.trim(), amount: 1 }];
    if (brand.trim()) input.brand = brand.trim();
    if (onlyDigits(barcode)) input.barcode = onlyDigits(barcode);
    try {
      await saveCustomFood(input, existing?.id);
      showToast(existing ? 'Alimento aggiornato' : 'Alimento creato');
      window.history.back();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    if (!window.confirm(`Eliminare “${existing.name}”? Le voci già nel diario restano.`)) return;
    await deleteCustomFood(existing.id);
    showToast('Alimento eliminato');
    navigate('/profilo/alimenti', { replace: true });
  };

  const setNutrient = (key: keyof Nutrients) => (value: number | null) => setNutrients((n) => ({ ...n, [key]: value }));

  return (
    <Screen title={existing ? 'Modifica alimento' : 'Nuovo alimento'} leading={<BackLink label="Indietro" />}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
          <TextField label="Nome" value={name} onChange={setName} required autoFocus={!existing && !initialName} />
          <TextField label="Marca" value={brand} onChange={setBrand} placeholder="Facoltativa" />
          <TextField label="Codice a barre" value={barcode} onChange={setBarcode} placeholder="Facoltativo" inputMode="numeric" />
          {initialBarcode && !existing ? (
            <p className="-mt-1 text-footnote text-text-2">Prodotto non trovato: inserisci i valori dell’etichetta, la prossima volta lo trovi con il codice.</p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
          <Choice<BasisChoice>
            label="I valori si riferiscono a"
            value={basisChoice}
            onChange={setBasisChoice}
            options={[
              { value: '100g', label: '100 g' },
              { value: '100ml', label: '100 ml' },
              { value: 'porzione', label: 'Una porzione' },
            ]}
          />
          {basisChoice === 'porzione' ? (
            <div className="grid grid-cols-2 gap-2">
              <TextField label="Nome porzione" value={portionLabel} onChange={setPortionLabel} required />
              <div className="flex items-end gap-1">
                <NumberField label="Peso (facoltativo)" value={portionAmount} onChange={setPortionAmount} min={0} />
                <Select
                  aria-label="Unità della porzione"
                  className="w-20 shrink-0"
                  value={portionUnit}
                  onChange={(e) => setPortionUnit(e.target.value === 'ml' ? 'ml' : 'g')}
                >
                  <option value="g">g</option>
                  <option value="ml">ml</option>
                </Select>
              </div>
            </div>
          ) : null}
        </div>

        <fieldset className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
          <legend className="sr-only">Valori nutrizionali</legend>
          <p className="text-subhead font-medium">
            Valori nutrizionali{' '}
            <span className="font-normal text-text-2">
              ({basisChoice === 'porzione' ? `per ${portionLabel || 'porzione'}` : `per ${basisChoice === '100ml' ? '100 ml' : '100 g'}`})
            </span>
          </p>
          <div className="grid grid-cols-2 gap-3">
            {NUTRIENT_KEYS.map((key) => (
              <NumberField
                key={key}
                label={NUTRIENT_INFO[key].label.replace(/^di cui /, 'di cui ')}
                value={nutrients[key]}
                onChange={setNutrient(key)}
                suffix={NUTRIENT_INFO[key].unit}
                min={0}
                required={key === 'kcal'}
              />
            ))}
          </div>
          <p className="text-footnote text-text-2">I campi vuoti restano “non disponibili”: non vengono contati come zero.</p>
          {mismatch ? (
            <p className="rounded-xl bg-accent-soft p-3 text-footnote text-accent-on-soft" role="status">
              Dai macronutrienti risultano circa {formatNumber(estimated)} kcal: controlla i valori (fattori di conversione UE).
            </p>
          ) : null}
        </fieldset>

        {baseUnit !== 'porzione' ? (
          <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
            <p className="text-subhead font-medium">Porzioni</p>
            {portions.map((p, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="flex-1">
                  <TextField
                    label={`Porzione ${i + 1}`}
                    value={p.label}
                    onChange={(label) => setPortions((list) => list.map((x, j) => (j === i ? { ...x, label } : x)))}
                    placeholder="es. fetta, vasetto"
                  />
                </div>
                <div className="w-28">
                  <NumberField
                    label="Quantità"
                    value={p.amount || null}
                    onChange={(amount) => setPortions((list) => list.map((x, j) => (j === i ? { ...x, amount: amount ?? 0 } : x)))}
                    suffix={baseUnit}
                    min={0}
                  />
                </div>
                <Button variant="plain" aria-label={`Rimuovi porzione ${i + 1}`} onClick={() => setPortions((list) => list.filter((_, j) => j !== i))}>
                  <Trash2 className="size-5" aria-hidden="true" />
                </Button>
              </div>
            ))}
            <Button variant="secondary" onClick={() => setPortions((list) => [...list, { label: '', amount: 0 }])}>
              <Plus className="size-5" aria-hidden="true" /> Aggiungi porzione
            </Button>
            <NumberField
              label="Densità (facoltativa)"
              value={density}
              onChange={setDensity}
              suffix="g/ml"
              min={0}
              hint="Serve solo per inserire in millilitri un alimento definito in grammi (o viceversa). Se non la conosci, lasciala vuota."
            />
          </div>
        ) : null}

        <div className="flex gap-2">
          {existing ? (
            <Button variant="secondary" onClick={() => void remove()} aria-label="Elimina alimento">
              <Trash2 className="size-5" aria-hidden="true" />
            </Button>
          ) : null}
          <Button type="submit" block disabled={!valid || saving}>
            Salva
          </Button>
        </div>
      </form>
    </Screen>
  );
}

export function CustomFoodEditor() {
  const params = useParams<{ id?: string; name?: string; barcode?: string }>();
  const existing = useLiveQuery(async () => (params.id ? ((await db.customFoods.get(params.id)) ?? null) : null), [params.id]);
  if (existing === undefined) return null;
  if (params.id && existing === null) {
    return (
      <Screen title="Alimento non trovato" leading={<BackLink label="Indietro" />}>
        <p className="text-text-2">Questo alimento non esiste più.</p>
      </Screen>
    );
  }
  return (
    <Editor
      key={params.id ?? 'nuovo'}
      existing={existing ?? undefined}
      initialName={params.name ? decodeURIComponent(params.name) : ''}
      initialBarcode={params.barcode ? onlyDigits(params.barcode) : ''}
    />
  );
}
