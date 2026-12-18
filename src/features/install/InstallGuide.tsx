import { Ellipsis, Share, SquarePlus, Smartphone } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { isAppleMobile, isStandalone } from '../../services/install';
import { Button } from '../../ui/Button';

interface InstallGuideProps {
  /** Assente quando la guida è aperta dal Profilo solo per consultazione. */
  onContinueInBrowser?: () => void;
}

function Step({ n, icon, children }: { n: number; icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-3 rounded-xl bg-surface p-4">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-subhead font-bold text-accent-text" aria-hidden="true">
        {n}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
      <span className="shrink-0 text-accent" aria-hidden="true">
        {icon}
      </span>
    </li>
  );
}

export function InstallGuideContent() {
  const apple = isAppleMobile();
  return (
    <>
      <ol className="flex flex-col gap-2" aria-label="Passaggi per installare">
        <Step n={1} icon={<Share className="size-6" />}>
          {apple ? (
            <>
              In Safari tocca <strong>Condividi</strong>. Se non lo vedi, tocca prima il pulsante{' '}
              <Ellipsis className="inline size-4 align-[-2px]" aria-label="altro" /> nella barra di Safari.
            </>
          ) : (
            <>
              Apri questa pagina con <strong>Safari</strong> sull’iPhone e tocca <strong>Condividi</strong>.
            </>
          )}
        </Step>
        <Step n={2} icon={<SquarePlus className="size-6" />}>
          Scegli <strong>Aggiungi alla schermata Home</strong>. Se non compare, scorri l’elenco verso il basso. Se c’è
          l’opzione <strong>Apri come app web</strong>, lasciala attiva.
        </Step>
        <Step n={3} icon={<Smartphone className="size-6" />}>
          Tocca <strong>Aggiungi</strong>, poi apri Yumbrosia dall’icona sulla schermata Home.
        </Step>
      </ol>
      <div className="rounded-xl bg-accent-soft p-4 text-subhead text-accent-on-soft">
        <p className="font-semibold">Perché installarla prima di iniziare?</p>
        <p className="mt-1">
          Su iPhone i dati inseriti in Safari e quelli dell’app installata possono restare separati: se inizi qui
          rischi di non ritrovarli nell’app.
        </p>
      </div>
    </>
  );
}

/** Schermata mostrata in Safari prima dell'onboarding. */
export function InstallGuide({ onContinueInBrowser }: InstallGuideProps) {
  const [confirming, setConfirming] = useState(false);
  const installed = isStandalone();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-5 pt-[calc(env(safe-area-inset-top)+2rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <header className="flex flex-col items-center text-center">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" className="mb-4 size-20 rounded-[22%] shadow-md" />
        <h1 className="text-large-title font-bold tracking-tight">Installa Yumbrosia</h1>
        <p className="mt-1 text-subhead text-text-2">
          {installed ? 'Stai già usando l’app installata.' : 'Tre passaggi e la trovi sulla schermata Home, anche offline.'}
        </p>
      </header>
      <InstallGuideContent />
      {onContinueInBrowser && !installed ? (
        <div className="mt-auto flex flex-col gap-2 pt-2">
          {confirming ? (
            <div className="rounded-xl bg-surface p-4" role="alertdialog" aria-labelledby="continue-title" aria-describedby="continue-text">
              <p id="continue-title" className="font-semibold">
                Continuare in Safari?
              </p>
              <p id="continue-text" className="mt-1 text-subhead text-text-2">
                I dati inseriti qui potrebbero non comparire nell’app installata in seguito.
              </p>
              <div className="mt-3 flex gap-2">
                <Button variant="secondary" block onClick={() => setConfirming(false)}>
                  Annulla
                </Button>
                <Button block onClick={onContinueInBrowser}>
                  Continua
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="plain" block onClick={() => setConfirming(true)}>
              Continua nel browser
            </Button>
          )}
        </div>
      ) : null}
    </main>
  );
}
