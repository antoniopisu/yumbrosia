import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { ChevronRight } from 'lucide-react';

interface SectionProps {
  title?: string;
  footer?: ReactNode;
  children: ReactNode;
}

/** Gruppo di righe con angoli arrotondati (stile "inset grouped" di iOS). */
export function Section({ title, footer, children }: SectionProps) {
  return (
    <section>
      {title ? <h2 className="mb-1.5 px-4 text-footnote font-medium text-text-2 uppercase">{title}</h2> : null}
      <div className="divide-y divide-separator overflow-hidden rounded-xl bg-surface">{children}</div>
      {footer ? <div className="mt-1.5 px-4 text-footnote text-text-2">{footer}</div> : null}
    </section>
  );
}

interface RowProps {
  label: string;
  value?: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  href?: string;
}

/** Riga di una Section: almeno 44 px di altezza, eventualmente un link con freccia. */
export function Row({ label, value, detail, icon, href }: RowProps) {
  const content = (
    <>
      {icon ? (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-on-soft" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {detail ? <span className="block text-footnote text-text-2">{detail}</span> : null}
      </span>
      {value !== undefined ? <span className="shrink-0 text-right text-text-2">{value}</span> : null}
      {href ? <ChevronRight className="size-5 shrink-0 text-text-2" aria-hidden="true" /> : null}
    </>
  );
  const className = 'flex min-h-11 items-center gap-3 px-4 py-2.5';
  return href ? (
    <Link href={href} className={`${className} active:bg-surface-2`}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}
