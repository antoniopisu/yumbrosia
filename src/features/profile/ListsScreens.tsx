import { ArrowDown, ArrowUp, Archive, ArchiveRestore, ExternalLink, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';
import { db, newId } from '../../data/db';
import { useCustomFoods, useMealSlots, useOffProducts } from '../../data/hooks';
import { useUsav } from '../../data/catalog';
import { OFF_ATTRIBUTION, OFF_LICENSE_URL } from '../../services/off/config';
import type { MealSlot } from '../../data/types';
import { formatLongDate, parseLocalDate } from '../../domain/dates';
import { formatNumber } from '../../domain/format';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { FoodIcon } from '../../ui/FoodIcon';
import { Row, Section } from '../../ui/Section';
import { Screen } from '../../ui/Screen';

async function moveMeal(slots: MealSlot[], index: number, delta: number): Promise<void> {
  const target = index + delta;
  const a = slots[index];
  const b = slots[target];
  if (!a || !b) return;
  await db.transaction('rw', db.mealSlots, async () => {
    await db.mealSlots.update(a.id, { order: b.order });
    await db.mealSlots.update(b.id, { order: a.order });
  });
}

export function MealsScreen() {
  const slots = useMealSlots(true);
  const [newName, setNewName] = useState('');
  if (!slots) return null;
  const visibleCount = slots.filter((s) => !s.archived).length;
  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    const order = slots.reduce((m, s) => Math.max(m, s.order + 1), 0);
    await db.mealSlots.add({ id: newId(), name, order, archived: false });
    setNewName('');
  };
  return (
    <Screen title="Pasti" leading={<BackLink href="/profilo" label="Profilo" />}>
      <p className="-mt-3 text-subhead text-text-2">Rinomina, riordina o nascondi i pasti. Quelli nascosti restano nello storico.</p>
      <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
        {slots.map((slot, i) => (
          <li key={slot.id} className="flex items-center gap-1 py-1 pr-1 pl-3">
            <input
              aria-label={`Nome del pasto ${i + 1}`}
              defaultValue={slot.name}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== slot.name) void db.mealSlots.update(slot.id, { name });
                else e.target.value = slot.name;
              }}
              className={`min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-1 ${slot.archived ? 'text-text-2 line-through' : ''}`}
            />
            <Button variant="plain" aria-label={`Sposta su ${slot.name}`} disabled={i === 0} onClick={() => void moveMeal(slots, i, -1)}>
              <ArrowUp className="size-5" aria-hidden="true" />
            </Button>
            <Button variant="plain" aria-label={`Sposta giù ${slot.name}`} disabled={i === slots.length - 1} onClick={() => void moveMeal(slots, i, 1)}>
              <ArrowDown className="size-5" aria-hidden="true" />
            </Button>
            <Button
              variant="plain"
              aria-label={slot.archived ? `Mostra ${slot.name}` : `Nascondi ${slot.name}`}
              // Almeno un pasto deve restare visibile: altrimenti non si saprebbe dove aggiungere.
              disabled={!slot.archived && visibleCount <= 1}
              onClick={() => void db.mealSlots.update(slot.id, { archived: !slot.archived })}
            >
              {slot.archived ? <ArchiveRestore className="size-5" aria-hidden="true" /> : <Archive className="size-5" aria-hidden="true" />}
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          aria-label="Nuovo pasto"
          placeholder="Nuovo pasto, es. Pre-allenamento"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-xl bg-surface px-3 text-text placeholder:text-text-2"
        />
        <Button type="submit" disabled={!newName.trim()}>
          <Plus className="size-5" aria-hidden="true" /> Aggiungi
        </Button>
      </form>
    </Screen>
  );
}

export function CustomFoodsScreen() {
  const foods = useCustomFoods();
  if (!foods) return null;
  return (
    <Screen
      title="Alimenti personali"
      leading={<BackLink href="/profilo" label="Profilo" />}
      actions={
        <Link href="/alimenti/nuovo" className="flex size-11 items-center justify-center rounded-full bg-surface text-accent" aria-label="Nuovo alimento">
          <Plus className="size-6" aria-hidden="true" />
        </Link>
      }
    >
      {foods.length === 0 ? (
        <EmptyState icon={<Plus className="size-7" />} title="Nessun alimento personale" action={<Link href="/alimenti/nuovo" className="font-semibold text-accent">Crea il primo</Link>}>
          Crea un alimento con i valori dell’etichetta, per 100 g, 100 ml o per porzione.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
          {foods.map((f) => (
            <li key={f.id}>
              <Link href={`/alimenti/${f.id}`} className="flex items-center gap-3 px-4 py-2.5 active:bg-surface-2">
                <FoodIcon source="custom" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{f.name}</span>
                  <span className="block text-footnote text-text-2">
                    {f.nutrients.kcal === null ? 'kcal n.d.' : `${formatNumber(f.nutrients.kcal)} kcal`} per{' '}
                    {f.basis.unit === 'porzione' ? (f.portions[0]?.label ?? 'porzione') : `${formatNumber(f.basis.amount, 1)} ${f.basis.unit}`}
                    {f.brand ? ` · ${f.brand}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}

const SOFTWARE: readonly (readonly [string, string])[] = [
  ['React e React DOM', 'MIT'],
  ['Dexie (IndexedDB)', 'Apache 2.0'],
  ['wouter (navigazione)', 'Unlicense'],
  ['Lucide (icone)', 'ISC'],
  ['MiniSearch (ricerca)', 'MIT'],
  ['Zod (validazione)', 'MIT'],
  ['zxing-wasm (codici a barre)', 'MIT'],
  ['ZXing-C++ (motore di lettura)', 'Apache 2.0'],
  ['Workbox (funzionamento offline)', 'MIT'],
];

export function SourcesScreen() {
  const usav = useUsav();
  const offProducts = useOffProducts();
  const source = usav.status === 'ready' ? usav.data.source : null;
  return (
    <Screen title="Fonti dei dati" leading={<BackLink href="/profilo" label="Profilo" />}>
      <Section
        title="Alimenti generici"
        footer={
          <>
            Fonte: Banca dati svizzera dei valori nutritivi, Ufficio federale della sicurezza alimentare e di veterinaria USAV.
            I valori sono per 100 g di parte edibile. Dati mancanti, tracce e valori sotto il limite di rilevazione sono
            mostrati come tali, senza sostituirli con zero.
          </>
        }
      >
        <Row label="Banca dati svizzera dei valori nutritivi" detail="USAV / naehrwertdaten.ch" />
        <Row label="Versione" value={source ? `${source.version} (${formatLongDate(parseLocalDate(source.releaseDate))})` : '…'} />
        <Row label="Alimenti" value={usav.status === 'ready' ? formatNumber(usav.data.foods.length) : '…'} />
        <a href="https://naehrwertdaten.ch/it/" target="_blank" rel="noreferrer noopener" className="flex min-h-11 items-center gap-2 px-4 py-2.5 text-accent">
          naehrwertdaten.ch <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </Section>
      {source ? <p className="px-4 text-footnote text-text-2">Condizioni d’uso: {source.terms}</p> : null}
      <Section
        title="Prodotti confezionati"
        footer={
          <>
            {OFF_ATTRIBUTION} I singoli dati sono sotto Database Contents License (DbCL), le immagini (non usate da Yumbrosia)
            sotto CC BY-SA. I prodotti restano separati dalla banca dati svizzera; le correzioni che fai valgono solo su
            questo dispositivo.
          </>
        }
      >
        <Row label="Open Food Facts" detail="Banca dati libera e collaborativa" />
        <Row label="Prodotti salvati" value={offProducts ? formatNumber(offProducts.length) : '…'} />
        <a href="https://openfoodfacts.org" target="_blank" rel="noreferrer noopener" className="flex min-h-11 items-center gap-2 px-4 py-2.5 text-accent">
          openfoodfacts.org <ExternalLink className="size-4" aria-hidden="true" />
        </a>
        <a href={OFF_LICENSE_URL} target="_blank" rel="noreferrer noopener" className="flex min-h-11 items-center gap-2 px-4 py-2.5 text-accent">
          Open Database License (ODbL) <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </Section>
      <Section title="Software" footer="Librerie incluse nell’app (nessuna viene scaricata da internet). Formule e valori di riferimento: Mifflin-St Jeor 1990, EFSA, Reg. (UE) 1169/2011.">
        {SOFTWARE.map(([name, license]) => (
          <Row key={name} label={name} value={license} />
        ))}
      </Section>
    </Screen>
  );
}
