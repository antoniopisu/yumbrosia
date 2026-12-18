import { Bookmark, BookText, ChefHat, DatabaseBackup, Dumbbell, HardDrive, Info, Scale, ShieldCheck, Smartphone, Target, User, UtensilsCrossed, Utensils } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGoalPlans, useProfile, useSettings, useWeightGoal } from '../../data/hooks';
import { setMeta } from '../../data/meta';
import { formatLongDate } from '../../domain/dates';
import { useToday } from '../../services/clock';
import { DIRECTION_LABEL } from '../../domain/energy';
import { formatBytes, formatNumber } from '../../domain/format';
import { targetsForDate } from '../../domain/goals';
import { isStandalone } from '../../services/install';
import { getPersistStatus, getStorageUsage, requestPersist, type PersistStatus, type StorageUsage } from '../../services/storage';
import { Button } from '../../ui/Button';
import { Row, Section } from '../../ui/Section';
import { Screen } from '../../ui/Screen';

const PERSIST_LABEL: Record<PersistStatus, string> = {
  persistente: 'Attiva',
  'non-persistente': 'Non concessa',
  'non-supportato': 'Non disponibile',
};

function StorageSection() {
  const [status, setStatus] = useState<PersistStatus | null>(null);
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getPersistStatus(), getStorageUsage()]).then(([s, u]) => {
      if (cancelled) return;
      setStatus(s);
      setUsage(u);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const ask = async () => {
    setRequesting(true);
    try {
      setStatus(await requestPersist());
      setUsage(await getStorageUsage());
    } finally {
      setRequesting(false);
    }
  };

  return (
    <Section
      title="Archiviazione"
      footer={
        <>
          Con l’archiviazione persistente il sistema non cancella i dati quando lo spazio scarseggia. Lo spazio indicato
          comprende anche le altre app pubblicate sullo stesso dominio.
          {status === 'non-persistente' ? (
            <span className="mt-2 block">
              <Button variant="secondary" onClick={() => void ask()} disabled={requesting}>
                Richiedi di nuovo
              </Button>
            </span>
          ) : null}
        </>
      }
    >
      <Row
        icon={<HardDrive className="size-5" />}
        label="Archiviazione persistente"
        value={<span role="status">{status ? PERSIST_LABEL[status] : '…'}</span>}
      />
      <Row label="Spazio usato" value={usage ? formatBytes(usage.usage) : '—'} />
    </Section>
  );
}

function ActivityBudgetToggle() {
  const settings = useSettings();
  if (!settings) return null;
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-on-soft" aria-hidden="true">
        <Dumbbell className="size-5" />
      </span>
      <span className="min-w-0 flex-1">Somma le calorie dell’attività all’obiettivo</span>
      <input
        type="checkbox"
        role="switch"
        checked={settings.activityInBudget}
        onChange={(e) => void setMeta('settings', { ...settings, activityInBudget: e.target.checked })}
        className="h-8 w-13 shrink-0 cursor-pointer appearance-none rounded-full bg-separator transition-colors before:block before:size-7 before:translate-x-0.5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-accent checked:before:translate-x-5.5"
      />
    </label>
  );
}

export function ProfileScreen() {
  const installed = isStandalone();
  const profile = useProfile();
  const plans = useGoalPlans();
  const weightGoal = useWeightGoal();
  const today = useToday();
  const targets = plans ? targetsForDate(plans, today) : null;
  return (
    <Screen title="Profilo">
      <Section title="Tu e i tuoi obiettivi">
        <Row
          icon={<User className="size-5" />}
          label="Dati personali"
          detail={profile ? `${formatNumber(profile.weightKg, 1)} kg · ${formatNumber(profile.heightCm)} cm · ${DIRECTION_LABEL[profile.direction].toLowerCase()}` : undefined}
          href="/profilo/dati"
        />
        <Row
          icon={<Target className="size-5" />}
          label="Obiettivi nutrizionali"
          detail={targets ? `${formatNumber(targets.kcal)} kcal · P ${formatNumber(targets.protein)} · C ${formatNumber(targets.carbs)} · G ${formatNumber(targets.fat)} g` : 'Non impostati'}
          href="/profilo/obiettivi"
        />
        <Row
          icon={<Scale className="size-5" />}
          label="Obiettivo di peso"
          detail={weightGoal ? `${formatNumber(weightGoal.targetWeightKg, 1)} kg entro il ${formatLongDate(weightGoal.targetDate)}` : 'Facoltativo'}
          href="/profilo/peso"
        />
      </Section>

      <Section title="Diario">
        <Row icon={<Utensils className="size-5" />} label="Pasti" detail="Nomi, ordine, pasti personalizzati" href="/profilo/pasti" />
        <Row icon={<UtensilsCrossed className="size-5" />} label="Alimenti personali" href="/profilo/alimenti" />
        <Row icon={<ChefHat className="size-5" />} label="Ricette" href="/profilo/ricette" />
        <Row icon={<Bookmark className="size-5" />} label="Pasti salvati" href="/profilo/pasti-salvati" />
      </Section>

      <Section title="Preferenze" footer="Se attivo, le calorie delle attività che registri si aggiungono all’obiettivo del giorno. Se lo segui per perdere peso, molti preferiscono lasciarlo spento.">
        <ActivityBudgetToggle />
      </Section>

      <Section title="Dispositivo">
        <Row
          icon={<Smartphone className="size-5" />}
          label="Installazione"
          value={installed ? 'App installata' : 'Nel browser'}
          href="/profilo/installazione"
        />
      </Section>

      <StorageSection />

      <Section title="Dati">
        <Row icon={<DatabaseBackup className="size-5" />} label="Backup e ripristino" detail="Esporta, importa, cancella" href="/profilo/backup" />
        <Row icon={<ShieldCheck className="size-5" />} label="Privacy" detail="Dove stanno i tuoi dati" href="/profilo/privacy" />
        <Row icon={<BookText className="size-5" />} label="Fonti dei dati" detail="Banca dati svizzera, Open Food Facts" href="/profilo/fonti" />
      </Section>

      <Section title="Informazioni">
        <Row icon={<Info className="size-5" />} label="Versione" value={`${__APP_VERSION__} (${__APP_BUILD__})`} />
      </Section>
    </Screen>
  );
}
