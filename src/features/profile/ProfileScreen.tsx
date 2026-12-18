import { HardDrive, Info, ShieldCheck, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatBytes } from '../../domain/format';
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
  return (
    <Screen title="Profilo">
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
        <Row icon={<ShieldCheck className="size-5" />} label="Privacy" detail="Dove stanno i tuoi dati" href="/profilo/privacy" />
      </Section>

      <Section title="Informazioni">
        <Row icon={<Info className="size-5" />} label="Versione" value={`${__APP_VERSION__} (${__APP_BUILD__})`} />
      </Section>
    </Screen>
  );
}
