import { useLiveQuery } from 'dexie-react-hooks';
import { ChartLine, Plus, Ruler, Scale } from 'lucide-react';
import { Suspense, useState } from 'react';
import { db } from '../../data/db';
import { useActivities, useMeasurements, useRecentWater, useWeights } from '../../data/hooks';
import { deleteWeight, saveMeasurements, saveWeight } from '../../data/phase5';
import { MEASUREMENT_KINDS, MEASUREMENT_LABEL, type MeasurementKind, type WeightEntry } from '../../data/types';
import { addDays, formatLongDate, isLocalDate, relativeDayLabel, todayLocal, type LocalDate } from '../../domain/dates';
import { formatNumber } from '../../domain/format';
import { movingAverage, sumForDate, weightTrend } from '../../domain/progress';
import { useToday } from '../../services/clock';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { NumberField, TextField } from '../../ui/fields';
import { preloadable } from '../../ui/preloadable';
import { Screen } from '../../ui/Screen';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/toast';

function WeightSheet({ existing, onClose }: { existing?: WeightEntry; onClose: () => void }) {
  const [date, setDate] = useState<string>(existing?.date ?? todayLocal());
  const [kg, setKg] = useState<number | null>(existing?.kg ?? null);
  useEditingGuard(true);
  const today = useToday();
  const valid = isLocalDate(date) && date <= today && kg !== null && kg >= 25 && kg <= 350;
  return (
    <Sheet
      open
      onClose={onClose}
      title={existing ? 'Modifica peso' : 'Registra il peso'}
      footer={
        <div className="flex gap-2">
          {existing ? (
            <Button
              variant="secondary"
              onClick={() => {
                void deleteWeight(existing.id).then((removed) => {
                  onClose();
                  if (removed) showToast('Pesata eliminata', { label: 'Annulla', run: () => void db.weights.put(removed) });
                });
              }}
            >
              Elimina
            </Button>
          ) : null}
          <Button
            block
            disabled={!valid}
            onClick={() => {
              if (!valid) return;
              void saveWeight(date, kg).then(() => {
                showToast('Peso registrato');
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
        <NumberField label="Peso" value={kg} onChange={setKg} suffix="kg" min={25} max={350} decimals={1} autoFocus />
        <TextField label="Giorno" type="date" value={date} max={today} onChange={setDate} />
        <p className="text-footnote text-text-2">Una pesata al giorno: se ce n’è già una per quel giorno, viene sostituita. Meglio pesarsi sempre alla stessa ora.</p>
      </div>
    </Sheet>
  );
}

function WeightCard() {
  const weights = useWeights();
  const [open, setOpen] = useState<WeightEntry | 'nuova' | null>(null);
  if (!weights) return null;
  const points = weights.map((w) => ({ date: w.date, value: w.kg }));
  const trend = weightTrend(points);
  const averaged = movingAverage(points);
  const recent = [...weights].reverse().slice(0, 8);
  const avgByDate = new Map(averaged.map((a) => [a.date, a]));

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4" aria-labelledby="peso-title">
      <div className="flex items-center gap-2">
        <Scale className="size-5 text-accent" aria-hidden="true" />
        <h2 id="peso-title" className="min-w-0 flex-1 font-semibold">
          Peso
        </h2>
        <Button variant="secondary" onClick={() => setOpen('nuova')}>
          <Plus className="size-5" aria-hidden="true" /> Registra
        </Button>
      </div>
      {trend ? (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-surface-2 p-2.5">
              <dt className="text-footnote text-text-2">Ultimo</dt>
              <dd className="font-semibold tabular">{formatNumber(trend.latest.value, 1, 1)} kg</dd>
            </div>
            <div className="rounded-xl bg-surface-2 p-2.5">
              <dt className="text-footnote text-text-2">Media 7 giorni</dt>
              <dd className="font-semibold tabular">{formatNumber(trend.average, 1, 1)} kg</dd>
            </div>
            <div className="rounded-xl bg-surface-2 p-2.5">
              <dt className="text-footnote text-text-2">In una settimana</dt>
              <dd className="font-semibold tabular">
                {trend.weeklyChange === null ? '—' : `${trend.weeklyChange > 0 ? '+' : ''}${formatNumber(trend.weeklyChange, 1)} kg`}
              </dd>
            </div>
          </dl>
          <p className="text-footnote text-text-2">
            La media mobile usa solo i giorni in cui ti sei pesato e smussa le oscillazioni dovute ad acqua e digestione.
          </p>
          <ul className="divide-y divide-separator" aria-label="Pesate recenti">
            {recent.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => setOpen(w)} className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left">
                  <span>{relativeDayLabel(w.date)}</span>
                  <span className="text-right tabular">
                    {formatNumber(w.kg, 1, 1)} kg
                    <span className="block text-footnote text-text-2">media {formatNumber(avgByDate.get(w.date)?.average ?? w.kg, 1, 1)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-subhead text-text-2">Registra il peso: dopo qualche giorno vedrai la media a 7 giorni.</p>
      )}
      {open ? <WeightSheet existing={open === 'nuova' ? undefined : open} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}

function MeasurementsSheet({ onClose }: { onClose: () => void }) {
  const today = useToday();
  const [date, setDate] = useState<string>(today);
  const current = useLiveQuery(async () => (isLocalDate(date) ? db.measurements.where('date').equals(date).toArray() : []), [date]);
  const [values, setValues] = useState<Partial<Record<MeasurementKind, number | null>>>({});
  useEditingGuard(true);
  const valueOf = (k: MeasurementKind) => (k in values ? (values[k] ?? null) : (current?.find((m) => m.kind === k)?.cm ?? null));
  return (
    <Sheet
      open
      onClose={onClose}
      title="Misure"
      footer={
        <Button
          block
          disabled={!isLocalDate(date) || date > today || Object.keys(values).length === 0}
          onClick={() => {
            if (!isLocalDate(date) || date > today) return;
            void saveMeasurements(date, values).then(() => {
              showToast('Misure salvate');
              onClose();
            });
          }}
        >
          Salva
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <TextField label="Giorno" type="date" value={date} max={today} onChange={(v) => { setDate(v); setValues({}); }} />
        <div className="grid grid-cols-2 gap-3">
          {MEASUREMENT_KINDS.map((k) => (
            <NumberField key={`${date}-${k}`} label={MEASUREMENT_LABEL[k]} value={valueOf(k)} onChange={(v) => setValues((s) => ({ ...s, [k]: v }))} suffix="cm" min={1} decimals={1} />
          ))}
        </div>
        <p className="text-footnote text-text-2">Compila solo le misure che prendi. Svuotare un campo cancella quella misura per il giorno scelto.</p>
      </div>
    </Sheet>
  );
}

function MeasurementsCard() {
  const rows = useMeasurements();
  const [open, setOpen] = useState(false);
  if (!rows) return null;
  const latest = MEASUREMENT_KINDS.map((k) => {
    const list = rows.filter((r) => r.kind === k);
    const last = list[list.length - 1];
    const prev = list[list.length - 2];
    return { kind: k, last, diff: last && prev ? last.cm - prev.cm : null };
  }).filter((x) => x.last);
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4" aria-labelledby="misure-title">
      <div className="flex items-center gap-2">
        <Ruler className="size-5 text-accent" aria-hidden="true" />
        <h2 id="misure-title" className="min-w-0 flex-1 font-semibold">
          Misure
        </h2>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <Plus className="size-5" aria-hidden="true" /> Registra
        </Button>
      </div>
      {latest.length > 0 ? (
        <dl className="grid grid-cols-2 gap-2">
          {latest.map(({ kind, last, diff }) => (
            <div key={kind} className="rounded-xl bg-surface-2 p-2.5">
              <dt className="text-footnote text-text-2">{MEASUREMENT_LABEL[kind]}</dt>
              <dd className="font-semibold tabular">
                {formatNumber(last?.cm ?? 0, 1)} cm
                {diff !== null && diff !== 0 ? <span className="ml-1 text-footnote font-normal text-text-2">({diff > 0 ? '+' : ''}{formatNumber(diff, 1)})</span> : null}
              </dd>
              <dd className="text-footnote text-text-2">{last ? formatLongDate(last.date) : ''}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-subhead text-text-2">Vita, fianchi, petto, collo, braccio e coscia: registra quelle che ti interessano.</p>
      )}
      {open ? <MeasurementsSheet onClose={() => setOpen(false)} /> : null}
    </section>
  );
}

function WeekSummary() {
  const today = useToday();
  const days: LocalDate[] = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  const water = useRecentWater(days);
  const activities = useActivities();
  if (!water || !activities) return null;
  const recentActivities = activities.filter((a) => days.includes(a.date));
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-surface p-4" aria-labelledby="settimana-title">
      <h2 id="settimana-title" className="font-semibold">
        Ultimi 7 giorni
      </h2>
      <table className="w-full text-subhead">
        <thead>
          <tr className="text-footnote text-text-2">
            <th scope="col" className="py-1 text-left font-normal">
              Giorno
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              Acqua
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              Attività
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-separator">
          {days.map((day) => {
            const ml = sumForDate(water, day, (w) => w.ml);
            const kcal = sumForDate(recentActivities, day, (a) => a.kcal);
            const hasWater = water.some((w) => w.date === day);
            const hasActivity = recentActivities.some((a) => a.date === day);
            return (
              <tr key={day}>
                <th scope="row" className="py-1.5 text-left font-normal">
                  {relativeDayLabel(day, today)}
                </th>
                <td className="py-1.5 text-right tabular">{hasWater ? `${formatNumber(ml / 1000, 2)} L` : '—'}</td>
                <td className="py-1.5 text-right tabular">{hasActivity ? `${formatNumber(kcal)} kcal` : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-footnote text-text-2">“—” vuol dire nessun dato registrato, non zero.</p>
    </section>
  );
}

// Grafici, riepilogo e stima adattiva: un pezzo a parte, caricato in sottofondo subito dopo questa schermata.
const ChartsPanel = preloadable(() => import('../charts/ChartsPanel').then((m) => m.default));

export function ProgressScreen() {
  const any = useLiveQuery(async () => (await db.weights.count()) + (await db.diaryEntries.count()) + (await db.water.count()), []);
  return (
    <Screen title="Progressi">
      {any === 0 ? (
        <EmptyState icon={<ChartLine className="size-7" />} title="Ancora nessun dato">
          Registra pasti e peso: qui troverai grafici a 7, 30, 90 giorni e un anno, il riepilogo della settimana e, dopo tre
          settimane, una stima del tuo fabbisogno reale. I giorni senza dati non contano come zero.
        </EmptyState>
      ) : (
        <Suspense
          fallback={
            <p className="text-subhead text-text-2" role="status">
              Caricamento dei grafici…
            </p>
          }
        >
          <ChartsPanel />
        </Suspense>
      )}
      <WeightCard />
      <MeasurementsCard />
      <WeekSummary />
    </Screen>
  );
}
