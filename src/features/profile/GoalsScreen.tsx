import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useGoalPlans, useProfile, useWeights } from '../../data/hooks';
import { deleteGoalPlan, saveGoalPlan } from '../../data/profile';
import type { Profile } from '../../data/types';
import { compareLocalDates, formatLongDate, isLocalDate, todayLocal, type LocalDate } from '../../domain/dates';
import { ACTIVITY_LEVELS, ageOn, bmrFormulaText, bmrMifflin, manualGoalWarnings, proposeGoals } from '../../domain/energy';
import { formatNumber } from '../../domain/format';
import { planForDate, WEEKDAY_LABELS, type GoalPlan, type WeekdayTargets } from '../../domain/goals';
import { useToday } from '../../services/clock';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { NumberField, TextField } from '../../ui/fields';
import { Screen } from '../../ui/Screen';
import { showToast } from '../../ui/toast';
import { AdultsNotice, draftFromTargets, Notice, TargetsFields, targetsFromDraft, type TargetsDraft } from './forms';

const ORIGIN_LABEL: Record<GoalPlan['origin'], string> = { calcolato: 'calcolati', manuale: 'impostati a mano', adattivo: 'dalla stima adattiva' };

function WeekdayEditor({ value, onChange }: { value: GoalPlan['weekdays']; onChange: (v: GoalPlan['weekdays']) => void }) {
  return (
    <details className="rounded-2xl bg-surface p-4" open={Object.keys(value).length > 0}>
      <summary className="min-h-11 cursor-pointer content-center font-medium">Valori diversi per giorno della settimana</summary>
      <p className="mb-3 text-footnote text-text-2">Lascia vuoto per usare i valori generali. Es. più calorie nel fine settimana.</p>
      <div className="flex flex-col gap-3">
        {WEEKDAY_LABELS.map((label, i) => {
          const day: WeekdayTargets = value[i] ?? {};
          const set = (key: keyof WeekdayTargets) => (v: number | null) => {
            const { [key]: _removed, ...rest } = day;
            const next: WeekdayTargets = v === null ? rest : { ...rest, [key]: v };
            const others = Object.fromEntries(Object.entries(value).filter(([k]) => Number(k) !== i)) as GoalPlan['weekdays'];
            onChange(Object.keys(next).length === 0 ? others : { ...others, [i]: next });
          };
          return (
            <fieldset key={label} className="grid grid-cols-[5.5rem_1fr_1fr_1fr_1fr] items-center gap-1.5">
              <legend className="contents">
                <span className="text-subhead">{label.slice(0, 3)}</span>
              </legend>
              <NumberField compact label={`${label}: calorie`} value={day.kcal ?? null} onChange={set('kcal')} placeholder="kcal" decimals={0} />
              <NumberField compact label={`${label}: proteine`} value={day.protein ?? null} onChange={set('protein')} placeholder="P" decimals={0} />
              <NumberField compact label={`${label}: carboidrati`} value={day.carbs ?? null} onChange={set('carbs')} placeholder="C" decimals={0} />
              <NumberField compact label={`${label}: grassi`} value={day.fat ?? null} onChange={set('fat')} placeholder="G" decimals={0} />
            </fieldset>
          );
        })}
      </div>
    </details>
  );
}

function Editor({ profile, plans, latestWeight }: { profile: Profile | null; plans: GoalPlan[]; latestWeight: { kg: number; date: LocalDate } | null }) {
  const today = todayLocal();
  const current = planForDate(plans, today);
  const [startDate, setStartDate] = useState<string>(today);
  const [draft, setDraft] = useState<TargetsDraft>(draftFromTargets(current?.targets));
  const [weekdays, setWeekdays] = useState<GoalPlan['weekdays']>(current?.weekdays ?? {});
  const [origin, setOrigin] = useState<GoalPlan['origin']>('manuale');
  const [dirty, setDirty] = useState(false);
  useEditingGuard(dirty);

  const validDate = isLocalDate(startDate);
  const age = profile && validDate ? ageOn(profile.birthDate, startDate) : null;
  // Peso più recente registrato in Progressi, altrimenti quello del profilo.
  const weightKg = latestWeight?.kg ?? profile?.weightKg ?? null;
  const body = profile && age !== null && weightKg !== null ? { weightKg, heightCm: profile.heightCm, age, sex: profile.sex } : null;
  const proposal = profile && body ? proposeGoals({ ...body, activity: profile.activity, direction: profile.direction }) : null;
  const bmr = body ? bmrMifflin(body) : null;
  const targets = targetsFromDraft(draft);
  const warnings = targets ? manualGoalWarnings(targets.kcal, bmr) : [];

  const update = (d: TargetsDraft) => {
    setDraft(d);
    setOrigin('manuale');
    setDirty(true);
  };

  const save = async () => {
    if (!targets || !validDate) return;
    const input: Omit<GoalPlan, 'id' | 'createdAt'> = { startDate, targets, weekdays, origin };
    if (origin === 'calcolato' && proposal && profile && age !== null) {
      input.calc = {
        bmr: proposal.bmr,
        tdee: proposal.tdee,
        weightKg: body?.weightKg ?? profile.weightKg,
        heightCm: profile.heightCm,
        age,
        sex: profile.sex,
        activity: profile.activity,
        direction: profile.direction,
      };
    }
    await saveGoalPlan(input);
    setDirty(false);
    showToast(startDate === today ? 'Obiettivi aggiornati da oggi' : `Obiettivi salvati dal ${formatLongDate(startDate)}`);
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="rounded-2xl bg-surface p-4">
        <TextField
          label="Validi dal"
          type="date"
          value={startDate}
          onChange={(v) => {
            setStartDate(v);
            setDirty(true);
          }}
        />
        <p className="mt-1.5 text-footnote text-text-2">I giorni precedenti mantengono gli obiettivi che avevano.</p>
      </div>

      {profile && body && bmr !== null ? (
        <section className="rounded-2xl bg-surface p-4 text-subhead">
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
            <dt className="text-text-2">Metabolismo basale</dt>
            <dd className="text-right font-medium tabular">{formatNumber(bmr)} kcal</dd>
            {proposal ? (
              <>
                <dt className="text-text-2">Fabbisogno stimato ({ACTIVITY_LEVELS[profile.activity].label.toLowerCase()})</dt>
                <dd className="text-right font-medium tabular">{formatNumber(proposal.tdee)} kcal</dd>
              </>
            ) : null}
          </dl>
          <p className="mt-2 text-footnote text-text-2">
            Mifflin-St Jeor: {bmrFormulaText(body, (n) => formatNumber(n, 1))}.{' '}
            {latestWeight ? `Peso della pesata del ${formatLongDate(latestWeight.date)}` : 'Peso del profilo'}, età al {formatLongDate(startDate as LocalDate)}.
          </p>
          {proposal ? (
            <Button
              variant="secondary"
              className="mt-3"
              onClick={() => {
                setDraft(draftFromTargets(proposal));
                setOrigin('calcolato');
                setDirty(true);
              }}
            >
              Ricalcola dal profilo
            </Button>
          ) : null}
        </section>
      ) : null}
      {age !== null && age < 18 ? <AdultsNotice age={age} /> : null}

      <div className="rounded-2xl bg-surface p-4">
        <TargetsFields draft={draft} onChange={update} weightKg={profile?.weightKg ?? null} />
      </div>
      {warnings.map((w) => (
        <Notice key={w} tone="warning">
          {w}
        </Notice>
      ))}

      <WeekdayEditor
        value={weekdays}
        onChange={(v) => {
          setWeekdays(v);
          setDirty(true);
        }}
      />

      <Button type="submit" block disabled={!targets || !validDate}>
        Salva obiettivi
      </Button>
    </form>
  );
}

export function GoalsScreen() {
  const profile = useProfile();
  const weights = useWeights();
  const plans = useGoalPlans();
  const today = useToday();
  if (profile === undefined || plans === undefined || weights === undefined) return null;
  const latest = weights[weights.length - 1];
  const current = planForDate(plans, today);
  const history = [...plans].sort((a, b) => compareLocalDates(b.startDate, a.startDate));

  return (
    <Screen title="Obiettivi" leading={<BackLink href="/profilo" label="Profilo" />}>
      {current ? (
        <p className="-mt-3 text-subhead text-text-2">
          In vigore dal {formatLongDate(current.startDate)}, {ORIGIN_LABEL[current.origin]}.
        </p>
      ) : (
        <p className="-mt-3 text-subhead text-text-2">Nessun obiettivo impostato.</p>
      )}
      <Editor key={current?.id ?? 'nessuno'} profile={profile} plans={plans} latestWeight={latest ? { kg: latest.kg, date: latest.date } : null} />

      {history.length > 0 ? (
        <section>
          <h2 className="mb-1.5 px-4 text-footnote font-medium text-text-2 uppercase">Storico</h2>
          <ul className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">
            {history.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 pr-1 pl-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">Dal {formatLongDate(p.startDate)}</p>
                  <p className="text-footnote text-text-2 tabular">
                    {formatNumber(p.targets.kcal)} kcal · P {formatNumber(p.targets.protein)} · C {formatNumber(p.targets.carbs)} · G{' '}
                    {formatNumber(p.targets.fat)} g{Object.keys(p.weekdays).length > 0 ? ' · con giorni diversi' : ''}
                  </p>
                </div>
                {history.length > 1 ? (
                  <Button
                    variant="plain"
                    aria-label={`Elimina obiettivi dal ${formatLongDate(p.startDate)}`}
                    onClick={() => {
                      if (window.confirm('Eliminare questi obiettivi? I giorni interessati useranno quelli precedenti.')) void deleteGoalPlan(p.id);
                    }}
                  >
                    <Trash2 className="size-5" aria-hidden="true" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Screen>
  );
}
