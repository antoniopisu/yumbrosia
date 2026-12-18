/**
 * Salvataggio di un file: foglio di condivisione di iOS (Salva in File, iCloud Drive, AirDrop…)
 * se disponibile, altrimenti download classico.
 *
 * Va chiamata DIRETTAMENTE dal tocco di un pulsante: Safari permette navigator.share solo
 * durante un'interazione recente (altrimenti NotAllowedError).
 */
export type ShareOutcome = 'condiviso' | 'scaricato' | 'annullato';

export async function shareOrDownload(file: File): Promise<ShareOutcome> {
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return 'condiviso';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'annullato';
      // Condivisione rifiutata (es. tocco scaduto): si ripiega sul download.
    }
  }
  downloadFile(file);
  return 'scaricato';
}

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
