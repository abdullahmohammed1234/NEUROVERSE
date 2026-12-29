import { useId, useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import type { ChartSeries } from '@/experiments/types';
import { formatDecimal } from '@/utils/format';
import { cn } from '@/utils/cn';

interface ExperimentSeriesChartProps {
  readonly series: ChartSeries;
  readonly className?: string;
  readonly compact?: boolean;
}

const WIDTH = 760;
const HEIGHT = 300;
const MARGIN = { top: 22, right: 24, bottom: 50, left: 68 };
const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.08em] uppercase';
const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[12px]';

function padded(min: number, max: number, pad = 0.12): [number, number] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (max - min < 1e-12) {
    const span = Math.max(1, Math.abs(min) * 0.2);
    return [min - span, max + span];
  }
  const span = max - min;
  return [min - span * pad, max + span * pad];
}

/**
 * Generic plot of an actual stored experiment series. It draws only points
 * supplied by the experiment record; it never generates or interpolates data.
 */
export function ExperimentSeriesChart({ series, className, compact = false }: ExperimentSeriesChartProps) {
  const rawId = useId();
  const clipId = `exp-series-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const height = compact ? 260 : HEIGHT;

  const geometry = useMemo(() => {
    const points = series.points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
    if (points.length === 0) return null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const point of points) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    }
    const [xLow, xHigh] = padded(minX, maxX, 0.03);
    const [yLow, yHigh] = padded(minY, maxY, 0.14);
    const x = scaleLinear().domain([xLow, xHigh]).range([MARGIN.left, WIDTH - MARGIN.right]);
    const y = scaleLinear().domain([yLow, yHigh]).range([height - MARGIN.bottom, MARGIN.top]);
    const polyline = points
      .map((point) => `${x(point.x).toFixed(2)},${y(point.y).toFixed(2)}`)
      .join(' ');
    return { points, x, y, polyline, minX, maxX, minY, maxY };
  }, [series.points, height]);

  if (!geometry) {
    return (
      <div className={cn('px-4 py-8 text-center text-sm text-muted', className)}>
        No actual stored points are available for this series.
      </div>
    );
  }

  const plotLeft = MARGIN.left;
  const plotRight = WIDTH - MARGIN.right;
  const plotTop = MARGIN.top;
  const plotBottom = height - MARGIN.bottom;
  const xTicks = geometry.x.ticks(6);
  const yTicks = geometry.y.ticks(5);
  const readable = `${series.label}. ${series.yLabel} against ${series.xLabel}, from ${formatDecimal(geometry.minX, 3)} to ${formatDecimal(geometry.maxX, 3)} on the x axis and ${formatDecimal(geometry.minY, 4)} to ${formatDecimal(geometry.maxY, 4)} on the y axis. Actual stored experiment output with ${geometry.points.length} display points.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          role="img"
          aria-label={readable}
          data-testid="experiment-series-chart"
          className="h-auto w-full min-w-[560px]"
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={plotLeft} y={plotTop} width={plotRight - plotLeft} height={plotBottom - plotTop} />
            </clipPath>
          </defs>
          {yTicks.map((tick) => (
            <line
              key={`grid-${tick}`}
              x1={plotLeft}
              x2={plotRight}
              y1={geometry.y(tick)}
              y2={geometry.y(tick)}
              stroke="var(--viz-line)"
              strokeWidth="1"
            />
          ))}
          <g stroke="var(--viz-line-strong)" strokeWidth="1.2">
            <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} />
            <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} />
          </g>
          {xTicks.map((tick) => (
            <g key={`xtick-${tick}`}>
              <line
                x1={geometry.x(tick)}
                x2={geometry.x(tick)}
                y1={plotBottom}
                y2={plotBottom + 5}
                stroke="var(--viz-line-strong)"
                strokeWidth="1.2"
              />
              <text x={geometry.x(tick)} y={plotBottom + 20} textAnchor="middle" className={TICK_LABEL}>
                {formatDecimal(tick, 3)}
              </text>
            </g>
          ))}
          {yTicks.map((tick) => (
            <g key={`ytick-${tick}`}>
              <line
                x1={plotLeft - 5}
                x2={plotLeft}
                y1={geometry.y(tick)}
                y2={geometry.y(tick)}
                stroke="var(--viz-line-strong)"
                strokeWidth="1.2"
              />
              <text x={plotLeft - 10} y={geometry.y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                {formatDecimal(tick, 4)}
              </text>
            </g>
          ))}
          <text x={(plotLeft + plotRight) / 2} y={height - 10} textAnchor="middle" className={AXIS_LABEL}>
            {series.xLabel}
          </text>
          <text
            x={16}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            {series.yLabel}
          </text>
          <g clipPath={`url(#${clipId})`}>
            {geometry.points.length === 1 ? (
              <circle
                cx={geometry.x(geometry.points[0]!.x)}
                cy={geometry.y(geometry.points[0]!.y)}
                r="3.2"
                fill="var(--viz-signal)"
              />
            ) : (
              <polyline
                points={geometry.polyline}
                fill="none"
                stroke="var(--viz-signal)"
                strokeWidth="1.8"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
          </g>
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
        <span>{series.label}</span>
        <span>
          {formatDecimal(geometry.minY, 4)} → {formatDecimal(geometry.maxY, 4)} {series.yLabel} · {geometry.points.length} stored points
        </span>
      </div>
    </div>
  );
}
