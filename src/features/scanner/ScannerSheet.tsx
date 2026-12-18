import { CameraOff, Keyboard } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { isPlausibleBarcode, onlyDigits } from '../../domain/barcode';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';

type CameraState = 'avvio' | 'attiva' | 'negata' | 'non-disponibile' | 'errore';

const SCAN_INTERVAL_MS = 160;

/**
 * Fotocamera posteriore + inserimento manuale. La fotocamera viene rilasciata sempre:
 * alla chiusura, quando l'app va in background e quando la pagina viene nascosta.
 */
export function ScannerSheet({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<CameraState>('avvio');
  const [manual, setManual] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const inputId = useId();
  const emitCode = useEffectEvent((code: string) => onCode(code));
  const emitClose = useEffectEvent(() => onClose());

  useEffect(() => {
    let stream: MediaStream | null = null;
    const run = { stopped: false };
    // Funzione e non lettura diretta: il valore cambia durante gli await.
    const isStopped = () => run.stopped;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastRead = '';
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const stop = () => {
      run.stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => {
        t.stop();
      });
      stream = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };

    const scan = async () => {
      const decoder = await import('../../services/scanner/decoder');
      const loop = async () => {
        if (run.stopped) return;
        const video = videoRef.current;
        if (video && ctx && video.readyState >= 2 && video.videoWidth > 0) {
          // Si analizza la fascia centrale, dove c'è il riquadro di mira.
          const sw = video.videoWidth;
          const sh = Math.round(video.videoHeight * 0.5);
          const sy = Math.round((video.videoHeight - sh) / 2);
          const scale = Math.min(1, 960 / sw);
          canvas.width = Math.round(sw * scale);
          canvas.height = Math.round(sh * scale);
          ctx.drawImage(video, 0, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          try {
            const result = await decoder.decodeFrame(ctx.getImageData(0, 0, canvas.width, canvas.height));
            // Due letture uguali di fila: evita gli errori di lettura.
            if (result?.text === lastRead && !isStopped()) {
              stop();
              emitCode(result.text);
              return;
            }
            lastRead = result?.text ?? '';
          } catch {
            // Fotogramma non leggibile: si passa al successivo.
          }
        }
        timer = setTimeout(() => void loop(), SCAN_INTERVAL_MS);
      };
      await loop();
    };

    const start = async () => {
      // In contesti non sicuri o browser vecchi mediaDevices non esiste.
      const media = navigator.mediaDevices as MediaDevices | undefined;
      if (!media) {
        setCamera('non-disponibile');
        return;
      }
      try {
        stream = await media.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (run.stopped) {
          stop();
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setCamera('attiva');
        void scan();
      } catch (error) {
        const name = error instanceof DOMException ? error.name : '';
        setCamera(name === 'NotAllowedError' || name === 'SecurityError' ? 'negata' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'non-disponibile' : 'errore');
      }
    };

    const onHidden = () => {
      if (document.visibilityState === 'hidden') {
        stop();
        emitClose();
      }
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', stop);
    void start();
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, []);

  const submitManual = () => {
    const code = onlyDigits(manual);
    if (!isPlausibleBarcode(code)) {
      setManualError('Il codice non sembra valido: controlla le cifre (8, 12 o 13 numeri sotto le barre).');
      return;
    }
    onCode(code);
  };

  return (
    <Sheet open onClose={onClose} title="Codice a barre">
      <div className="flex flex-col gap-4">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black">
          <video ref={videoRef} playsInline muted autoPlay className="size-full object-cover" aria-label="Inquadratura della fotocamera" />
          {camera === 'attiva' ? (
            <div className="pointer-events-none absolute inset-x-[10%] top-1/4 bottom-1/4 rounded-xl border-2 border-white/90 shadow-[0_0_0_200vmax_rgba(0,0,0,0.35)]" aria-hidden="true" />
          ) : null}
          {camera !== 'attiva' ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-white" role="status">
              {camera === 'avvio' ? (
                <p>Avvio della fotocamera…</p>
              ) : (
                <>
                  <CameraOff className="size-8" aria-hidden="true" />
                  <p className="font-semibold">
                    {camera === 'negata' ? 'Accesso alla fotocamera non consentito' : camera === 'non-disponibile' ? 'Fotocamera non disponibile' : 'La fotocamera non si è avviata'}
                  </p>
                  <p className="text-subhead text-white/80">
                    {camera === 'negata'
                      ? 'Quando Yumbrosia lo chiede, tocca “Consenti”. Puoi anche scrivere il codice qui sotto.'
                      : 'Scrivi il codice qui sotto: sono i numeri sotto le barre.'}
                  </p>
                </>
              )}
            </div>
          ) : null}
        </div>
        {camera === 'attiva' ? <p className="text-center text-subhead text-text-2">Inquadra il codice nel riquadro e tieni il telefono fermo.</p> : null}

        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submitManual();
          }}
        >
          <label htmlFor={inputId} className="flex items-center gap-1.5 text-subhead font-medium">
            <Keyboard className="size-4 text-accent" aria-hidden="true" /> Oppure scrivi il codice
          </label>
          <div className="flex gap-2">
            <input
              id={inputId}
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={16}
              placeholder="es. 8001234567890"
              value={manual}
              onChange={(e) => {
                setManual(e.target.value);
                setManualError(null);
              }}
              aria-invalid={manualError ? true : undefined}
              className="h-11 min-w-0 flex-1 appearance-none rounded-xl bg-surface-2 px-3 text-text tabular placeholder:text-text-2"
            />
            <Button type="submit" disabled={onlyDigits(manual).length < 8}>
              Cerca
            </Button>
          </div>
          {manualError ? (
            <p className="text-footnote text-danger" role="alert">
              {manualError}
            </p>
          ) : null}
        </form>
      </div>
    </Sheet>
  );
}
