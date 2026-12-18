import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { LocalDate } from '../../domain/dates';
import { isLocalDate, todayLocal } from '../../domain/dates';
import { ACTIVITY_LEVELS, ADULT_AGE, ageOn, DIRECTION_LABEL, macrosFor, type ActivityLevel, type GoalDirection, type Sex } from '../../domain/energy';
import { formatNumber } from '../../domain/format';
import type { GoalTargets } from '../../domain/goals';
import { Button } from '../../ui/Button';
import { Choice, NumberField, TextField } from '../../ui/fields';

export interface ProfileDraft {
  birthDate: string;
  sex: Sex | null;
  heightCm: number | null;
  weightKg: number | null;
  activity: ActivityLevel | null;
  direction: GoalDirection | null;
}

export function draftAge(draft: ProfileDraft, on: LocalDate = todayLocal()): number | null {
  return isLocalDate(draft.birthDate) ? ageOn(draft.birthDate, on) : null;
}

export function bodyComplete(d: ProfileDraft): boolean {
  const age = draftAge(d);
  return (
    age !== null &&
    age >= 0 &&
    age < 120 &&
    d.sex !== null &&
    d.heightCm !== null &&
    d.heightCm >= 100 &&
    d.heightCm <= 250 &&
    d.weightKg !== null &&
    d.weightKg >= 25 &&
    d.weightKg <= 350
  );
}

export function BodyFields({ draft, onChange }: { draft: ProfileDraft; onChange: (d: ProfileDraft) => void }) {
  const age = draftAge(draft);
  return (
    <div className="flex flex-col gap-4">
      <TextField label="Data di nascita" type="date" value={draft.birthDate} max={todayLocal()} onChange={(birthDate) => onChange({ ...draft, birthDate })} required />
      {age !== null ? <p className="-mt-2 text-footnote text-text-2">{age} anni</p> : null}
      <Choice<Sex>
        label="Sesso usato per la formula"
        value={draft.sex}
        onChange={(sex) => onChange({ ...draft, sex })}
        options={[
          { value: 'femminile', label: 'Femminile' },
          { value: 'maschile', label: 'Maschile' },
        ]}
      />
      <p className="-mt-2 text-footnote text-text-2">La formula del metabolismo basale ha due varianti: scegli quella più adatta a te.</p>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Altezza" value={draft.heightCm} onChange={(heightCm) => onChange({ ...draft, heightCm })} suffix="cm" min={100} max={250} required />
        <NumberField label="Peso" value={draft.weightKg} onChange={(weightKg) => onChange({ ...draft, weightKg })} suffix="kg" min={25} max={350} required />
      </div>
    </div>
  );
}

export function ActivityField({ value, onChange }: { value: ActivityLevel | null; onChange: (a: ActivityLevel) => void }) {
  return (
    <Choice<ActivityLevel>
      label="Livello di attività"
      variant="list"
      value={value}
      onChange={onChange}
      options={(Object.keys(ACTIVITY_LEVELS) as ActivityLevel[]).map((k) => ({
        value: k,
        label: `${ACTIVITY_LEVELS[k].label} (× ${formatNumber(ACTIVITY_LEVELS[k].factor, 3)})`,
        description: ACTIVITY_LEVELS[k].description,
      }))}
    />
  );
}

export function DirectionField({ value, onChange }: { value: GoalDirection | null; onChange: (d: GoalDirection) => void }) {
  return (
    <Choice<GoalDirection>
      label="Obiettivo"
      variant="list"
      value={value}
      onChange={onChange}
      options={[
        { value: 'perdere', label: DIRECTION_LABEL.perdere, description: 'Calo moderato, circa 0,5% del peso a settimana' },
        { value: 'mantenere', label: DIRECTION_LABEL.mantenere, description: 'Calorie pari al fabbisogno stimato' },
        { value: 'aumentare', label: DIRECTION_LABEL.aumentare, description: 'Aumento lento, circa 0,25% del peso a settimana' },
      ]}
    />
  );
}

export interface TargetsDraft {
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
  waterMl: number | null;
}

export function draftFromTargets(t: GoalTargets | null | undefined): TargetsDraft {
  return t
    ? { kcal: t.kcal, protein: t.protein, carbs: t.carbs, fat: t.fat, fiber: t.fiber, waterMl: t.waterMl }
    : { kcal: null, protein: null, carbs: null, fat: null, fiber: null, waterMl: null };
}

export function targetsFromDraft(d: TargetsDraft): GoalTargets | null {
  if (d.kcal === null || d.protein === null || d.carbs === null || d.fat === null) return null;
  if ([d.kcal, d.protein, d.carbs, d.fat].some((v) => v < 0) || d.kcal <= 0) return null;
  return { kcal: d.kcal, protein: d.protein, carbs: d.carbs, fat: d.fat, fiber: d.fiber, waterMl: d.waterMl };
}

/** Campi degli obiettivi, con ridistribuzione dei macro a partire dalle calorie. */
export function TargetsFields({ draft, onChange, weightKg }: { draft: TargetsDraft; onChange: (d: TargetsDraft) => void; weightKg: number | null }) {
  const set = (key: keyof TargetsDraft) => (value: number | null) => onChange({ ...draft, [key]: value });
  const macroKcal = draft.protein !== null && draft.carbs !== null && draft.fat !== null ? draft.protein * 4 + draft.carbs * 4 + draft.fat * 9 : null;
  return (
    <div className="flex flex-col gap-3">
      <NumberField label="Calorie" value={draft.kcal} onChange={set('kcal')} suffix="kcal" min={0} decimals={0} required />
      <div className="grid grid-cols-3 gap-2">
        <NumberField label="Proteine" value={draft.protein} onChange={set('protein')} suffix="g" min={0} decimals={0} required />
        <NumberField label="Carboidrati" value={draft.carbs} onChange={set('carbs')} suffix="g" min={0} decimals={0} required />
        <NumberField label="Grassi" value={draft.fat} onChange={set('fat')} suffix="g" min={0} decimals={0} required />
      </div>
      {macroKcal !== null && draft.kcal !== null ? (
        <p className="text-footnote text-text-2">
          I macronutrienti valgono circa {formatNumber(macroKcal)} kcal.{' '}
          {weightKg !== null ? (
            <Button
              variant="plain"
              className="!min-h-0 !px-0 align-baseline underline"
              onClick={() => {
                if (draft.kcal === null) return;
                const m = macrosFor(draft.kcal, weightKg);
                onChange({ ...draft, protein: m.protein, carbs: m.carbs, fat: m.fat });
              }}
            >
              Ridistribuisci dalle calorie
            </Button>
          ) : null}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Fibre" value={draft.fiber} onChange={set('fiber')} suffix="g" min={0} decimals={0} />
        <NumberField label="Acqua" value={draft.waterMl} onChange={set('waterMl')} suffix="ml" min={0} decimals={0} />
      </div>
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warning'; children: ReactNode }) {
  return (
    <div
      className={`flex gap-2.5 rounded-xl p-3.5 text-subhead ${tone === 'warning' ? 'bg-accent-soft text-accent-on-soft' : 'bg-surface-2 text-text'}`}
      role={tone === 'warning' ? 'alert' : undefined}
    >
      {tone === 'warning' ? <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> : null}
      <div>{children}</div>
    </div>
  );
}

export function AdultsNotice({ age }: { age: number | null }) {
  if (age !== null && age < ADULT_AGE) {
    return (
      <Notice tone="warning">
        <strong>Le formule di Yumbrosia sono pensate per adulti.</strong> Sotto i 18 anni l’app non propone obiettivi
        calorici: se vuoi impostarli, fallo insieme a un medico o a un dietista.
      </Notice>
    );
  }
  return (
    <Notice>
      Le stime valgono per adulti in salute. In gravidanza, allattamento o in presenza di patologie, chiedi consiglio a un
      medico o a un dietista prima di seguire un obiettivo calorico.
    </Notice>
  );
}
