import { Droplet, Dumbbell, Minus, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';
import { db } from '../../data/db';
import { useActivities, useSettings, useWater } from '../../data/hooks';
import { addWater, deleteActivity, removeLastWater, saveActivity } from '../../data/phase5';
import type { Activity } from '../../data/types';
import type { LocalDate } from '../../domain/dates';
import { formatNumber } from '../../domain/format';
import { sumForDate } from '../../domain/progress';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { Button } from '../../ui/Button';
import { NumberField, TextField } from '../../ui/fields';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/toast';

const liters = (ml: number) => `${formatNumber(ml / 1000, 2)} L`;

/** Acqua del giorno, con aggiunte rapide e "togli l'ultima". */
export function WaterCard({ date, targetMl }: { date: LocalDate; targetMl: number | null }) {
  const rows = useWater(date);
  const [custom, setCustom] = useState(false);
  const [amount, setAmount] = useState<number | null>(330);
  const total = rows ? sumForDate(rows, date, (r) => r.ml) : 0;
  const pct = targetMl ? Math.min(total / targetMl, 1) * 100 : 0;
  const add = (ml: number) => void addWater(date, ml).then(() => showToast(`+${formatNumber(ml)} ml d’acqua`));

  return (
    <section aria-labelledby="water-title" className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-on-soft" aria-hidden="true">
          <Droplet className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="water-title" className="font-semibold">
            Acqua
          </h2>
          <p className="text-subhead text-text-2 tabular">
            {liters(total)}
            {targetMl ? ` di ${liters(targetMl)}` : ''}
          </p>
        </div>
        <Button
          variant="secondary"
          className="!px-3"
          aria-label="Togli l’ultima aggiunta d’acqua"
          disabled={total === 0}
          onClick={() => void removeLastWater(date).then((r) => (r ? showToast(`Tolti ${formatNumber(r.ml)} ml`) : undefined))}
        >
          <Minus className="size-5" aria-hidden="true" />
        </Button>
      </div>
      {targetMl ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Acqua" aria-valuemin={0} aria-valuemax={targetMl} aria-valuenow={total}>
          <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      <div className="grid grid-cols-3 gap-2">
        <Button variant="secondary" className="!px-2 whitespace-nowrap" onClick={() => add(250)}>
          +250 ml
        </Button>
        <Button variant="secondary" className="!px-2 whitespace-nowrap" onClick={() => add(500)}>
          +500 ml
        </Button>
        <Button variant="secondary" className="!px-2 whitespace-nowrap" onClick={() => setCustom(true)} aria-label="Altro: scegli quanta acqua aggiungere">
          <Plus className="size-5" aria-hidden="true" /> Altro
        </Button>
      </div>
      {custom ? (
        <Sheet
          open
          onClose={() => setCustom(false)}
          title="Aggiungi acqua"
          footer={
            <Button
              block
              disabled={!amount || amount <= 0}
              onClick={() => {
                if (amount) add(amount);
                setCustom(false);
              }}
            >
              Aggiungi
            </Button>
          }
        >
          <NumberField label="Quantità" value={amount} onChange={setAmount} suffix="ml" min={1} decimals={0} autoFocus />
        </Sheet>
      ) : null}
    </section>
  );
}

function ActivitySheet({ date, existing, onClose }: { date: LocalDate; existing?: Activity; onClose: () => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [minutes, setMinutes] = useState<number | null>(existing?.minutes ?? null);
  const [kcal, setKcal] = useState<number | null>(existing?.kcal ?? null);
  useEditingGuard(true);
  const valid = name.trim().length > 0 && kcal !== null && kcal >= 0;
  return (
    <Sheet
      open
      onClose={onClose}
      title={existing ? 'Modifica attività' : 'Nuova attività'}
      footer={
        <div className="flex gap-2">
          {existing ? (
            <Button
              variant="secondary"
              aria-label="Elimina attività"
              onClick={() => {
                void deleteActivity(existing.id).then((removed) => {
                  onClose();
                  if (removed) showToast('Attività eliminata', { label: 'Annulla', run: () => void db.activities.put(removed) });
                });
              }}
            >
              <Trash2 className="size-5" aria-hidden="true" />
            </Button>
          ) : null}
          <Button
            block
            disabled={!valid}
            onClick={() => {
              if (kcal === null) return;
              void saveActivity({ date, name: name.trim(), minutes, kcal }, existing?.id).then(onClose);
            }}
          >
            Salva
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <TextField label="Attività" value={name} onChange={setName} placeholder="es. Camminata, corsa, palestra" required autoFocus={!existing} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Durata" value={minutes} onChange={setMinutes} suffix="min" min={0} decimals={0} />
          <NumberField label="Calorie consumate" value={kcal} onChange={setKcal} suffix="kcal" min={0} decimals={0} required />
        </div>
        <p className="text-footnote text-text-2">
          Inserisci le calorie che ti indica l’orologio o l’app che usi: Yumbrosia non le stima. Puoi scegliere se sommarle
          all’obiettivo in Profilo → Preferenze.
        </p>
      </div>
    </Sheet>
  );
}

/** Attività fisiche di un giorno (inserite a mano). */
export function ActivitySection({ date }: { date: LocalDate }) {
  const activities = useActivities(date);
  const settings = useSettings();
  const [open, setOpen] = useState<Activity | 'nuova' | null>(null);
  if (!activities) return null;
  const total = activities.reduce((t, a) => t + a.kcal, 0);
  return (
    <section className="overflow-hidden rounded-2xl bg-surface" aria-labelledby={`attivita-${date}`}>
      <div className="flex items-center gap-3 py-2 pr-1 pl-4">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${activities.length > 0 ? 'bg-accent-soft text-accent-on-soft' : 'bg-surface-2 text-text-2'}`}
          aria-hidden="true"
        >
          <Dumbbell className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`attivita-${date}`} className="font-semibold">
            Attività
          </h2>
          <p className="text-footnote text-text-2 tabular">{activities.length > 0 ? `${formatNumber(total)} kcal` : 'Nessuna attività'}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen('nuova')}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-accent active:bg-surface-2"
          aria-label="Aggiungi attività"
        >
          <Plus className="size-6" aria-hidden="true" />
        </button>
      </div>
      {activities.length > 0 ? (
        <ul className="divide-y divide-separator border-t border-separator">
          {activities.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => setOpen(a)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2">
                <span className="min-w-0 flex-1 truncate">
                  {a.name}
                  {a.minutes ? <span className="text-text-2"> · {formatNumber(a.minutes)} min</span> : null}
                </span>
                <span className="shrink-0 tabular">{formatNumber(a.kcal)} kcal</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {activities.length > 0 && settings ? (
        <p className="border-t border-separator px-4 py-2 text-footnote text-text-2">
          {settings.activityInBudget ? 'Queste calorie si aggiungono all’obiettivo del giorno.' : 'Queste calorie non cambiano l’obiettivo del giorno'} (
          <Link href="/profilo" className="text-accent underline">
            Preferenze
          </Link>
          ).
        </p>
      ) : null}
      {open ? <ActivitySheet date={date} existing={open === 'nuova' ? undefined : open} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}
