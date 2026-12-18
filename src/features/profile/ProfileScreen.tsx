import { BookText, DatabaseBackup, HardDrive, Info, Scale, ShieldCheck, Smartphone, Target, User, UtensilsCrossed, Utensils } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGoalPlans, useProfile, useWeightGoal } from '../../data/hooks';
import { formatLongDate, todayLocal } from '../../domain/dates';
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

export function ProfileScreen() {
  const installed = isStandalone();
  const profile = useProfile();
  const plans = useGoalPlans();
  const weightGoal = useWeightGoal();
  const targets = plans ? targetsForDate(plans, todayLocal()) : null;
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
        <Row icon={<BookText className="size-5" />} label="Fonti dei dati" detail="Banca dati svizzera dei valori nutritivi" href="/profilo/fonti" />
      </Section>

      <Section title="Informazioni">
        <Row icon={<Info className="size-5" />} label="Versione" value={`${__APP_VERSION__} (${__APP_BUILD__})`} />
      </Section>
    </Screen>
  );
}
