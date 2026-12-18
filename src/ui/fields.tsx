import { ChevronDown, Search, X } from 'lucide-react';
import { useId, useRef, useState, type ReactNode, type SelectHTMLAttributes } from 'react';
import { formatNumber, parseDecimal } from '../domain/format';

/**
 * Altezza fissa di 44 px e aspetto nativo disattivato: su iPhone Safari ignora l'altezza
 * dei controlli con aspetto nativo (select e date) e li disegna più bassi degli altri campi.
 */
const inputClass =
  'h-11 w-full appearance-none rounded-xl bg-surface-2 px-3 text-text placeholder:text-text-2 focus:outline-3 focus:outline-accent';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Sfondo: surface-2 dentro le card, surface sullo sfondo della pagina. */
  tone?: 'surface' | 'surface-2';
  children: ReactNode;
}

/** Menu a tendina alto quanto gli altri campi, con freccia propria (quella nativa è disattivata). */
export function Select({ tone = 'surface-2', className = '', children, ...props }: SelectProps) {
  return (
    <span className={`relative flex min-w-0 ${className}`}>
      <select
        {...props}
        className={`h-11 w-full min-w-0 appearance-none truncate rounded-xl pr-9 pl-3 text-text ${tone === 'surface' ? 'bg-surface' : 'bg-surface-2'}`}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-text-2" aria-hidden="true" />
    </span>
  );
}

interface NumberFieldProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  suffix?: string;
  placeholder?: string;
  hint?: ReactNode;
  /** Numero massimo di decimali mostrati quando il valore arriva da fuori. */
  decimals?: number;
  min?: number;
  max?: number;
  required?: boolean;
  autoFocus?: boolean;
  compact?: boolean;
}

/**
 * Campo numerico all'italiana: accetta virgola o punto, tastiera decimale su iPhone.
 * Un campo vuoto vale null (dato non indicato), mai 0.
 */
export function NumberField({
  label,
  value,
  onChange,
  suffix,
  placeholder,
  hint,
  decimals = 2,
  min,
  max,
  required,
  autoFocus,
  compact,
}: NumberFieldProps) {
  const id = useId();
  const toText = (v: number | null) => (v === null ? '' : formatNumber(v, decimals).replace(/\./g, ''));
  const [text, setText] = useState(() => toText(value));
  const [lastValue, setLastValue] = useState(value);
  const parsed = parseDecimal(text);

  // Se il valore cambia da fuori (es. "Ricalcola"), aggiorna il testo (stato derivato, senza effetti).
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== parsed) setText(toText(value));
  }

  const invalid = text.trim() !== '' && (parsed === null || (min !== undefined && parsed < min) || (max !== undefined && parsed > max));

  return (
    <div className={compact ? '' : 'flex flex-col gap-1'}>
      <label htmlFor={id} className={compact ? 'sr-only' : 'text-subhead font-medium'}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- solo nei pannelli aperti apposta per inserire un valore
          autoFocus={autoFocus}
          data-autofocus={autoFocus ? '' : undefined}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const next = parseDecimal(e.target.value);
            onChange(e.target.value.trim() === '' ? null : next);
          }}
          className={`${inputClass} tabular ${suffix ? 'pr-14' : ''} ${invalid ? 'outline-2 outline-danger' : ''}`}
        />
        {suffix ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-subhead text-text-2" aria-hidden="true">
            {suffix}
          </span>
        ) : null}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-footnote text-text-2">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  type?: 'text' | 'date' | 'search';
  autoFocus?: boolean;
  max?: string;
  min?: string;
  inputMode?: 'text' | 'numeric';
}

export function TextField({ label, value, onChange, placeholder, required, type = 'text', autoFocus, max, min, inputMode }: TextFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-subhead font-medium">
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        max={max}
        min={min}
        inputMode={inputMode}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- solo dove si apre un modulo apposta
        autoFocus={autoFocus}
        data-autofocus={autoFocus ? '' : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    </div>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T | null;
  options: readonly { value: T; label: string; description?: string }[];
  onChange: (value: T) => void;
  /** "segmented" = pulsanti affiancati; "list" = elenco con descrizioni; "chips" = pillole scorrevoli in orizzontale. */
  variant?: 'segmented' | 'list' | 'chips';
  /** Nasconde l'etichetta alla vista (resta per VoiceOver). */
  hideLabel?: boolean;
  /** Sfondo delle opzioni non scelte: surface-2 dentro le card, surface sullo sfondo della pagina. */
  tone?: 'surface' | 'surface-2';
}

const CHOICE_CONTAINER = {
  segmented: 'flex flex-wrap gap-1.5',
  list: 'flex flex-col gap-1.5',
  // Margini negativi: le pillole scorrono fino al bordo dello schermo.
  chips: '-mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
} as const;

const CHOICE_OPTION = {
  segmented: 'flex-1 justify-center rounded-xl text-center',
  list: 'rounded-xl',
  chips: 'shrink-0 rounded-full text-subhead font-medium',
} as const;

/** Scelta singola accessibile (radio nativi). */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  variant = 'segmented',
  hideLabel = false,
  tone = 'surface-2',
}: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className={hideLabel ? 'sr-only' : 'mb-1.5 text-subhead font-medium'}>{label}</legend>
      <div className={CHOICE_CONTAINER[variant]}>
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className={`flex min-h-11 cursor-pointer items-center gap-3 px-3.5 py-2 transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                CHOICE_OPTION[variant]
              } ${checked ? 'bg-accent text-accent-text' : tone === 'surface' ? 'bg-surface text-text' : 'bg-surface-2 text-text'}`}
            >
              <input type="radio" name={name} value={o.value} checked={checked} onChange={() => onChange(o.value)} className="sr-only" />
              <span>
                <span className="block font-medium">{o.label}</span>
                {o.description ? (
                  <span className={`block text-footnote ${checked ? 'text-accent-text/85' : 'text-text-2'}`}>{o.description}</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

interface SearchInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Campo più alto, per la ricerca principale di Aggiungi. */
  tall?: boolean;
}

/**
 * Campo di ricerca con lente e pulsante per svuotarlo (44 px, nei colori dell'app: quello nativo di Safari è
 * piccolo e blu). Dopo averlo svuotato il cursore resta nel campo, pronto per una nuova ricerca.
 */
export function SearchInput({ label, value, onChange, tall = false }: SearchInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-2" aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${tall ? 'h-12' : 'h-11'} w-full appearance-none rounded-xl bg-surface pr-11 pl-10 text-text placeholder:text-text-2`}
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onChange('');
            ref.current?.focus();
          }}
          aria-label="Svuota la ricerca"
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-text-2 active:opacity-60"
        >
          <span className="flex size-5 items-center justify-center rounded-full bg-text-2 text-surface" aria-hidden="true">
            <X className="size-3.5" strokeWidth={3} />
          </span>
        </button>
      ) : null}
    </div>
  );
}
