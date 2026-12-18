import { useLiveQuery } from 'dexie-react-hooks';
import { ChefHat, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { db, newId } from '../../data/db';
import { deleteRecipe, saveRecipe } from '../../data/phase5';
import type { Recipe, RecipeIngredient } from '../../data/types';
import { formatNumber } from '../../domain/format';
import { describeQuantity, nutrientsFor, type Food } from '../../domain/foods';
import { NUTRIENT_KEYS, type Nutrients } from '../../domain/nutrients';
import { COOK_STATE_LABEL, describeMissing, describeWeight, summarizeRecipe } from '../../domain/recipes';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { NumberField, TextField } from '../../ui/fields';
import { FoodIcon } from '../../ui/FoodIcon';
import { totalText } from '../../ui/nutrition';
import { Screen } from '../../ui/Screen';
import { showToast } from '../../ui/toast';
import { Notice } from '../profile/forms';
import { IngredientPicker, IngredientSheet } from './IngredientSheets';

function NutrientsLine({ n }: { n: Nutrients }) {
  const v = (x: number | null, decimals = 0) => (x === null ? 'n.d.' : formatNumber(x, decimals));
  return (
    <span className="tabular">
      {v(n.kcal)} kcal · P {v(n.protein, 1)} · C {v(n.carbs, 1)} · G {v(n.fat, 1)} g
    </span>
  );
}

function StateBadge({ state }: { state: RecipeIngredient['state'] }) {
  if (state === 'altro') return null;
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-footnote font-semibold ${state === 'crudo' ? 'bg-surface-2 text-text' : 'bg-accent-soft text-accent-on-soft'}`}>
      {COOK_STATE_LABEL[state]}
    </span>
  );
}

function Editor({ existing }: { existing: Recipe | undefined }) {
  const [, navigate] = useLocation();
  const [name, setName] = useState(existing?.name ?? '');
  const [servings, setServings] = useState<number | null>(existing?.servings ?? 2);
  const [cooked, setCooked] = useState<number | null>(existing?.cookedWeightG ?? null);
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>(existing?.ingredients ?? []);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState<Food | null>(null);
  const [editing, setEditing] = useState<RecipeIngredient | null>(null);
  const [dirty, setDirty] = useState(false);
  useEditingGuard(dirty);

  const summary = summarizeRecipe({ ingredients, servings: servings ?? 1, cookedWeightG: cooked });
  const valid = name.trim().length > 0 && ingredients.length > 0 && servings !== null && servings > 0;
  const change = () => setDirty(true);

  const save = async () => {
    if (!valid) return;
    const input: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'> = { name: name.trim(), ingredients, servings: servings, cookedWeightG: cooked && cooked > 0 ? cooked : null };
    await saveRecipe(input, existing?.id);
    setDirty(false);
    showToast(existing ? 'Ricetta aggiornata' : 'Ricetta salvata: la trovi cercandola in Aggiungi');
    navigate('/profilo/ricette', { replace: true });
  };

  return (
    <Screen title={existing ? 'Modifica ricetta' : 'Nuova ricetta'} leading={<BackLink label="Indietro" />}>
      <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
        <TextField label="Nome" value={name} onChange={(v) => { setName(v); change(); }} required autoFocus={!existing} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Porzioni" value={servings} onChange={(v) => { setServings(v); change(); }} min={1} decimals={1} required />
          <NumberField label="Peso da cotto" value={cooked} onChange={(v) => { setCooked(v); change(); }} suffix="g" min={0} decimals={0} />
        </div>
        <p className="text-footnote text-text-2">
          Il peso da cotto è quello del piatto pronto (pesa la pentola piena e togli la tara). Serve per i valori per 100 g;
          senza, Yumbrosia usa i valori per porzione.
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="px-4 text-footnote font-medium text-text-2 uppercase">Ingredienti</h2>
        {ingredients.length === 0 ? (
          <EmptyState icon={<ChefHat className="size-7" />} title="Nessun ingrediente">
            Aggiungi gli ingredienti con le quantità che usi, indicando se sono pesati crudi o cotti.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
            {ingredients.map((ing) => {
              const n = nutrientsFor(ing.food, ing.quantity);
              return (
                <li key={ing.id}>
                  <button type="button" onClick={() => setEditing(ing)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2">
                    <FoodIcon category={ing.food.category} source={ing.food.source} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{ing.food.name}</span>
                      <span className="block text-footnote text-text-2">{describeQuantity(ing.quantity, ing.food.basis.unit, (x) => formatNumber(x, 1))}</span>
                    </span>
                    <StateBadge state={ing.state} />
                    <span className="min-w-16 shrink-0 text-right text-subhead whitespace-nowrap tabular">{n.kcal === null ? 'n.d.' : `${formatNumber(n.kcal)} kcal`}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <Button variant="secondary" onClick={() => setPicking(true)}>
          <Plus className="size-5" aria-hidden="true" /> Aggiungi ingrediente
        </Button>
      </section>

      {summary.mixedStates ? (
        <Notice tone="warning">Ci sono ingredienti crudi e cotti: controlla di averli pesati nello stato indicato, perché i valori cambiano molto.</Notice>
      ) : null}
      {summary.missing.length > 0 ? <Notice tone="warning">Dati mancanti, la ricetta non li conterà: {describeMissing(summary.missing)}.</Notice> : null}

      {ingredients.length > 0 ? (
        <section className="flex flex-col gap-2 rounded-2xl bg-surface p-4 text-subhead" aria-label="Valori della ricetta">
          <div className="flex justify-between gap-3">
            <span className="text-text-2">Ricetta intera</span>
            <span className="text-right tabular">
              {totalText('kcal', summary.totals.kcal)} · {NUTRIENT_KEYS.filter((k) => k === 'protein' || k === 'carbs' || k === 'fat').map((k) => totalText(k, summary.totals[k])).join(' · ')}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-text-2">Peso degli ingredienti</span>
            <span className="tabular">{describeWeight(summary.ingredientsWeightG)}</span>
          </div>
          <div className="flex justify-between gap-3 border-t border-separator pt-2">
            <span className="font-medium">
              Una porzione{summary.portionWeightG !== null ? ` (${formatNumber(summary.portionWeightG, 0)} g)` : ''}
            </span>
            <NutrientsLine n={summary.perPortion} />
          </div>
          {summary.per100g ? (
            <div className="flex justify-between gap-3">
              <span className="font-medium">100 g di piatto pronto</span>
              <NutrientsLine n={summary.per100g} />
            </div>
          ) : (
            <p className="text-footnote text-text-2">Inserisci il peso da cotto per avere anche i valori per 100 g.</p>
          )}
        </section>
      ) : null}

      <div className="flex gap-2">
        {existing ? (
          <Button
            variant="secondary"
            aria-label="Elimina ricetta"
            onClick={() => {
              if (!window.confirm(`Eliminare “${existing.name}”? Le voci già nel diario restano.`)) return;
              void deleteRecipe(existing.id).then(() => {
                showToast('Ricetta eliminata');
                navigate('/profilo/ricette', { replace: true });
              });
            }}
          >
            <Trash2 className="size-5" aria-hidden="true" />
          </Button>
        ) : null}
        <Button block disabled={!valid} onClick={() => void save()}>
          Salva ricetta
        </Button>
      </div>

      {picking ? (
        <IngredientPicker
          excludeRef={existing ? `recipe:${existing.id}` : undefined}
          onClose={() => setPicking(false)}
          onPick={(food) => {
            setPicking(false);
            setAdding(food);
          }}
        />
      ) : null}
      {adding ? (
        <IngredientSheet
          food={adding}
          onClose={() => setAdding(null)}
          onSave={(ing) => {
            setIngredients((list) => [...list, { ...ing, id: newId() }]);
            setAdding(null);
            change();
          }}
        />
      ) : null}
      {editing ? (
        <IngredientSheet
          food={editing.food}
          initial={editing}
          onClose={() => setEditing(null)}
          onRemove={() => {
            setIngredients((list) => list.filter((i) => i.id !== editing.id));
            setEditing(null);
            change();
          }}
          onSave={(ing) => {
            setIngredients((list) => list.map((i) => (i.id === editing.id ? { ...ing, id: editing.id } : i)));
            setEditing(null);
            change();
          }}
        />
      ) : null}
    </Screen>
  );
}

export function RecipeEditor() {
  const params = useParams<{ id?: string }>();
  const existing = useLiveQuery(async () => (params.id ? ((await db.recipes.get(params.id)) ?? null) : null), [params.id]);
  if (existing === undefined) return null;
  if (params.id && existing === null) {
    return (
      <Screen title="Ricetta non trovata" leading={<BackLink href="/profilo/ricette" label="Ricette" />}>
        <p className="text-text-2">Questa ricetta non esiste più.</p>
      </Screen>
    );
  }
  return <Editor key={params.id ?? 'nuova'} existing={existing ?? undefined} />;
}

export function RecipesScreen() {
  const recipes = useLiveQuery(() => db.recipes.toArray(), []);
  if (!recipes) return null;
  const sorted = [...recipes].sort((a, b) => a.name.localeCompare(b.name, 'it'));
  return (
    <Screen
      title="Ricette"
      leading={<BackLink href="/profilo" label="Profilo" />}
      actions={
        <Link href="/ricette/nuova" className="flex size-11 items-center justify-center rounded-full bg-surface text-accent" aria-label="Nuova ricetta">
          <Plus className="size-6" aria-hidden="true" />
        </Link>
      }
    >
      {sorted.length === 0 ? (
        <EmptyState icon={<ChefHat className="size-7" />} title="Nessuna ricetta" action={<Link href="/ricette/nuova" className="font-semibold text-accent">Crea la prima</Link>}>
          Crea una ricetta con i suoi ingredienti: poi la aggiungi al diario a porzioni o a grammi.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
          {sorted.map((r) => {
            const s = summarizeRecipe(r);
            return (
              <li key={r.id}>
                <Link href={`/ricette/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 active:bg-surface-2">
                  <FoodIcon source="recipe" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.name}</span>
                    <span className="block text-footnote text-text-2">
                      {r.ingredients.length} ingredienti · {formatNumber(r.servings, 1)} porzioni ·{' '}
                      {s.perPortion.kcal === null ? 'kcal n.d.' : `${formatNumber(s.perPortion.kcal)} kcal a porzione`}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Screen>
  );
}
