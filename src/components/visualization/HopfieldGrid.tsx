import { useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import { cn } from '@/utils/cn';

/**
 * Hopfield network visualizations: bipolar pattern grids (read-only or
 * clickable editor) and the energy trace. Everything is drawn from the
 * patterns, weights, and result passed in; no computation is duplicated here.
 */

const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px]';
const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.08em] uppercase';

function fmt(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

interface PatternGridProps {
  readonly gridSize: number;
  readonly pattern: readonly number[];
  /** Accessible name of the grid. */
  readonly label: string;
  /** Indices (row-major) marked with a filled orange dot, for example flipped cue bits. */
  readonly flippedIndices?: readonly number[];
  /** Indices (row-major) outlined in orange, for example bits that differ from the target. */
  readonly mismatchIndices?: readonly number[];
  /** When provided, each cell becomes a toggle button (pattern editor). */
  readonly onToggle?: (index: number) => void;
  readonly className?: string;
}

export function PatternGrid({
  gridSize,
  pattern,
  label,
  flippedIndices,
  mismatchIndices,
  onToggle,
  className,
}: PatternGridProps) {
  const flipped = useMemo(() => new Set(flippedIndices ?? []), [flippedIndices]);
  const mismatch = useMemo(() => new Set(mismatchIndices ?? []), [mismatchIndices]);
  const cells = gridSize * gridSize;
  const plusCount = pattern.reduce((count, bit) => count + (bit > 0 ? 1 : 0), 0);
  const accessibleLabel = `${label}. ${gridSize} by ${gridSize} grid, ${cells} cells: ${plusCount} plus and ${cells - plusCount} minus.${flipped.size > 0 ? ` ${flipped.size} flipped ${flipped.size === 1 ? 'bit' : 'bits'} marked with orange dots.` : ''}${mismatch.size > 0 ? ` ${mismatch.size} ${mismatch.size === 1 ? 'bit differs' : 'bits differ'} from the target and ${mismatch.size === 1 ? 'is' : 'are'} outlined in orange.` : ''}`;

  if (onToggle) {
    const rows = gridSize;
    return (
      <div
        role="group"
        aria-label={`${label}. ${gridSize} by ${gridSize} editable grid. Select a cell to flip it between +1 and −1.`}
        className={cn('grid gap-[3px]', className)}
        style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cells }, (_, index) => {
          const bit = pattern[index] ?? -1;
          const row = Math.floor(index / rows) + 1;
          const column = (index % rows) + 1;
          const plus = bit > 0;
          return (
            <button
              key={index}
              type="button"
              onClick={() => onToggle(index)}
              aria-label={`Row ${row}, column ${column}: ${plus ? '+1' : '−1'}. Activate to flip.`}
              className={cn(
                'aspect-square rounded-[1px] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                plus
                  ? 'border-transparent bg-ink hover:opacity-85'
                  : 'border-line-strong/60 bg-paper hover:bg-deep',
              )}
            />
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={accessibleLabel}
      data-testid="hopfield-pattern-grid"
      className={cn('grid gap-[3px]', className)}
      style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: cells }, (_, index) => {
        const bit = pattern[index] ?? -1;
        const plus = bit > 0;
        const isFlipped = flipped.has(index);
        const isMismatch = mismatch.has(index);
        return (
          <span
            key={index}
            aria-hidden="true"
            className={cn(
              'relative block aspect-square rounded-[1px] border',
              plus ? 'border-transparent bg-ink' : 'border-line-strong/50 bg-paper',
            )}
            style={isMismatch ? { outline: '2px solid var(--orange)', outlineOffset: '-2px' } : undefined}
          >
            {isFlipped ? (
              <span
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                aria-hidden="true"
              >
                <span
                  className="block h-[40%] w-[40%] rounded-full"
                  style={{ background: 'var(--orange)', boxShadow: '0 0 0 1.5px var(--paper)' }}
                />
              </span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------- energy plot */

interface HopfieldEnergyTracePlotProps {
  readonly energyTrace: readonly number[];
  readonly updateMode: 'asynchronous' | 'synchronous';
  readonly converged: boolean;
  readonly className?: string;
}

const ENERGY_WIDTH = 660;
const ENERGY_HEIGHT = 260;
const ENERGY_MARGIN = { top: 24, right: 24, bottom: 50, left: 68 };

/** Network energy E = −(1/2) Σ w_ij s_i s_j after each retrieval iteration. */
export function HopfieldEnergyTracePlot({
  energyTrace,
  updateMode,
  converged,
  className,
}: HopfieldEnergyTracePlotProps) {
  const hasData = energyTrace.length > 0;
  const plot = useMemo(() => {
    const values = hasData ? energyTrace : [0];
    const low = Math.min(...values);
    const high = Math.max(...values);
    const span = high - low;
    const pad = span > 1e-9 ? span * 0.15 : Math.max(Math.abs(low) * 0.1, 0.1);
    const xMax = Math.max(values.length - 1, 1);
    const x = scaleLinear()
      .domain([0, xMax])
      .range([ENERGY_MARGIN.left, ENERGY_WIDTH - ENERGY_MARGIN.right]);
    const y = scaleLinear()
      .domain([low - pad, high + pad])
      .nice(4)
      .range([ENERGY_HEIGHT - ENERGY_MARGIN.bottom, ENERGY_MARGIN.top]);
    const path = values
      .map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(2)},${y(value).toFixed(2)}`)
      .join(' ');
    return { values, x, y, path };
  }, [energyTrace, hasData]);

  if (!hasData) {
    return (
      <div
        data-testid="hopfield-energy-empty"
        className={cn('px-5 py-10 text-sm leading-relaxed text-ink-soft', className)}
      >
        No energy trace yet. Select <span className="font-medium text-ink">Run</span> to retrieve the
        stored pattern and record E = −½ Σ w_ij s_i s_j after every iteration.
      </div>
    );
  }

  const { values, x, y, path } = plot;
  const plotLeft = ENERGY_MARGIN.left;
  const plotRight = ENERGY_WIDTH - ENERGY_MARGIN.right;
  const plotTop = ENERGY_MARGIN.top;
  const plotBottom = ENERGY_HEIGHT - ENERGY_MARGIN.bottom;
  const xTicks = x.ticks(5);
  const yTicks = y.ticks(4);
  const showDots = values.length <= 42;
  const last = values.length - 1;
  const firstValue = values[0] as number;
  const lastValue = values[last] as number;

  const readable = `Energy trace from iteration 0 to ${last}. Energy starts at ${fmt(firstValue, 4)} and ends at ${fmt(lastValue, 4)}. ${
    updateMode === 'asynchronous'
      ? 'Asynchronous updates visit one neuron at a time, so energy never increases.'
      : 'Synchronous updates change all neurons at once and energy is not guaranteed to decrease.'
  } ${converged ? 'Retrieval converged when a full iteration produced no change.' : 'Retrieval stopped at the iteration limit without converging.'}`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable memory grid">
        <svg
          viewBox={`0 0 ${ENERGY_WIDTH} ${ENERGY_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="hopfield-energy-trace"
          className="h-auto w-full min-w-[480px]"
        >
          {yTicks.map((tick) => (
            <g key={`y-${tick}`}>
              <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} stroke="var(--viz-line)" strokeWidth={1} />
              <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                {fmt(tick, 2)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <g key={`x-${tick}`}>
              <line x1={x(tick)} x2={x(tick)} y1={plotTop} y2={plotBottom} stroke="var(--viz-line)" strokeWidth={1} />
              <text x={x(tick)} y={plotBottom + 18} textAnchor="middle" className={TICK_LABEL}>
                {Number.isInteger(tick) ? tick : fmt(tick, 1)}
              </text>
            </g>
          ))}

          <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />
          <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />

          <path d={path} fill="none" stroke="var(--viz-signal)" strokeWidth={2} strokeLinejoin="round" />
          {showDots
            ? values.map((value, index) => (
                <circle
                  key={index}
                  cx={x(index)}
                  cy={y(value)}
                  r={3}
                  fill="var(--viz-signal)"
                  stroke="var(--viz-surface)"
                  strokeWidth={1}
                />
              ))
            : null}
          <circle
            cx={x(last)}
            cy={y(lastValue)}
            r={4.5}
            fill="var(--viz-signal)"
            stroke="var(--viz-node)"
            strokeWidth={1.2}
          />

          <text x={(plotLeft + plotRight) / 2} y={ENERGY_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
            Retrieval iteration
          </text>
          <text
            x={16}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            Energy E
          </text>
        </svg>
      </div>
      <p className="border-t border-line px-4 py-2 text-[11px] leading-relaxed text-muted">
        {values.length} energy samples (initial state + {last} {last === 1 ? 'iteration' : 'iterations'}) ·{' '}
        {updateMode === 'asynchronous'
          ? 'asynchronous sweeps: energy cannot increase at any flip'
          : 'synchronous updates: energy is not guaranteed to decrease'}
        {converged ? ' · converged' : ' · stopped at the iteration limit'}.
      </p>
    </div>
  );
}
