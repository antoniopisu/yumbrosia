import { ChevronLeft } from 'lucide-react';
import { Link } from 'wouter';
import { Screen } from '../../ui/Screen';

export function BackToProfile() {
  return (
    <Link href="/profilo" className="-ml-2 inline-flex min-h-11 items-center gap-0.5 pr-3 text-accent">
      <ChevronLeft className="size-6" aria-hidden="true" />
      Profilo
    </Link>
  );
}

export function PrivacyScreen() {
  return (
    <Screen title="Privacy" leading={<BackToProfile />}>
      <article className="flex flex-col gap-4 rounded-2xl bg-surface p-5 text-body">
        <p>
          <strong>I tuoi dati restano su questo iPhone.</strong> Yumbrosia non ha server, account, statistiche d’uso né
          tracciamento. Profilo, diario e pesi sono salvati solo nel database del browser (IndexedDB) di questo
          dispositivo.
        </p>
        <p>
          <strong>Richieste di rete.</strong> In questa versione l’app non fa alcuna richiesta verso l’esterno: scarica
          solo i propri file dal sito su cui è pubblicata. Quando arriverà la ricerca dei prodotti confezionati, l’unico
          servizio esterno sarà Open Food Facts, contattato solo quando cerchi un prodotto o scansioni un codice, e potrai
          disattivarlo da qui.
        </p>
        <p>
          <strong>Copie di sicurezza.</strong> Poiché i dati esistono solo qui, perderli significa perderli davvero:
          l’esportazione dei backup arriverà prima che l’app sia pronta per l’uso quotidiano.
        </p>
      </article>
    </Screen>
  );
}
