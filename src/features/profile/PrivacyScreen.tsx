import { ChevronLeft } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useId } from 'react';
import { Link } from 'wouter';
import { db } from '../../data/db';
import { useSettings } from '../../data/hooks';
import { setMeta } from '../../data/meta';
import { clearOffProducts } from '../../data/offProducts';
import { formatNumber } from '../../domain/format';
import { OFF_CLIENT_ID } from '../../services/off/config';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';
import { showToast } from '../../ui/toast';

export function BackToProfile() {
  return (
    <Link href="/profilo" className="-ml-2 inline-flex min-h-11 items-center gap-0.5 pr-3 text-accent">
      <ChevronLeft className="size-6" aria-hidden="true" />
      Profilo
    </Link>
  );
}

function OffToggle() {
  const settings = useSettings();
  const saved = useLiveQuery(() => db.offProducts.count(), []);
  const id = useId();
  if (!settings) return null;
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
      <div className="flex items-center gap-3">
        <label htmlFor={id} className="min-w-0 flex-1 font-semibold">
          Usa Open Food Facts
        </label>
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={settings.offEnabled}
          onChange={(e) => {
            void setMeta('settings', { ...settings, offEnabled: e.target.checked });
          }}
          className="h-8 w-13 shrink-0 cursor-pointer appearance-none rounded-full bg-separator transition-colors before:block before:size-7 before:translate-x-0.5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-accent checked:before:translate-x-5.5"
        />
      </div>
      <p className="text-subhead text-text-2">
        {settings.offEnabled
          ? 'Attivo. Quando cerchi un prodotto confezionato o leggi un codice a barre, Yumbrosia contatta Open Food Facts.'
          : 'Disattivato: nessuna richiesta parte dall’app. Restano disponibili la banca dati svizzera, i tuoi alimenti e i prodotti già salvati.'}
      </p>
      {saved !== undefined && saved > 0 ? (
        <div className="flex items-center gap-3 border-t border-separator pt-3">
          <p className="min-w-0 flex-1 text-subhead">
            Prodotti salvati su questo iPhone: <strong className="tabular">{formatNumber(saved)}</strong>
          </p>
          <Button
            variant="plain"
            onClick={() => {
              if (!window.confirm('Eliminare i prodotti Open Food Facts salvati? Le voci già nel diario restano.')) return;
              void clearOffProducts().then(() => showToast('Prodotti salvati eliminati'));
            }}
          >
            Elimina
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export function PrivacyScreen() {
  return (
    <Screen title="Privacy" leading={<BackToProfile />}>
      <article className="flex flex-col gap-4 rounded-2xl bg-surface p-5 text-body">
        <p>
          <strong>I tuoi dati restano su questo iPhone.</strong> Yumbrosia non ha server, account, statistiche d’uso né
          tracciamento. Profilo, obiettivi, diario e alimenti sono salvati solo nel database del browser (IndexedDB) di
          questo dispositivo.
        </p>
        <p>
          <strong>Unico servizio esterno: Open Food Facts</strong>, la banca dati libera dei prodotti confezionati. Viene
          contattato solo quando lo chiedi tu: tocchi “Cerca su Open Food Facts”, premi Invio nella ricerca, oppure leggi o
          scrivi un codice a barre. Non si cerca mai mentre scrivi.
        </p>
        <p>
          <strong>Cosa viene inviato:</strong> solo il testo cercato o il codice a barre, più il nome dell’app (“{OFF_CLIENT_ID}”).
          Nessun dato del profilo o del diario. Open Food Facts vede, come ogni sito, l’indirizzo IP della connessione.
        </p>
        <p>
          <strong>Cosa viene salvato:</strong> i prodotti che apri restano su questo iPhone, con fonte e data, così li ritrovi
          anche offline. Le tue correzioni restano qui e non vengono inviate.
        </p>
        <p>
          <strong>Fotocamera:</strong> si usa solo mentre è aperto lo scanner, per leggere il codice; le immagini non vengono
          salvate né inviate e la fotocamera si spegne appena chiudi.
        </p>
      </article>
      <OffToggle />
    </Screen>
  );
}
