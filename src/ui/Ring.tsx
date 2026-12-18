import type { ReactNode } from 'react';

interface RingProps {
  /** Frazione da 0 a 1; null se il dato non è disponibile. */
  progress: number | null;
  size?: number;
  stroke?: number;
  label: string;
  children?: ReactNode;
}

/** Anello di avanzamento. Il testo al centro è a carico di chi lo usa; l'etichetta va a VoiceOver. */
export function Ring({ progress, size = 184, stroke = 14, label, children }: RingProps) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = progress === null ? 0 : Math.min(Math.max(progress, 0), 1);
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        {progress !== null ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - clamped)}
            className="transition-[stroke-dashoffset] duration-500"
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden="true">
        {children}
      </div>
    </div>
  );
}
