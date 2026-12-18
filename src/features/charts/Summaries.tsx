import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarRange, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { db } from '../../data/db';
import { useGoalPlans, useProfile, useWeights } from '../../data/hooks';
import { saveGoalPlan } from '../../data/profile';
import { useDayStats } from '../../data/stats';
import { ADAPTIVE_RULES, estimateTdee, proposeFromEstimate } from '../../domain/adaptive';
import { addDays, startOfWeek, type LocalDate } from '../../domain/dates';
import { useToday } from '../../services/clock';
import { ACTIVITY_LEVELS, ADULT_AGE, ageOn, bmrMifflin, FIBER_AI_G, tdee as tdeeOf, WATER_AI_ML } from '../../domain/energy';
import { formatNumber } from '../../domain/format';
import { planForDate, targetsForDate } from '../../domain/goals';
import { summarizeWeek } from '../../domain/stats';
import { Button } from '../../ui/Button';
import { Choice } from '../../ui/fields';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/toast';
import { fmtShort } from './format';

const num = (v: number | null, d = 0) => (v === null ? '—' : formatNumber(v, d));

type Which = 'questa' | 'scorsa';

export function WeekSummaryCard() {
  const [which, setWhich] = useState<Which>('questa');
  const today = useToday();
  const thisMonday = startOfWeek(today);
  const from = which === 'questa' ? thisMonday : addDays(thisMonday, -7);
  const to = which === 'questa' ? today : addDays(thisMonday, -1);
  const days = useDayStats({ from, to });
  const extra = useLiveQuery(async () => {
    const [water, activities] = await Promise.all([
      db.water.where('date').between(from, to, true, true).toArray(),
      db.activities.where('date').between(from, to, true, true).toArray(),
    ]);
    const waterDays = new Set(water.map((w) => w.date)).size;
    return {
      waterAvg: waterDays ? water.reduce((t, w) => t + w.ml, 0) / waterDays : null,
      waterDays,
      activities: activities.length,
      activityKcal: activities.reduce((t, a) => t + a.kcal, 0),
    };
  }, [from, to]);
  const s = days ? summarizeWeek(days) : null;

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4" aria-labelledby="riepilogo-title">
      <div className="flex items-center gap-2">
        <CalendarRange className="size-5 text-accent" aria-hidden="true" />
        <h2 id="riepilogo-title" className="font-semibold">
          Riepilogo settimanale
        </h2>
      </div>
      <Choice<Which>
        label="Settimana"
        hideLabel
        variant="chips"
        value={which}
        onChange={setWhich}
        options={[
          { value: 'questa', label: 'Questa settimana' },
          { value: 'scorsa', label: 'Settimana scorsa' },
        ]}
      />
      {s && extra ? (
        <>
          <p className="text-subhead text-text-2">
            {fmtShort(s.start)} – {fmtShort(s.end)} · {s.logged} {s.logged === 1 ? 'giorno registrato' : 'giorni registrati'} su {s.days}
            {which === 'questa' ? ' (oggi è ancora in corso)' : ''}
          </p>
          {s.logged === 0 ? (
            <p className="text-subhead">Nessun giorno completo registrato in questa settimana: le medie compaiono appena ce n’è uno.</p>
          ) : (
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-subhead">
              <dt className="text-text-2">Calorie medie</dt>
              <dd className="text-right tabular">
                {num(s.kcal)} kcal{s.target !== null ? <span className="text-text-2"> · obiettivo {num(s.target)}</span> : null}
              </dd>
              <dt className="text-text-2">Macro medi</dt>
              <dd className="text-right tabular">
                P {num(s.protein)} · C {num(s.carbs)} · G {num(s.fat)} g
              </dd>
              <dt className="text-text-2">Rispetto all’obiettivo</dt>
              <dd className="text-right tabular">
                {s.adherence.vicino} vicini · {s.adherence.sotto} sotto · {s.adherence.sopra} sopra
              </dd>
            </dl>
          )}
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 border-t border-separator pt-2 text-subhead">
            <dt className="text-text-2">Peso (media mobile)</dt>
            <dd className="text-right tabular">{s.weightChange === null ? 'servono 2 pesate' : `${s.weightChange > 0 ? '+' : ''}${num(s.weightChange, 1)} kg`}</dd>
            <dt className="text-text-2">Acqua media</dt>
            <dd className="text-right tabular">{extra.waterAvg === null ? '—' : `${num(extra.waterAvg / 1000, 2)} L (${extra.waterDays} giorni)`}</dd>
            <dt className="text-text-2">Attività</dt>
            <dd className="text-right tabular">{extra.activities === 0 ? '—' : `${extra.activities} · ${num(extra.activityKcal)} kcal`}</dd>
          </dl>
        </>
      ) : (
        <p className="text-subhead text-text-2" role="status">
          Calcolo…
        </p>
      )}
    </section>
  );
}

function Progress({ label, value, target }: { label: string; value: number; target: number }) {
  const pct = Math.min(1, value / target) * 100;
  return (
    <div>
      <div className="flex justify-between text-footnote">
        <span className="text-text-2">{label}</span>
        <span className="tabular">
          {Math.min(value, target)}/{target}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(value, target)}>
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Stima adattiva del fabbisogno: mostra l'incertezza e cambia gli obiettivi solo dopo conferma. */
export function AdaptiveCard() {
  const today = useToday();
  const to = addDays(today, -1);
  const from = addDays(to, -(ADAPTIVE_RULES.windowDays - 1));
  const days = useDayStats({ from, to });
  const profile = useProfile();
  const plans = useGoalPlans();
  const allWeights = useWeights();
  const [proposing, setProposing] = useState(false);
  if (!days || profile === undefined || !plans || !allWeights) return null;

  const weights = days.filter((d) => d.weight !== null).map((d) => ({ date: d.date, value: d.weight ?? 0 }));
  const result = estimateTdee(days, weights);
  const latestWeight = allWeights[allWeights.length - 1]?.kg ?? profile?.weightKg ?? null;
  const age = profile ? ageOn(profile.birthDate, today) : null;
  const bmr = profile && latestWeight !== null && age !== null ? bmrMifflin({ weightKg: latestWeight, heightCm: profile.heightCm, age, sex: profile.sex }) : null;
  const formula = bmr !== null && profile ? tdeeOf(bmr, profile.activity) : null;

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4" aria-labelledby="stima-title">
      <div className="flex items-center gap-2">
        <Sparkles className="size-5 text-accent" aria-hidden="true" />
        <h2 id="stima-title" className="font-semibold">
          Fabbisogno stimato dai tuoi dati
        </h2>
      </div>
      {result.status === 'insufficiente' ? (
        <>
          <p className="text-subhead text-text-2">
            Con almeno tre settimane di dati Yumbrosia stima quante calorie consumi davvero, confrontando quanto mangi con
            l’andamento del peso. Negli ultimi {ADAPTIVE_RULES.windowDays} giorni servono:
          </p>
          <Progress label="Giorni registrati completi" value={result.loggedDays} target={ADAPTIVE_RULES.minLoggedDays} />
          <Progress label="Pesate" value={result.weighIns} target={ADAPTIVE_RULES.minWeighIns} />
          <Progress label="Giorni tra la prima e l’ultima pesata" value={result.spanDays} target={ADAPTIVE_RULES.minSpanDays} />
          <p className="text-footnote text-text-2">I giorni segnati come parziali e quello in corso non contano.</p>
        </>
      ) : (
        <>
          <p className="font-rounded text-[1.75rem] leading-tight font-bold tabular">
            {num(result.tdee)} <span className="text-body font-semibold">kcal al giorno</span>
          </p>
          <p className="text-subhead">
            Probabilmente tra <strong className="tabular">{num(result.low)}</strong> e <strong className="tabular">{num(result.high)}</strong> kcal.
          </p>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-subhead">
            <dt className="text-text-2">Media mangiata ({result.loggedDays} giorni)</dt>
            <dd className="text-right tabular">{num(result.intake)} kcal</dd>
            <dt className="text-text-2">Andamento del peso</dt>
            <dd className="text-right tabular">
              {result.kgPerWeek > 0 ? '+' : ''}
              {num(result.kgPerWeek, 2)} kg/settimana
            </dd>
            {formula !== null && profile ? (
              <>
                <dt className="text-text-2">Stima con la formula ({ACTIVITY_LEVELS[profile.activity].label.toLowerCase()})</dt>
                <dd className="text-right tabular">{num(formula)} kcal</dd>
              </>
            ) : null}
          </dl>
          <p className="text-footnote text-text-2">
            Dal {fmtShort(result.from)} al {fmtShort(result.to)}. È una stima: presuppone che nei giorni registrati tu abbia
            segnato tutto e usa circa 7.700 kcal per kg di peso. L’intervallo è più stretto con più giorni e pesate regolari.
          </p>
          {age !== null && age < ADULT_AGE ? (
            <p className="text-footnote">Sotto i 18 anni Yumbrosia non propone obiettivi: parlane con un medico o un dietista.</p>
          ) : (
            <Button variant="secondary" onClick={() => setProposing(true)} disabled={!profile || bmr === null}>
              Vedi una proposta di obiettivi
            </Button>
          )}
        </>
      )}
      {proposing && result.status === 'ok' && profile && bmr !== null && latestWeight !== null && age !== null ? (
        <ProposalSheet
          estimate={result.tdee}
          weightKg={latestWeight}
          bmr={bmr}
          age={age}
          current={targetsForDate(plans, today)}
          hasWeekdays={Object.keys(planForDate(plans, today)?.weekdays ?? {}).length > 0}
          profile={profile}
          today={today}
          onClose={() => setProposing(false)}
        />
      ) : null}
    </section>
  );
}

function ProposalSheet({
  estimate,
  weightKg,
  bmr,
  age,
  current,
  hasWeekdays,
  profile,
  today,
  onClose,
}: {
  estimate: number;
  weightKg: number;
  bmr: number;
  age: number;
  current: ReturnType<typeof targetsForDate>;
  hasWeekdays: boolean;
  profile: NonNullable<ReturnType<typeof useProfile>>;
  today: LocalDate;
  onClose: () => void;
}) {
  const p = proposeFromEstimate({ tdee: estimate, weightKg, bmr, direction: profile.direction });
  const rows: [string, number | null, number][] = [
    ['Calorie', current?.kcal ?? null, p.kcal],
    ['Proteine (g)', current?.protein ?? null, p.protein],
    ['Carboidrati (g)', current?.carbs ?? null, p.carbs],
    ['Grassi (g)', current?.fat ?? null, p.fat],
  ];
  const apply = async () => {
    await saveGoalPlan({
      startDate: today,
      targets: {
        kcal: p.kcal,
        protein: p.protein,
        carbs: p.carbs,
        fat: p.fat,
        fiber: current?.fiber ?? FIBER_AI_G,
        waterMl: current?.waterMl ?? WATER_AI_ML[profile.sex],
      },
      weekdays: {},
      origin: 'adattivo',
      calc: { bmr, tdee: estimate, weightKg, heightCm: profile.heightCm, age, sex: profile.sex, activity: profile.activity, direction: profile.direction },
    });
    showToast('Obiettivi aggiornati da oggi: i giorni passati restano com’erano');
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Proposta di obiettivi"
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" block onClick={onClose}>
            Non ora
          </Button>
          <Button block onClick={() => void apply()}>
            Applica da oggi
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-subhead">
        <p>
          Partendo dal fabbisogno stimato ({formatNumber(estimate)} kcal) e dal tuo obiettivo, ecco una proposta. Cambia solo
          se tocchi “Applica da oggi”.
        </p>
        <table className="w-full tabular">
          <thead className="text-footnote text-text-2">
            <tr>
              <th scope="col" className="py-1 text-left font-normal">
                {' '}
              </th>
              <th scope="col" className="py-1 text-right font-normal">
                Attuali
              </th>
              <th scope="col" className="py-1 text-right font-normal">
                Proposti
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-separator">
            {rows.map(([label, a, b]) => (
              <tr key={label}>
                <th scope="row" className="py-1.5 text-left font-normal">
                  {label}
                </th>
                <td className="py-1.5 text-right">{num(a)}</td>
                <td className="py-1.5 text-right font-semibold">{num(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-footnote text-text-2">
          Variazione attesa: circa {p.weeklyChangeKg > 0 ? '+' : ''}
          {formatNumber(p.weeklyChangeKg, 2)} kg a settimana (stima). Mai sotto il metabolismo basale ({formatNumber(bmr)} kcal) né oltre
          l’1% di calo settimanale.
          {p.clampedToBmr ? ' Le calorie sono state alzate fino al metabolismo basale.' : ''}
          {hasWeekdays ? ' I valori diversi per giorno della settimana non vengono riportati: puoi reimpostarli in Obiettivi.' : ''}
        </p>
      </div>
    </Sheet>
  );
}
