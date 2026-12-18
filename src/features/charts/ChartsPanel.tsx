import { useState, type ReactNode } from 'react';
import { useDayStats } from '../../data/stats';
import { addDays, todayLocal } from '../../domain/dates';
import { useToday } from '../../services/clock';
import { formatNumber } from '../../domain/format';
import { adherenceCounts, bucketize, type Adherence, type Bucket, type DayStat } from '../../domain/stats';
import { Choice } from '../../ui/fields';
import { Legend, XYChart } from './XYChart';
import { fmtShort, fmtWeekday, utc } from './format';
import { AdaptiveCard, WeekSummaryCard } from './Summaries';

type Period = '7' | '30' | '90' | '365';
const PERIODS: { value: Period; label: string }[] = [
  { value: '7', label: '7 giorni' },
  { value: '30', label: '30 giorni' },
  { value: '90', label: '90 giorni' },
  { value: '365', label: '1 anno' },
];


function ChartCard({ title, children, table }: { title: string; children: ReactNode; table: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4" aria-label={title}>
      <h2 className="font-semibold">{title}</h2>
      {children}
      <details className="text-subhead">
        <summary className="min-h-11 cursor-pointer content-center text-accent">Mostra i dati</summary>
        <div className="max-h-72 overflow-auto">{table}</div>
      </details>
    </section>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-footnote tabular">
      <thead className="sticky top-0 bg-surface text-text-2">
        <tr>
          {head.map((h, i) => (
            <th key={h} scope="col" className={`py-1 font-normal ${i === 0 ? 'text-left' : 'text-right'}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-separator">
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) =>
              j === 0 ? (
                <th key={j} scope="row" className="py-1 text-left font-normal">
                  {c}
                </th>
              ) : (
                <td key={j} className="py-1 text-right">
                  {c}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const num = (v: number | null, d = 0) => (v === null ? '—' : formatNumber(v, d));

function bucketLabel(b: Bucket, unit: 'giorno' | 'settimana', count: number): string {
  if (unit === 'settimana') return fmtShort(b.start);
  return count <= 7 ? fmtWeekday(b.start) : fmtShort(b.start);
}

function CaloriesChart({ buckets, unit }: { buckets: Bucket[]; unit: 'giorno' | 'settimana' }) {
  const logged = buckets.reduce((t, b) => t + b.logged, 0);
  const days = buckets.reduce((t, b) => t + b.days, 0);
  const kcals = buckets.filter((b) => b.kcal !== null);
  const avg = kcals.length ? kcals.reduce((t, b) => t + (b.kcal ?? 0) * b.logged, 0) / Math.max(1, logged) : null;
  const targets = buckets.filter((b) => b.target !== null);
  const avgTarget = targets.length ? targets.reduce((t, b) => t + (b.target ?? 0), 0) / targets.length : null;
  const summary =
    avg === null
      ? 'Nessun giorno registrato nel periodo.'
      : `Media ${num(avg)} kcal nei ${logged} giorni registrati su ${days}${avgTarget !== null ? `; obiettivo medio ${num(avgTarget)} kcal` : ''}.`;
  return (
    <ChartCard
      title={unit === 'giorno' ? 'Calorie al giorno' : 'Calorie, media settimanale'}
      table={
        <DataTable
          head={[unit === 'giorno' ? 'Giorno' : 'Settimana dal', 'kcal', 'Obiettivo', 'Giorni registrati']}
          rows={buckets.map((b) => [fmtShort(b.start), num(b.kcal), num(b.target), `${b.logged}/${b.days}`])}
        />
      }
    >
      <p className="text-subhead text-text-2">{summary}</p>
      <XYChart
        labels={buckets.map((b) => bucketLabel(b, unit, buckets.length))}
        unit="kcal"
        summary={`Grafico a barre delle calorie. ${summary} I giorni non registrati non hanno barra.`}
        series={[
          { id: 'kcal', name: 'Calorie', color: 'var(--accent)', kind: 'bar', values: buckets.map((b) => b.kcal) },
          { id: 'target', name: 'Obiettivo', color: 'var(--text-2)', kind: 'step', dashed: true, values: buckets.map((b) => b.target) },
        ]}
        tooltip={(i) => {
          const b = buckets[i];
          if (!b) return null;
          return (
            <>
              <p className="font-semibold">{unit === 'giorno' ? fmtShort(b.start) : `Settimana dal ${fmtShort(b.start)}`}</p>
              <p>{b.kcal === null ? 'Non registrato' : `${num(b.kcal)} kcal${unit === 'settimana' ? ' in media' : ''}`}</p>
              {b.target !== null ? <p className="text-text-2">Obiettivo {num(b.target)} kcal</p> : null}
              {unit === 'settimana' ? <p className="text-text-2">{b.logged} giorni registrati su {b.days}</p> : null}
            </>
          );
        }}
      />
      <Legend items={[{ name: 'Calorie', color: 'var(--accent)', kind: 'bar' }, { name: 'Obiettivo', color: 'var(--text-2)', kind: 'dashed' }]} />
    </ChartCard>
  );
}

function MacrosChart({ buckets, unit }: { buckets: Bucket[]; unit: 'giorno' | 'settimana' }) {
  const series = [
    { id: 'protein', name: 'Proteine', color: 'var(--chart-1)', values: buckets.map((b) => b.protein) },
    { id: 'carbs', name: 'Carboidrati', color: 'var(--chart-2)', values: buckets.map((b) => b.carbs) },
    { id: 'fat', name: 'Grassi', color: 'var(--chart-3)', values: buckets.map((b) => b.fat) },
  ];
  const avg = (vals: (number | null)[]) => {
    const k = vals.filter((v): v is number => v !== null);
    return k.length ? k.reduce((a, b) => a + b, 0) / k.length : null;
  };
  const summary = `Medie: proteine ${num(avg(series[0]?.values ?? []))} g, carboidrati ${num(avg(series[1]?.values ?? []))} g, grassi ${num(avg(series[2]?.values ?? []))} g.`;
  return (
    <ChartCard
      title={unit === 'giorno' ? 'Macronutrienti al giorno' : 'Macronutrienti, media settimanale'}
      table={<DataTable head={['Periodo', 'Proteine g', 'Carboidrati g', 'Grassi g']} rows={buckets.map((b) => [fmtShort(b.start), num(b.protein), num(b.carbs), num(b.fat)])} />}
    >
      <p className="text-subhead text-text-2">{summary}</p>
      <XYChart
        labels={buckets.map((b) => bucketLabel(b, unit, buckets.length))}
        unit="grammi"
        summary={`Grafico a linee dei macronutrienti in grammi. ${summary}`}
        series={series.map((s) => ({ ...s, kind: 'line' as const, endLabel: true }))}
        tooltip={(i) => {
          const b = buckets[i];
          if (!b) return null;
          return (
            <>
              <p className="font-semibold">{fmtShort(b.start)}</p>
              {b.protein === null && b.carbs === null && b.fat === null ? <p>Nessun dato</p> : null}
              {b.protein !== null ? <p>Proteine {num(b.protein)} g</p> : null}
              {b.carbs !== null ? <p>Carboidrati {num(b.carbs)} g</p> : null}
              {b.fat !== null ? <p>Grassi {num(b.fat)} g</p> : null}
            </>
          );
        }}
      />
      <Legend items={series.map((s) => ({ name: s.name, color: s.color, kind: 'line' as const }))} />
    </ChartCard>
  );
}

function WeightChart({ days, buckets, unit }: { days: DayStat[]; buckets: Bucket[]; unit: 'giorno' | 'settimana' }) {
  const daily = unit === 'giorno';
  const points = daily ? days : buckets;
  const raw = daily ? days.map((d) => d.weight) : buckets.map((b) => b.weight);
  const avg = daily ? days.map((d) => (d.weight !== null || d === days[days.length - 1] ? d.weightAverage : null)) : null;
  const known = raw.filter((v): v is number => v !== null);
  if (known.length === 0) {
    return (
      <section className="rounded-2xl bg-surface p-4">
        <h2 className="font-semibold">Peso</h2>
        <p className="mt-1 text-subhead text-text-2">Nessuna pesata nel periodo. Registrala qui sotto.</p>
      </section>
    );
  }
  const first = known[0] ?? 0;
  const last = known[known.length - 1] ?? 0;
  const summary = `${known.length} pesate; da ${num(first, 1)} a ${num(last, 1)} kg.`;
  const labels = daily ? days.map((d) => (days.length <= 7 ? fmtWeekday(d.date) : fmtShort(d.date))) : buckets.map((b) => fmtShort(b.start));
  return (
    <ChartCard
      title={daily ? 'Peso' : 'Peso, media settimanale'}
      table={
        <DataTable
          head={daily ? ['Giorno', 'Peso kg', 'Media 7 giorni'] : ['Settimana dal', 'Media kg']}
          rows={
            daily
              ? days.filter((d) => d.weight !== null).map((d) => [fmtShort(d.date), num(d.weight, 1), num(d.weightAverage, 1)])
              : buckets.filter((b) => b.weight !== null).map((b) => [fmtShort(b.start), num(b.weight, 1)])
          }
        />
      }
    >
      <p className="text-subhead text-text-2">{summary}</p>
      <XYChart
        labels={labels}
        unit="kg"
        yFromZero={false}
        summary={`Grafico del peso. ${summary}`}
        series={[
          { id: 'raw', name: daily ? 'Pesata' : 'Media settimanale', color: daily ? 'var(--text-2)' : 'var(--accent)', kind: daily ? 'dots' : 'line', values: raw, connectGaps: !daily },
          ...(avg ? [{ id: 'avg', name: 'Media 7 giorni', color: 'var(--accent)', kind: 'line' as const, values: avg, connectGaps: true }] : []),
        ]}
        tooltip={(i) => {
          const p = points[i];
          if (!p) return null;
          const date = 'date' in p ? p.date : p.start;
          const w = raw[i];
          return (
            <>
              <p className="font-semibold">{fmtShort(date)}</p>
              <p>{w === null || w === undefined ? 'Nessuna pesata' : `${num(w, 1)} kg`}</p>
              {avg?.[i] !== null && avg?.[i] !== undefined ? <p className="text-text-2">Media 7 giorni {num(avg[i] ?? null, 1)} kg</p> : null}
            </>
          );
        }}
      />
      <Legend
        items={daily ? [{ name: 'Pesata', color: 'var(--text-2)', kind: 'dots' }, { name: 'Media 7 giorni', color: 'var(--accent)', kind: 'line' }] : [{ name: 'Media settimanale', color: 'var(--accent)', kind: 'line' }]}
      />
    </ChartCard>
  );
}

const ADHERENCE_STYLE: Record<Adherence | 'vuoto' | 'parziale', { label: string; fill: string }> = {
  sotto: { label: 'Sotto l’obiettivo', fill: 'var(--chart-below)' },
  vicino: { label: 'Vicino all’obiettivo (±10%)', fill: 'var(--chart-near)' },
  sopra: { label: 'Sopra l’obiettivo', fill: 'var(--chart-above)' },
  parziale: { label: 'Parziale o in corso', fill: 'transparent' },
  vuoto: { label: 'Non registrato', fill: 'transparent' },
};

const WEEKDAY_INITIALS = ['L', 'M', 'M', 'G', 'V', 'S', 'D'] as const;
const WEEKDAY_NAMES = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'] as const;

function AdherenceChart({ days }: { days: DayStat[] }) {
  const c = adherenceCounts(days);
  // Settimane da lunedì: ogni settimana è un array di 7 giorni (null fuori dal periodo).
  const weeks: (DayStat | null)[][] = [];
  const firstWeekday = (utc(days[0]?.date ?? todayLocal()).getUTCDay() + 6) % 7;
  let week: (DayStat | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (const d of days) {
    week.push(d);
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length) weeks.push([...week, ...Array.from({ length: 7 - week.length }, () => null)]);
  const calendar = weeks.length <= 6;
  const summary =
    c.total === 0
      ? 'Ancora nessun giorno registrato con un obiettivo.'
      : `Su ${c.total} giorni registrati: ${c.vicino} vicini all’obiettivo, ${c.sotto} sotto, ${c.sopra} sopra.`;
  const keyOf = (d: DayStat): Adherence | 'vuoto' | 'parziale' => d.adherence ?? (d.status === 'vuoto' ? 'vuoto' : 'parziale');
  const cellClass = (k: Adherence | 'vuoto' | 'parziale') =>
    `block rounded-[4px] ${k === 'vuoto' ? 'border border-dashed border-separator' : k === 'parziale' ? 'border border-text-2/60' : ''}`;
  const Cell = ({ d, size }: { d: DayStat | null; size: number | string }) => {
    if (!d) return <span style={{ width: size, height: size }} />;
    const k = keyOf(d);
    return (
      <span
        title={`${fmtShort(d.date)}: ${ADHERENCE_STYLE[k].label}`}
        className={`${cellClass(k)} ${calendar ? 'flex items-center justify-center text-[0.6875rem] text-text-2' : ''}`}
        style={{ width: size, height: size, background: ADHERENCE_STYLE[k].fill }}
      >
        {calendar ? <span className={k === 'sotto' || k === 'sopra' ? 'text-white' : ''}>{Number(d.date.slice(8))}</span> : null}
      </span>
    );
  };
  const small = Math.max(7, Math.min(14, Math.floor(300 / Math.max(1, weeks.length)) - 2));

  return (
    <ChartCard
      title="Aderenza all’obiettivo calorico"
      table={<DataTable head={['Giorno', 'kcal', 'Obiettivo', 'Esito']} rows={days.map((d) => [fmtShort(d.date), num(d.kcal), num(d.target), ADHERENCE_STYLE[keyOf(d)].label])} />}
    >
      <p className="text-subhead text-text-2">{summary}</p>
      <div role="img" aria-label={`Calendario dell’aderenza. ${summary}`}>
        {calendar ? (
          <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
            {WEEKDAY_INITIALS.map((w, i) => (
              <span key={i} className="text-center text-footnote text-text-2" title={WEEKDAY_NAMES[i]}>
                {w}
              </span>
            ))}
            {weeks.flat().map((d, i) => (
              <Cell key={d?.date ?? `vuoto-${i}`} d={d} size="100%" />
            ))}
          </div>
        ) : (
          <div className="flex gap-[2px] overflow-x-auto" aria-hidden="true">
            <div className="flex flex-col gap-[2px] pr-1">
              {WEEKDAY_INITIALS.map((w, i) => (
                <span key={i} className="text-[0.625rem] leading-none text-text-2" style={{ height: small, lineHeight: `${small}px` }}>
                  {i % 2 === 0 ? w : ''}
                </span>
              ))}
            </div>
            {weeks.map((w, i) => (
              <div key={i} className="flex flex-col gap-[2px]">
                {w.map((d, j) => (
                  <Cell key={d?.date ?? `vuoto-${i}-${j}`} d={d} size={small} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      <ul className="grid grid-cols-1 gap-1 text-footnote text-text-2 min-[380px]:grid-cols-2">
        {(['vicino', 'sotto', 'sopra', 'parziale', 'vuoto'] as const).map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className={`inline-block size-3 shrink-0 ${cellClass(k)}`} style={{ background: ADHERENCE_STYLE[k].fill }} aria-hidden="true" />
            {ADHERENCE_STYLE[k].label}: {k === 'vuoto' ? c.vuoti : k === 'parziale' ? c.parziali : c[k]}
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}

/** Pannello dei grafici (caricato solo quando si apre Progressi). */
export default function ChartsPanel() {
  const [period, setPeriod] = useState<Period>('30');
  const today = useToday();
  const length = Number(period);
  const from = addDays(today, -(length - 1));
  const days = useDayStats({ from, to: today });
  const unit = length > 31 ? 'settimana' : 'giorno';
  return (
    <div className="flex flex-col gap-4">
      <WeekSummaryCard />
      <AdaptiveCard />
      <Choice<Period> label="Periodo dei grafici" hideLabel variant="chips" tone="surface" value={period} onChange={setPeriod} options={PERIODS} />
      {days ? (
        <>
          <CaloriesChart buckets={bucketize(days, unit)} unit={unit} />
          <AdherenceChart days={days} />
          <MacrosChart buckets={bucketize(days, unit)} unit={unit} />
          <WeightChart days={days} buckets={bucketize(days, unit)} unit={unit} />
        </>
      ) : (
        <p className="text-subhead text-text-2" role="status">
          Calcolo delle statistiche…
        </p>
      )}
    </div>
  );
}
