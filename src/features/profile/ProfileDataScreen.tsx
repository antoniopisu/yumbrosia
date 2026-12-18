import { useState } from 'react';
import { Link } from 'wouter';
import { useProfile } from '../../data/hooks';
import { saveProfile } from '../../data/profile';
import type { Profile } from '../../data/types';
import type { LocalDate } from '../../domain/dates';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';
import { showToast } from '../../ui/toast';
import { ActivityField, AdultsNotice, BodyFields, bodyComplete, DirectionField, draftAge, type ProfileDraft } from './forms';

function Editor({ profile }: { profile: Profile }) {
  const [draft, setDraft] = useState<ProfileDraft>({ ...profile });
  const [dirty, setDirty] = useState(false);
  useEditingGuard(dirty);
  const change = (d: ProfileDraft) => {
    setDraft(d);
    setDirty(true);
  };
  const valid = bodyComplete(draft) && draft.activity !== null && draft.direction !== null && draft.sex !== null;

  const save = async () => {
    if (!valid || !draft.sex || !draft.activity || !draft.direction) return;
    await saveProfile({
      birthDate: draft.birthDate as LocalDate,
      sex: draft.sex,
      heightCm: draft.heightCm ?? profile.heightCm,
      weightKg: draft.weightKg ?? profile.weightKg,
      activity: draft.activity,
      direction: draft.direction,
    });
    setDirty(false);
    showToast('Profilo aggiornato');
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
        <BodyFields draft={draft} onChange={change} />
      </div>
      <div className="rounded-2xl bg-surface p-4">
        <ActivityField value={draft.activity} onChange={(activity) => change({ ...draft, activity })} />
      </div>
      <div className="rounded-2xl bg-surface p-4">
        <DirectionField value={draft.direction} onChange={(direction) => change({ ...draft, direction })} />
      </div>
      <AdultsNotice age={draftAge(draft)} />
      <p className="text-footnote text-text-2">
        Cambiare il profilo non modifica gli obiettivi già impostati: per ricalcolarli vai su{' '}
        <Link href="/profilo/obiettivi" className="text-accent underline">
          Obiettivi
        </Link>
        .
      </p>
      <Button type="submit" block disabled={!valid || !dirty}>
        Salva
      </Button>
    </form>
  );
}

export function ProfileDataScreen() {
  const profile = useProfile();
  if (!profile) return null;
  return (
    <Screen title="Dati personali" leading={<BackLink href="/profilo" label="Profilo" />}>
      <Editor profile={profile} />
    </Screen>
  );
}
