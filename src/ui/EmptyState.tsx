import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ icon, title, children, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-2xl bg-surface px-6 py-10 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent-on-soft" aria-hidden="true">
        {icon}
      </div>
      <h2 className="text-title font-semibold">{title}</h2>
      {children ? <div className="mt-2 max-w-xs text-subhead text-text-2">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
