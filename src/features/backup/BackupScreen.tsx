import { useLiveQuery } from 'dexie-react-hooks';
import { FileDown, FileUp, Lock, Share, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { db } from '../../data/db';
import { setMeta } from '../../data/meta';
import {
  applyBackup,
  BackupError,
  backupFileName,
  backupToFileText,
  createBackup,
  currentSummary,
  decryptBackup,
  deleteAllData,
  diaryCsv,
  parseBackupFile,
  summarize,
  type BackupSummary,
  type ImportMode,
  type ImportResult,
} from '../../data/backup/backup';
import { WrongPasswordError } from '../../data/backup/crypto';
import type { Backup, EncryptedBackup } from '../../data/backup/schema';
import type { MetaValues } from '../../data/types';
import { daysAgoLabel } from '../../domain/backupReminder';
import { formatLongDate, todayLocal, toLocalDate } from '../../domain/dates';
import { formatBytes, formatNumber } from '../../domain/format';
import { useEditingGuard } from '../../services/pwa/editingGuard';
import { shareOrDownload } from '../../services/share';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { Choice, TextField } from '../../ui/fields';
import { Screen } from '../../ui/Screen';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/toast';
import { Notice } from '../profile/forms';

function useLastBackup(): MetaValues['lastBackup'] | null | undefined {
  return useLiveQuery(async () => ((await db.meta.get('lastBackup'))?.value as MetaValues['lastBackup'] | undefined) ?? null, []);
}

function PasswordField({ label, value, onChange, autoComplete }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-subhead font-medium">
        {label}
      </label>
      <input
        id={id}
        type="password"
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full appearance-none rounded-xl bg-surface-2 px-3 text-text"
      />
    </div>
  );
}

/** Esportazione in due tocchi: "Prepara" (lavoro lento) e "Salva" (apre subito il foglio di condivisione). */
function ExportCard({
  title,
  description,
  prepare,
  onSaved,
  children,
  canPrepare = true,
}: {
  title: string;
  description: string;
  prepare: () => Promise<File>;
  onSaved?: () => Promise<void>;
  children?: React.ReactNode;
  canPrepare?: boolean;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="text-subhead text-text-2">{description}</p>
      </div>
      {children}
      {file ? (
        <div className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
          <FileDown className="size-6 shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0 flex-1 text-subhead">
            <p className="truncate font-medium">{file.name}</p>
            <p className="text-text-2">{formatBytes(file.size)}</p>
          </div>
          <Button
            onClick={() => {
              void shareOrDownload(file).then(async (outcome) => {
                if (outcome === 'annullato') return;
                await onSaved?.();
                showToast(outcome === 'condiviso' ? 'File pronto: scegli dove salvarlo' : 'File scaricato');
                setFile(null);
              });
            }}
          >
            <Share className="size-5" aria-hidden="true" /> Salva
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          disabled={busy || !canPrepare}
          onClick={() => {
            setBusy(true);
            setError(null);
            prepare()
              .then(setFile)
              .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Errore durante la preparazione'))
              .finally(() => setBusy(false));
          }}
        >
          {busy ? 'Preparazione…' : 'Prepara il file'}
        </Button>
      )}
      {error ? (
        <p className="text-subhead text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function ExportSection() {
  const last = useLastBackup();
  const [protect, setProtect] = useState(false);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  useEditingGuard(password.length > 0);
  const passwordOk = !protect || (password.length >= 8 && password === repeat);

  return (
    <>
      <p className="-mt-3 text-subhead text-text-2">
        {last === undefined
          ? ''
          : last
            ? `Ultimo backup ${daysAgoLabel(last.at, new Date())} (${formatLongDate(toLocalDate(new Date(last.at)))})${last.encrypted ? ', cifrato' : ''}.`
            : 'Non hai ancora fatto un backup su questo dispositivo.'}
      </p>
      <ExportCard
        title="Backup completo"
        description="Profilo, obiettivi, diario, alimenti personali e preferiti in un file JSON. Salvalo in File o su iCloud Drive."
        canPrepare={passwordOk}
        prepare={async () => {
          const text = await backupToFileText(await createBackup(), protect ? password : undefined);
          return new File([text], backupFileName(todayLocal(), protect), { type: 'application/json' });
        }}
        onSaved={async () => {
          await setMeta('lastBackup', { at: new Date().toISOString(), encrypted: protect });
          setPassword('');
          setRepeat('');
        }}
      >
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={protect} onChange={(e) => setProtect(e.target.checked)} className="size-5 accent-[var(--accent)]" />
          <span className="flex items-center gap-1.5">
            <Lock className="size-4 text-accent" aria-hidden="true" /> Proteggi con una password
          </span>
        </label>
        {protect ? (
          <div className="flex flex-col gap-3">
            <PasswordField label="Password (almeno 8 caratteri)" value={password} onChange={setPassword} autoComplete="new-password" />
            <PasswordField label="Ripeti la password" value={repeat} onChange={setRepeat} autoComplete="new-password" />
            {repeat && password !== repeat ? <p className="text-footnote text-danger">Le due password non coincidono.</p> : null}
            <p className="text-footnote text-text-2">
              Cifratura AES-GCM con chiave derivata dalla password (PBKDF2). Se dimentichi la password, il backup non si
              può più aprire: nessuno può recuperarla.
            </p>
          </div>
        ) : null}
      </ExportCard>
      <ExportCard
        title="Diario in CSV"
        description="Tutte le voci del diario, per Numbers o Excel. Contiene solo il diario: per il ripristino usa il backup completo."
        prepare={async () => new File([await diaryCsv()], `yumbrosia-diario-${todayLocal()}.csv`, { type: 'text/csv' })}
      />
    </>
  );
}

function SummaryList({ summary }: { summary: BackupSummary }) {
  const c = summary.counts;
  const rows: [string, string][] = [
    ['Giorni nel diario', summary.days > 0 ? `${formatNumber(summary.days)} (${formatLongDate(summary.firstDate ?? todayLocal())} – ${formatLongDate(summary.lastDate ?? todayLocal())})` : '0'],
    ['Voci del diario', formatNumber(c.diaryEntries)],
    ['Alimenti personali', formatNumber(c.customFoods)],
    ['Obiettivi (storico)', formatNumber(c.goalPlans)],
    ['Profilo', c.profile > 0 ? 'sì' : 'no'],
  ];
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-subhead">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-text-2">{k}</dt>
          <dd className="text-right tabular">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ImportSection() {
  const inputId = useId();
  const [error, setError] = useState<{ message: string; details: string[] } | null>(null);
  const [encrypted, setEncrypted] = useState<EncryptedBackup | null>(null);
  const [password, setPassword] = useState('');
  const [backup, setBackup] = useState<Backup | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ImportResult | null>(null);
  const current = useLiveQuery(() => currentSummary(), []);
  useEditingGuard(encrypted !== null || backup !== null);

  const reset = () => {
    setEncrypted(null);
    setBackup(null);
    setPassword('');
    setError(null);
  };

  const fail = (e: unknown) => {
    if (e instanceof BackupError) setError({ message: e.message, details: e.details });
    else if (e instanceof WrongPasswordError) setError({ message: e.message, details: [] });
    else setError({ message: 'Impossibile leggere il file.', details: [] });
  };

  const onFile = async (file: File | undefined) => {
    reset();
    setDone(null);
    if (!file) return;
    try {
      const parsed = parseBackupFile(await file.text());
      if (parsed.kind === 'encrypted') setEncrypted(parsed.envelope);
      else setBackup(parsed.backup);
    } catch (e) {
      fail(e);
    }
  };

  const unlock = async () => {
    if (!encrypted) return;
    setBusy(true);
    setError(null);
    try {
      setBackup(await decryptBackup(encrypted, password));
      setEncrypted(null);
      setPassword('');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (!backup) return;
    if (mode === 'replace' && !window.confirm('I dati attuali di questo dispositivo verranno sostituiti da quelli del backup. Continuare?')) return;
    setBusy(true);
    try {
      const result = await applyBackup(backup.data, mode);
      setDone(result);
      setBackup(null);
      showToast('Ripristino completato');
    } catch {
      setError({ message: 'Il ripristino non è riuscito: i dati di prima sono rimasti com’erano.', details: [] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
      <div>
        <h2 className="font-semibold">Ripristina da un backup</h2>
        <p className="text-subhead text-text-2">Prima controllo il file e ti mostro cosa contiene: niente cambia finché non confermi.</p>
      </div>
      <label
        htmlFor={inputId}
        className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent-soft px-4 font-semibold text-accent-on-soft has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent"
      >
        <FileUp className="size-5" aria-hidden="true" /> Scegli un file di backup
        <input
          id={inputId}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>

      {error ? (
        <div className="rounded-xl bg-surface-2 p-3 text-subhead" role="alert">
          <p className="font-semibold text-danger">{error.message}</p>
          {error.details.length > 0 ? (
            <ul className="mt-1 list-disc pl-5 text-footnote text-text-2">
              {error.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {encrypted ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void unlock();
          }}
        >
          <p className="flex items-center gap-1.5 text-subhead">
            <Lock className="size-4 text-accent" aria-hidden="true" /> Backup protetto da password.
          </p>
          <PasswordField label="Password del backup" value={password} onChange={setPassword} autoComplete="current-password" />
          <Button type="submit" disabled={!password || busy}>
            {busy ? 'Apertura…' : 'Apri'}
          </Button>
        </form>
      ) : null}

      {backup ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-surface-2 p-3">
            <p className="mb-2 text-subhead font-semibold">
              Nel backup del {formatLongDate(toLocalDate(new Date(backup.exportedAt)))} (versione {backup.appVersion})
            </p>
            <SummaryList summary={summarize(backup.data)} />
          </div>
          {current ? (
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="mb-2 text-subhead font-semibold">Su questo dispositivo, adesso</p>
              <SummaryList summary={current} />
            </div>
          ) : null}
          <Choice<ImportMode>
            label="Come importare"
            variant="list"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'merge', label: 'Unisci', description: 'Aggiunge ciò che manca. Per gli stessi elementi tiene la versione modificata più di recente.' },
              { value: 'replace', label: 'Sostituisci', description: 'Cancella i dati di questo dispositivo e mette quelli del backup.' },
            ]}
          />
          {mode === 'replace' ? (
            <Notice tone="warning">Prima di sostituire, se vuoi conservare i dati attuali, esporta un backup qui sopra.</Notice>
          ) : null}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={reset}>
              Annulla
            </Button>
            <Button block disabled={busy} onClick={() => void restore()}>
              {busy ? 'Ripristino…' : mode === 'merge' ? 'Unisci i dati' : 'Sostituisci i dati'}
            </Button>
          </div>
        </div>
      ) : null}

      {done ? (
        <p className="rounded-xl bg-surface-2 p-3 text-subhead" role="status">
          Fatto: {formatNumber(done.added)} elementi aggiunti, {formatNumber(done.updated)} aggiornati
          {done.kept > 0 ? `, ${formatNumber(done.kept)} già presenti lasciati com’erano` : ''}.
        </p>
      ) : null}
    </section>
  );
}

const CONFIRM_WORD = 'CANCELLA';

function DeleteAllSection() {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => {
    setStep(0);
    setTyped('');
  };
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
      <div>
        <h2 className="font-semibold">Cancella tutti i dati</h2>
        <p className="text-subhead text-text-2">Elimina profilo, obiettivi, diario e alimenti personali da questo dispositivo.</p>
      </div>
      <Button variant="danger" onClick={() => setStep(1)}>
        <Trash2 className="size-5" aria-hidden="true" /> Cancella tutti i dati
      </Button>
      {step > 0 ? (
        <Sheet
          open
          onClose={close}
          title="Cancellare tutti i dati?"
          footer={
            step === 1 ? (
              <div className="flex gap-2">
                <Button variant="secondary" block onClick={close}>
                  Annulla
                </Button>
                <Button variant="danger" block onClick={() => setStep(2)}>
                  Continua
                </Button>
              </div>
            ) : (
              <Button
                variant="danger"
                block
                disabled={typed.trim().toUpperCase() !== CONFIRM_WORD || busy}
                onClick={() => {
                  setBusy(true);
                  void deleteAllData().then(() => window.location.reload());
                }}
              >
                Cancella definitivamente
              </Button>
            )
          }
        >
          {step === 1 ? (
            <div className="flex flex-col gap-3">
              <p>
                Verranno eliminati <strong>tutti</strong> i dati di Yumbrosia su questo dispositivo. L’operazione non si può
                annullare.
              </p>
              <p className="text-subhead text-text-2">I dati di altre app e i file di backup già salvati non vengono toccati.</p>
            </div>
          ) : (
            <TextField label={`Per confermare scrivi ${CONFIRM_WORD}`} value={typed} onChange={setTyped} autoFocus />
          )}
        </Sheet>
      ) : null}
    </section>
  );
}

export function BackupScreen() {
  return (
    <Screen title="Backup" leading={<BackLink href="/profilo" label="Profilo" />}>
      <ExportSection />
      <ImportSection />
      <DeleteAllSection />
    </Screen>
  );
}
