import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatNumber } from '../../domain/format';

export interface Series {
  id: string;
  name: string;
  /** Colore come variabile CSS, es. "var(--chart-1)". */
  color: string;
  kind: 'bar' | 'line' | 'dots' | 'step';
  values: readonly (number | null)[];
  dashed?: boolean;
  /** Etichetta diretta alla fine della linea. */
  endLabel?: boolean;
  /** Linee: unisce i punti anche dove mancano valori (per medie e tendenze, non per i dati giornalieri). */
  connectGaps?: boolean;
}

interface XYChartProps {
  /** Etichetta breve per l'asse x, una per punto. */
  labels: readonly string[];
  series: readonly Series[];
  unit: string;
  yFromZero?: boolean;
  height?: number;
  /** Sintesi leggibile da VoiceOver (il grafico è un'immagine). */
  summary: string;
  tooltip: (index: number) => ReactNode;
}

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(200, Math.floor(entry.contentRect.width)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Tacche "belle" (1, 2, 2,5, 5 × 10^n) per l'asse y. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw);
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  // Fino alla prima tacca che copre il massimo: nessun dato deve uscire dal grafico.
  for (let v = start; ticks.length < 20; v += step) {
    ticks.push(Number(v.toFixed(6)));
    if (v >= max) break;
  }
  return ticks;
}

const M = { top: 10, right: 12, bottom: 24, left: 44 };

/** Etichette dirette all'altezza dell'ultimo valore, distanziate per non sovrapporsi. */
function endLabels(series: readonly Series[], y: (v: number) => number, plotH: number) {
  const GAP = 13;
  const labels = series
    .filter((s) => s.endLabel)
    .map((s) => {
      const v = s.values[s.values.findLastIndex((x) => x !== null)];
      return v === null || v === undefined ? null : { id: s.id, name: s.name, y: y(v) };
    })
    .filter((l): l is { id: string; name: string; y: number } => l !== null)
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) {
    const prev = labels[i - 1];
    const cur = labels[i];
    if (prev && cur && cur.y - prev.y < GAP) cur.y = prev.y + GAP;
  }
  const bottom = M.top + plotH;
  const last = labels[labels.length - 1];
  if (last && last.y > bottom) {
    const shift = last.y - bottom;
    for (const l of labels) l.y -= shift;
  }
  return labels;
}

/** Grafico x/y in SVG: barre, linee, punti e gradini su UN solo asse. */
export function XYChart({ labels, series, unit, yFromZero = true, height = 190, summary, tooltip }: XYChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length;
  const values = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 1;
  const pad = (rawMax - rawMin) * 0.1 || 1;
  const ticks = niceTicks(yFromZero ? 0 : rawMin - pad, rawMax + (yFromZero ? 0 : pad));
  const yMin = ticks[0] ?? 0;
  const yMax = ticks[ticks.length - 1] ?? 1;
  // Spazio a destra per le etichette dirette, se ci sono.
  const right = series.some((s) => s.endLabel) ? 78 : M.right;
  const plotW = width - M.left - right;
  const plotH = height - M.top - M.bottom;
  const band = plotW / Math.max(1, n);
  const x = (i: number) => M.left + band * (i + 0.5);
  const y = (v: number) => M.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 56))));

  const linePath = (vals: readonly (number | null)[], connectGaps = false) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null) {
        if (!connectGaps) pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const stepPath = (vals: readonly (number | null)[]) => {
    let d = '';
    vals.forEach((v, i) => {
      if (v === null) return;
      d += `M${(x(i) - band / 2).toFixed(1)},${y(v).toFixed(1)}H${(x(i) + band / 2).toFixed(1)}`;
    });
    return d;
  };

  const barW = Math.min(18, Math.max(2, band * 0.62));
  const barPath = (i: number, v: number) => {
    const top = y(v);
    const base = y(Math.max(yMin, 0));
    const h = Math.max(0, base - top);
    const r = Math.min(4, barW / 2, h);
    const left = x(i) - barW / 2;
    return `M${left},${base}V${top + r}Q${left},${top} ${left + r},${top}H${left + barW - r}Q${left + barW},${top} ${left + barW},${top + r}V${base}Z`;
  };

  const onPointer = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const i = Math.floor((clientX - rect.left - M.left) / band);
    setHover(i >= 0 && i < n ? i : null);
  };

  return (
    <div ref={ref} className="relative select-none">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={summary}
        onPointerMove={(e) => onPointer(e.clientX)}
        onPointerDown={(e) => onPointer(e.clientX)}
        onPointerLeave={() => setHover(null)}
        className="block touch-pan-y"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - right} y1={y(t)} y2={y(t)} stroke="var(--separator)" strokeWidth={1} />
            <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-2)" className="tabular">
              {formatNumber(t, t % 1 === 0 ? 0 : 1)}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % labelEvery === 0 ? (
            <text key={`${l}-${i}`} x={x(i)} y={height - 6} textAnchor="middle" fontSize={11} fill="var(--text-2)">
              {l}
            </text>
          ) : null,
        )}
        {hover !== null ? <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + plotH} stroke="var(--text-2)" strokeWidth={1} strokeDasharray="2 3" /> : null}
        {series.map((s) => {
          if (s.kind === 'bar') {
            return (
              <g key={s.id} fill={s.color}>
                {s.values.map((v, i) => (v === null ? null : <path key={i} d={barPath(i, v)} opacity={hover === null || hover === i ? 1 : 0.55} />))}
              </g>
            );
          }
          if (s.kind === 'step') {
            return <path key={s.id} d={stepPath(s.values)} stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? '4 3' : undefined} fill="none" />;
          }
          return (
            <g key={s.id}>
              {s.kind === 'line' ? (
                <path d={linePath(s.values, s.connectGaps)} stroke={s.color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              ) : null}
              {s.values.map((v, i) =>
                v === null || (s.kind === 'line' && n > 14 && hover !== i) ? null : (
                  <circle key={i} cx={x(i)} cy={y(v)} r={s.kind === 'dots' ? 4 : 3} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
                ),
              )}
            </g>
          );
        })}
        {endLabels(series, y, plotH).map((l) => (
          <text key={`end-${l.id}`} x={width - right + 6} y={l.y} dy="0.32em" fontSize={11} fill="var(--text)">
            {l.name}
          </text>
        ))}
      </svg>
      {hover !== null ? (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-xl bg-surface px-3 py-2 text-footnote shadow-lg ring-1 ring-separator"
          style={{ left: Math.min(Math.max(0, x(hover) - 80), width - 170), width: 170 }}
          role="status"
        >
          {tooltip(hover)}
        </div>
      ) : null}
      <span className="sr-only">Valori in {unit}.</span>
    </div>
  );
}

export function Legend({ items }: { items: { name: string; color: string; kind: 'bar' | 'line' | 'dots' | 'dashed' }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-footnote text-text-2">
      {items.map((it) => (
        <li key={it.name} className="flex items-center gap-1.5">
          <svg width={18} height={10} aria-hidden="true">
            {it.kind === 'bar' ? <rect x={4} y={0} width={10} height={10} rx={2} fill={it.color} /> : null}
            {it.kind === 'line' ? <line x1={0} x2={18} y1={5} y2={5} stroke={it.color} strokeWidth={2} /> : null}
            {it.kind === 'dashed' ? <line x1={0} x2={18} y1={5} y2={5} stroke={it.color} strokeWidth={2} strokeDasharray="4 3" /> : null}
            {it.kind === 'dots' ? <circle cx={9} cy={5} r={4} fill={it.color} /> : null}
          </svg>
          {it.name}
        </li>
      ))}
    </ul>
  );
}
