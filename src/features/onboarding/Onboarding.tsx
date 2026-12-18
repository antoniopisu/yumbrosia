import { useMemo, useState } from 'react';
import { completeOnboarding, saveProfile } from '../../data/profile';
import { todayLocal, type LocalDate } from '../../domain/dates';
import { ACTIVITY_LEVELS, bmrFormulaText, proposeGoals } from '../../domain/energy';
import { formatNumber } from '../../domain/format';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { Button } from '../../ui/Button';
import {
  ActivityField,
  AdultsNotice,
  BodyFields,
  bodyComplete,
  DirectionField,
  draftAge,
  draftFromTargets,
  Notice,
  TargetsFields,
  targetsFromDraft,
  type ProfileDraft,
  type TargetsDraft,
} from '../profile/forms';

const STEPS = ['Benvenuto', 'Dati', 'Attività', 'Obiettivo', 'Riepilogo'] as const;

/** Primo avvio: profilo e obiettivi iniziali. */
export function Onboarding() {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ProfileDraft>({ birthDate: '', sex: null, heightCm: null, weightKg: null, activity: null, direction: null });
  const [targets, setTargets] = useState<TargetsDraft | null>(null);
  const [saving, setSaving] = useState(false);
  useEditingGuard(true);

  const today = todayLocal();
  const age = draftAge(draft, today);
  const proposal = useMemo(() => {
    if (!bodyComplete(draft) || !draft.activity || !draft.direction || age === null || draft.sex === null) return null;
    return proposeGoals({
      weightKg: draft.weightKg ?? 0,
      heightCm: draft.heightCm ?? 0,
      age,
      sex: draft.sex,
      activity: draft.activity,
      direction: draft.direction,
    });
  }, [draft, age]);

  const canNext = step === 0 || (step === 1 && bodyComplete(draft)) || (step === 2 && draft.activity !== null) || (step === 3 && draft.direction !== null);

  const goNext = () => {
    if (step === 3) setTargets(draftFromTargets(proposal));
    setStep((s) => s + 1);
  };

  const finish = async (withGoals: boolean) => {
    if (!bodyComplete(draft) || !draft.sex || !draft.activity || !draft.direction || age === null) return;
    setSaving(true);
    const profile = {
      birthDate: draft.birthDate as LocalDate,
      sex: draft.sex,
      heightCm: draft.heightCm ?? 0,
      weightKg: draft.weightKg ?? 0,
      activity: draft.activity,
      direction: draft.direction,
    };
    const goalTargets = targets ? targetsFromDraft(targets) : null;
    try {
      if (withGoals && goalTargets) {
        const manual =
          !proposal ||
          (['kcal', 'protein', 'carbs', 'fat'] as const).some((k) => goalTargets[k] !== proposal[k]);
        await completeOnboarding(profile, {
          startDate: today,
          targets: goalTargets,
          weekdays: {},
          origin: manual ? 'manuale' : 'calcolato',
          ...(proposal
            ? {
                calc: {
                  bmr: proposal.bmr,
                  tdee: proposal.tdee,
                  weightKg: profile.weightKg,
                  heightCm: profile.heightCm,
                  age,
                  sex: profile.sex,
                  activity: profile.activity,
                  direction: profile.direction,
                },
              }
            : {}),
        });
      } else {
        await saveProfile(profile);
      }
    } finally {
      setSaving(false);
    }
  };

  const goalTargets = targets ? targetsFromDraft(targets) : null;
  const belowBmr = proposal && goalTargets && goalTargets.kcal < proposal.bmr;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <header>
        <p className="text-footnote font-medium text-text-2 uppercase">
          Passo {step + 1} di {STEPS.length}
        </p>
        <h1 className="text-large-title font-bold tracking-tight">
          {step === 0 ? 'Ciao!' : step === 1 ? 'Un po’ di te' : step === 2 ? 'Quanto ti muovi' : step === 3 ? 'Cosa vuoi ottenere' : 'I tuoi obiettivi'}
        </h1>
        <div className="mt-3 flex gap-1" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-accent' : 'bg-surface-2'}`} />
          ))}
        </div>
      </header>

      <div className="flex flex-col gap-4">
        {step === 0 ? (
          <>
            <p>
              Yumbrosia stima il tuo fabbisogno con la formula di Mifflin-St Jeor e ti propone degli obiettivi che puoi
              cambiare quando vuoi.
            </p>
            <p className="text-text-2">I dati restano solo su questo iPhone.</p>
            <AdultsNotice age={null} />
          </>
        ) : null}
        {step === 1 ? <BodyFields draft={draft} onChange={setDraft} /> : null}
        {step === 2 ? <ActivityField value={draft.activity} onChange={(activity) => setDraft({ ...draft, activity })} /> : null}
        {step === 3 ? <DirectionField value={draft.direction} onChange={(direction) => setDraft({ ...draft, direction })} /> : null}
        {step === 4 && targets ? (
          <>
            {proposal && draft.sex && draft.activity && age !== null ? (
              <section className="rounded-2xl bg-surface p-4 text-subhead">
                <h2 className="font-semibold">Come l’abbiamo calcolato</h2>
                <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
                  <dt className="text-text-2">Metabolismo basale</dt>
                  <dd className="text-right font-medium tabular">{formatNumber(proposal.bmr)} kcal</dd>
                  <dt className="text-text-2">Fabbisogno stimato</dt>
                  <dd className="text-right font-medium tabular">{formatNumber(proposal.tdee)} kcal</dd>
                </dl>
                <p className="mt-2 text-footnote text-text-2">
                  Mifflin-St Jeor: {bmrFormulaText({ weightKg: draft.weightKg ?? 0, heightCm: draft.heightCm ?? 0, age, sex: draft.sex }, (n) => formatNumber(n, 1))} ={' '}
                  {formatNumber(proposal.bmr)} kcal, × {formatNumber(ACTIVITY_LEVELS[draft.activity].factor, 3)} per l’attività.
                  {proposal.weeklyChangeKg !== 0
                    ? ` Variazione attesa: circa ${formatNumber(proposal.weeklyChangeKg, 2)} kg a settimana (stima).`
                    : ''}
                  {' '}Macro: grassi 30% e carboidrati 50% delle calorie (intervalli EFSA), proteine almeno 0,83 g/kg.
                </p>
                {proposal.clampedToBmr ? (
                  <p className="mt-2 text-footnote text-accent-on-soft">
                    Le calorie sono state alzate fino al metabolismo basale: Yumbrosia non propone obiettivi più bassi.
                  </p>
                ) : null}
              </section>
            ) : (
              <AdultsNotice age={age} />
            )}
            <TargetsFields draft={targets} onChange={setTargets} weightKg={draft.weightKg} />
            {belowBmr ? <Notice tone="warning">Questo obiettivo è sotto il metabolismo basale stimato. Valutalo con un professionista.</Notice> : null}
          </>
        ) : null}
      </div>

      <div className="mt-auto flex flex-col gap-2 pt-2">
        {step < 4 ? (
          <Button block disabled={!canNext} onClick={goNext}>
            {step === 0 ? 'Iniziamo' : 'Avanti'}
          </Button>
        ) : (
          <>
            <Button block disabled={!goalTargets || saving} onClick={() => void finish(true)}>
              Salva e inizia
            </Button>
            {!proposal ? (
              <Button variant="plain" block disabled={saving} onClick={() => void finish(false)}>
                Imposta gli obiettivi più tardi
              </Button>
            ) : null}
          </>
        )}
        {step > 0 ? (
          <Button variant="plain" block onClick={() => setStep((s) => s - 1)}>
            Indietro
          </Button>
        ) : null}
      </div>
    </main>
  );
}
