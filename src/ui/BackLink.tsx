import { ChevronLeft } from 'lucide-react';
import { Link } from 'wouter';

/** Pulsante "indietro" in alto a sinistra: verso una pagina precisa o nella cronologia. */
export function BackLink({ href, label }: { href?: string; label: string }) {
  const className = '-ml-2 inline-flex min-h-11 items-center gap-0.5 pr-3 text-accent';
  const content = (
    <>
      <ChevronLeft className="size-6" aria-hidden="true" />
      {label}
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={() => window.history.back()} className={className}>
      {content}
    </button>
  );
}
