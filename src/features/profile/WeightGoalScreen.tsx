import { useState } from 'react';
import { useProfile, useWeightGoal, useWeights } from '../../data/hooks';
import { deleteWeightGoal, saveWeightGoal } from '../../data/profile';
import type { Profile, WeightGoal } from '../../data/types';
import { addDays, formatLongDate, isLocalDate, todayLocal } from '../../domain/dates';
import { earliestSafeTargetDate, planWeightGoal } from '../../domain/energy';
import { formatNumber } from '../../domain/format';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { NumberField, TextField } from '../../ui/fields';
import { Screen } from '../../ui/Screen';
import { showToast } from '../../ui/toast';
import { Notice } from './forms';

function Editor({ profile, existing, latestKg }: { profile: Profile | null; existing: WeightGoal | null; latestKg: number | null }) {
  const today = todayLocal();
  const [startWeight, setStartWeight] = useState<number | null>(existing?.startWeightKg ?? latestKg ?? profile?.weightKg ?? null);
  const [targetWeight, setTargetWeight] = useState<number | null>(existing?.targetWeightKg ?? null);
  const [targetDate, setTargetDate] = useState<string>(existing?.targetDate ?? addDays(today, 12 * 7));
  const [dirty, setDirty] = useState(false);
  useEditingGuard(dirty);
  const startDate = existing?.startDate ?? today;

  const plan =
    startWeight !== null && targetWeight !== null && isLocalDate(targetDate)
      ? planWeightGoal({ startDate, startWeightKg: startWeight, targetWeightKg: targetWeight, targetDate }, addDays)
      : null;
  const safeDate = startWeight !== null && targetWeight !== null ? earliestSafeTargetDate(startDate, startWeight, targetWeight, addDays) : null;
  const mark = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setDirty(true);
  };

  const save = async () => {
    if (!plan || startWeight === null || targetWeight === null || !isLocalDate(targetDate)) return;
    await saveWeightGoal({ startDate, startWeightKg: startWeight, targetWeightKg: targetWeight, targetDate }, existing?.id);
    setDirty(false);
    showToast('Obiettivo di peso salvato');
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Peso di partenza" value={startWeight} onChange={mark(setStartWeight)} suffix="kg" min={25} max={350} required />
          <NumberField label="Peso obiettivo" value={targetWeight} onChange={mark(setTargetWeight)} suffix="kg" min={25} max={350} required />
        </div>
        <TextField label="Entro il" type="date" value={targetDate} min={addDays(startDate, 7)} onChange={mark(setTargetDate)} />
      </div>

      {plan ? (
        <section className="rounded-2xl bg-surface p-4 text-subhead" aria-label="Proiezione">
          <p>
            Circa <strong className="tabular">{formatNumber(Math.abs(plan.weeklyChangeKg), 2)} kg</strong> a settimana (
            {formatNumber(Math.abs(plan.weeklyPercent * 100), 1)}% del peso), per {formatNumber(plan.weeks, 0)} settimane.
          </p>
          <p className="mt-1 text-text-2">
            Servirebbe una differenza di circa {formatNumber(Math.abs(plan.dailyKcalDelta))} kcal al giorno rispetto al fabbisogno
            {plan.dailyKcalDelta < 0 ? ' (in meno)' : plan.dailyKcalDelta > 0 ? ' (in più)' : ''}.
          </p>
          <h3 className="mt-3 font-semibold">Traguardi intermedi</h3>
          <ol className="mt-1 divide-y divide-separator">
            {plan.milestones.map((m) => (
              <li key={m.date} className="flex justify-between py-1.5">
                <span>{formatLongDate(m.date)}</span>
                <span className="font-medium tabular">{formatNumber(m.weightKg, 1)} kg</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-footnote text-text-2">
            È una stima lineare (circa 7.700 kcal per kg): il peso reale oscilla di giorno in giorno.
          </p>
        </section>
      ) : null}

      {plan?.tooFast && safeDate ? (
        <Notice tone="warning">
          Un calo così supera l’1% del peso a settimana. Una data più prudente è il {formatLongDate(safeDate)}.{' '}
          <Button variant="plain" className="!min-h-0 !px-0 underline" onClick={() => mark(setTargetDate)(safeDate)}>
            Usa questa data
          </Button>
        </Notice>
      ) : null}

      <div className="flex gap-2">
        {existing ? (
          <Button
            variant="secondary"
            onClick={() => {
              if (window.confirm('Eliminare l’obiettivo di peso?')) void deleteWeightGoal(existing.id);
            }}
          >
            Elimina
          </Button>
        ) : null}
        <Button type="submit" block disabled={!plan || !dirty}>
          Salva
        </Button>
      </div>
    </form>
  );
}

export function WeightGoalScreen() {
  const profile = useProfile();
  const goal = useWeightGoal();
  const weights = useWeights();
  if (profile === undefined || goal === undefined) return null;
  return (
    <Screen title="Obiettivo di peso" leading={<BackLink href="/profilo" label="Profilo" />}>
      <Editor key={goal?.id ?? 'nuovo'} profile={profile} existing={goal} latestKg={weights?.[weights.length - 1]?.kg ?? null} />
    </Screen>
  );
}
