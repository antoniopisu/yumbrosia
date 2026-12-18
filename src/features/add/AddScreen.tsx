import { Barcode, ChefHat, ChevronLeft, Flame, PencilLine, ScanBarcode, Search, Star } from 'lucide-react';
import type { SavedMeal } from '../../data/types';
import { SavedMealSheet, SavedMealsList } from '../savedMeals/SavedMeals';
import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { useFoodUsage, useMealSlots, useSettings } from '../../data/hooks';
import { useFoodCatalog } from '../../data/catalog';
import { isPlausibleBarcode, onlyDigits } from '../../domain/barcode';
import { OffSearch } from '../off/OffSearch';
import { BarcodeFlow } from '../scanner/BarcodeFlow';
import type { FoodUsage } from '../../data/types';
import { isLocalDate, relativeDayLabel, todayLocal, type LocalDate } from '../../domain/dates';
import { suggestedMealId } from '../../domain/diary';
import { formatNumber } from '../../domain/format';
import { SOURCE_LABEL, type Food } from '../../domain/foods';
import { Button } from '../../ui/Button';
import { FoodIcon } from '../../ui/FoodIcon';
import { Screen } from '../../ui/Screen';
import { Choice } from '../../ui/fields';
import { FoodSheet } from '../foods/FoodSheet';
import { QuickAddSheet } from './QuickAddSheet';

const MAX_RESULTS = 60;

function perBasis(food: Food): string {
  const kcal = food.nutrients.kcal === null ? 'kcal n.d.' : `${formatNumber(food.nutrients.kcal)} kcal`;
  const b = food.basis;
  return b.unit === 'porzione' ? `${kcal} a porzione` : `${kcal} per ${formatNumber(b.amount, 1)} ${b.unit}`;
}

function FoodRow({ food, favorite, onSelect }: { food: Food; favorite: boolean; onSelect: (food: Food) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onSelect(food)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2">
        <FoodIcon category={food.category} source={food.source} />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{food.name}</span>
          <span className="block truncate text-footnote text-text-2">
            {perBasis(food)} · {food.brand ? `${food.brand} · ` : ''}
            {SOURCE_LABEL[food.source]}
          </span>
        </span>
        {favorite ? <Star className="size-4 shrink-0 text-accent" fill="currentColor" aria-label="Preferito" /> : null}
      </button>
    </li>
  );
}

function FoodList({ title, foods, usage, onSelect }: { title: string; foods: Food[]; usage: ReadonlyMap<string, FoodUsage>; onSelect: (f: Food) => void }) {
  if (foods.length === 0) return null;
  return (
    <section>
      <h2 className="mb-1.5 px-4 text-footnote font-medium text-text-2 uppercase">{title}</h2>
      <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
        {foods.map((f) => (
          <FoodRow key={f.ref} food={f} favorite={usage.get(f.ref)?.favorite ?? false} onSelect={onSelect} />
        ))}
      </ul>
    </section>
  );
}

export function AddScreen() {
  const params = useParams<{ meal?: string; date?: string }>();
  const [, navigate] = useLocation();
  const meals = useMealSlots();
  const usage = useFoodUsage();
  const catalog = useFoodCatalog();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [selected, setSelected] = useState<Food | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [barcodeFlow, setBarcodeFlow] = useState<{ code?: string } | null>(null);
  const [savedMeal, setSavedMeal] = useState<SavedMeal | null>(null);
  const [offTrigger, setOffTrigger] = useState(0);
  const settings = useSettings();
  const [mealOverride, setMealOverride] = useState<string | null>(null);

  const date: LocalDate = params.date && isLocalDate(params.date) ? params.date : todayLocal();
  const mealIds = meals?.map((m) => m.id) ?? [];
  const mealId = mealOverride ?? (params.meal && mealIds.includes(params.meal) ? params.meal : suggestedMealId(new Date(), mealIds));
  const usageMap = useMemo(() => usage ?? new Map<string, FoodUsage>(), [usage]);

  const results = useMemo(
    () => (catalog.index && deferredQuery.trim() ? catalog.index.search(deferredQuery, usageMap).slice(0, MAX_RESULTS) : []),
    [catalog.index, deferredQuery, usageMap],
  );

  const personal = useMemo(() => {
    const list = [...usageMap.values()];
    const resolve = (rows: FoodUsage[]) => rows.map((u) => catalog.byRef.get(u.ref)).filter((f): f is Food => f !== undefined);
    const favorites = resolve(list.filter((u) => u.favorite).sort((a, b) => b.count - a.count));
    const recent = resolve(list.filter((u) => u.lastUsedAt && !u.favorite).sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt)).slice(0, 12));
    const recentRefs = new Set(recent.map((f) => f.ref));
    const frequent = resolve(
      list.filter((u) => u.count >= 3 && !u.favorite && !recentRefs.has(u.ref)).sort((a, b) => b.count - a.count).slice(0, 10),
    );
    return { favorites, recent, frequent };
  }, [usageMap, catalog.byRef]);

  const searching = query.trim().length > 0;
  const typedBarcode = /^[\d\s]{8,16}$/.test(query.trim()) && isPlausibleBarcode(query) ? onlyDigits(query) : null;
  const offEnabled = settings?.offEnabled ?? false;

  return (
    <Screen
      title="Aggiungi"
      subtitle={relativeDayLabel(date)}
      leading={
        params.date ? (
          <Link href={date === todayLocal() ? '/diario' : `/diario/${date}`} className="-ml-2 inline-flex min-h-11 items-center gap-0.5 pr-3 text-accent">
            <ChevronLeft className="size-6" aria-hidden="true" />
            Diario
          </Link>
        ) : undefined
      }
    >
      <div className="-mt-2 flex flex-col gap-3">
        {meals ? (
          <Choice
            label="Pasto"
            hideLabel
            variant="chips"
            tone="surface"
            value={mealId}
            onChange={setMealOverride}
            options={meals.map((m) => ({ value: m.id, label: m.name }))}
          />
        ) : null}
        <form
          role="search"
          className="relative"
          onSubmit={(e) => {
            e.preventDefault();
            (document.activeElement as HTMLElement | null)?.blur();
            if (typedBarcode) setBarcodeFlow({ code: typedBarcode });
            else if (offEnabled) setOffTrigger((n) => n + 1);
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-2" aria-hidden="true" />
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Cerca un alimento"
            placeholder="Cerca un alimento"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-h-12 w-full rounded-xl bg-surface pr-3 pl-10 text-text placeholder:text-text-2"
          />
        </form>
      </div>

      {!searching ? (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setQuickOpen(true)} className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl bg-surface p-2 text-subhead active:bg-surface-2">
            <Flame className="size-6 text-accent" aria-hidden="true" />
            Aggiunta rapida
          </button>
          <Link href="/alimenti/nuovo" className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl bg-surface p-2 text-center text-subhead active:bg-surface-2">
            <PencilLine className="size-6 text-accent" aria-hidden="true" />
            Nuovo alimento
          </Link>
          <button
            type="button"
            onClick={() => setBarcodeFlow({})}
            className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl bg-surface p-2 text-center text-subhead active:bg-surface-2"
          >
            <ScanBarcode className="size-6 text-accent" aria-hidden="true" />
            Codice a barre
          </button>
          <Link href="/ricette/nuova" className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl bg-surface p-2 text-center text-subhead active:bg-surface-2">
            <ChefHat className="size-6 text-accent" aria-hidden="true" />
            Nuova ricetta
          </Link>
        </div>
      ) : null}

      {catalog.usav.status === 'loading' ? (
        <p className="text-subhead text-text-2" role="status">
          Caricamento della banca dati…
        </p>
      ) : null}
      {catalog.usav.status === 'error' ? (
        <div className="rounded-2xl bg-surface p-4" role="alert">
          <p className="font-semibold">La banca dati non si è caricata</p>
          <p className="text-subhead text-text-2">{catalog.usav.message}</p>
          <Button variant="secondary" className="mt-3" onClick={catalog.usav.retry}>
            Riprova
          </Button>
        </div>
      ) : null}

      {typedBarcode ? (
        <Button onClick={() => setBarcodeFlow({ code: typedBarcode })}>
          <Barcode className="size-5" aria-hidden="true" /> Cerca il codice {typedBarcode}
        </Button>
      ) : null}

      {searching && catalog.index ? (
        results.length > 0 ? (
          <FoodList title={`Risultati (${results.length === MAX_RESULTS ? `primi ${MAX_RESULTS}` : results.length})`} foods={results} usage={usageMap} onSelect={setSelected} />
        ) : (
          <div className="rounded-2xl bg-surface p-5 text-center">
            <p className="font-semibold">Nessun risultato per “{query.trim()}”</p>
            <p className="mt-1 text-subhead text-text-2">
              {offEnabled ? 'Prova con meno parole, cerca tra i prodotti confezionati qui sotto o crea un alimento tuo.' : 'Prova con meno parole, oppure crea un alimento tuo.'}
            </p>
            <Button variant="secondary" className="mt-3" onClick={() => navigate(`/alimenti/nuovo/${encodeURIComponent(query.trim())}`)}>
              Crea “{query.trim()}”
            </Button>
          </div>
        )
      ) : null}

      {searching && !typedBarcode ? (
        offEnabled ? (
          <OffSearch query={query} trigger={offTrigger} onFood={setSelected} />
        ) : settings ? (
          <p className="px-4 text-center text-footnote text-text-2">
            La ricerca dei prodotti confezionati su Open Food Facts è disattivata in{' '}
            <Link href="/profilo/privacy" className="text-accent underline">
              Privacy
            </Link>
            .
          </p>
        ) : null
      ) : null}

      {!searching ? (
        <>
          <SavedMealsList onSelect={setSavedMeal} />
          <FoodList title="Preferiti" foods={personal.favorites} usage={usageMap} onSelect={setSelected} />
          <FoodList title="Recenti" foods={personal.recent} usage={usageMap} onSelect={setSelected} />
          <FoodList title="Frequenti" foods={personal.frequent} usage={usageMap} onSelect={setSelected} />
          {usage?.size === 0 ? (
            <p className="px-4 text-center text-subhead text-text-2">Cerca un alimento: qui compariranno preferiti, recenti e frequenti.</p>
          ) : null}
        </>
      ) : null}

      <p className="px-4 text-center text-footnote text-text-2">
        Alimenti generici:{' '}
        <Link href="/profilo/fonti" className="text-accent underline">
          Banca dati svizzera dei valori nutritivi
        </Link>
        , USAV.
      </p>

      {selected ? <FoodSheet mode={{ kind: 'add', food: selected, date, mealId }} onClose={() => setSelected(null)} /> : null}
      {quickOpen ? <QuickAddSheet mode={{ kind: 'add', date, mealId }} onClose={() => setQuickOpen(false)} /> : null}
      {savedMeal ? <SavedMealSheet meal={savedMeal} date={date} mealId={mealId} onClose={() => setSavedMeal(null)} /> : null}
      {barcodeFlow ? (
        <BarcodeFlow
          initialCode={barcodeFlow.code}
          onClose={() => setBarcodeFlow(null)}
          onFood={(food) => {
            setBarcodeFlow(null);
            setSelected(food);
          }}
        />
      ) : null}
    </Screen>
  );
}
