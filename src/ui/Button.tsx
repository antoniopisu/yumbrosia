import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'plain' | 'danger';

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-text font-semibold active:opacity-80',
  secondary: 'bg-accent-soft text-accent-on-soft font-semibold active:opacity-80',
  plain: 'text-accent font-medium active:opacity-60',
  danger: 'bg-danger text-bg font-semibold active:opacity-80',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  block?: boolean;
}

/** Pulsante con area toccabile di almeno 44×44 px. */
export function Button({ variant = 'primary', block = false, className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-4 transition-opacity disabled:opacity-40 ${
        block ? 'w-full' : ''
      } ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
