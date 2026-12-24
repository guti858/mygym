import { useEffect, useRef, useState } from 'react';

export interface ChartPoint {
  at: number;
  value: number;
  /** Texto del punto señalado. */
  title: string;
  detail: string;
}

const H = 190;
const PAD = { top: 26, right: 18, bottom: 24, left: 40 };
const DATE = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const DATE_YEAR = new Intl.DateTimeFormat('es', { month: 'short', year: '2-digit' });

/** Marcas redondas (1, 2, 2,5 o 5 × 10ⁿ) que cubren el rango. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || Math.max(1, Math.abs(max) * 0.1);
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
  const lo = Math.floor(min / step);
  const hi = Math.max(lo + 1, Math.ceil(max / step));
  return Array.from({ length: hi - lo + 1 }, (_, i) => Math.round((lo + i) * step * 1000) / 1000);
}

/** Evolución de una medida, un punto por sesión. Se recorre con el dedo, el ratón o las flechas. */
export function ProgressChart({ points, label, format }: { points: ChartPoint[]; label: string; format: (v: number) => string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const last = points.length - 1;
  const values = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const [lo, hi] = [ticks[0]!, ticks[ticks.length - 1]!];
  const [t0, t1] = [points[0]!.at, points[last]!.at];
  const x = (at: number) => PAD.left + (t1 === t0 ? 0.5 : (at - t0) / (t1 - t0)) * Math.max(1, width - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - ((v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);
  const active = picked !== null && picked <= last ? picked : null;
  const shown = points[active ?? last]!;
  const date = t1 - t0 > 300 * 864e5 ? DATE_YEAR : DATE;

  const pick = (clientX: number) => {
    const px = clientX - ref.current!.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.at) - px) < Math.abs(x(points[best]!.at) - px)) best = i;
    });
    setPicked(best);
  };

  return (
    <div className="chart">
      {/* La lectura va en una línea fija encima: el dedo no la tapa. */}
      <p className="chart__read" aria-live="polite">
        <strong>{shown.title}</strong> <span className="muted">{shown.detail}</span>
      </p>
      <div
        ref={ref}
        className="chart__plot"
        tabIndex={0}
        role="group"
        aria-label={`${label}: ${points.length} sesiones. Flechas izquierda y derecha para recorrerlas.`}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
        onBlur={() => setPicked(null)}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (!d) return;
          e.preventDefault();
          setPicked(Math.min(last, Math.max(0, (active ?? last) + d)));
        }}
      >
        {width > 0 && (
          <svg width={width} height={H} aria-hidden="true">
            {ticks.map((t) => (
              <g key={t}>
                <line className="chart__grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
                <text className="chart__tick" x={PAD.left - 8} y={y(t)} dy="0.35em" textAnchor="end">
                  {format(t)}
                </text>
              </g>
            ))}
            <text className="chart__tick" x={PAD.left} y={H - 6}>
              {date.format(t0)}
            </text>
            <text className="chart__tick" x={width - PAD.right} y={H - 6} textAnchor="end">
              {date.format(t1)}
            </text>
            {active !== null && <line className="chart__cross" x1={x(shown.at)} x2={x(shown.at)} y1={PAD.top} y2={H - PAD.bottom} />}
            <polyline className="chart__line" points={points.map((p) => `${x(p.at)},${y(p.value)}`).join(' ')} />
            {points.map((p, i) => (points.length <= 24 || i === last || i === active) && <circle key={p.at} className="chart__dot" cx={x(p.at)} cy={y(p.value)} r={i === (active ?? last) ? 5.5 : 4} />)}
            <text className="chart__value" x={Math.min(x(points[last]!.at) + 6, width - 4)} y={y(points[last]!.value) - 11} textAnchor="end">
              {format(points[last]!.value)}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}
