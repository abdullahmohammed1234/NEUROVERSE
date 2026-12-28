import { scaleLinear } from 'd3-scale';
import {
  BASAL_GANGLIA_POPULATION_IDS,
  BASAL_GANGLIA_POPULATIONS,
  BASAL_GANGLIA_POPULATION_BY_ID,
  type BasalGangliaPopulationId,
  type BasalGangliaSimulationResult,
} from '@/engine/networks/basal-ganglia';
import { cn } from '@/utils/cn';

/**
 * NEUROPATH visualizations. Every curve, weight, and summary marker is read
 * from the computed basal ganglia simulation result. Nothing is pre-drawn or
 * schematic data presented as output.
 */

const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.08em] uppercase';
const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px]';

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function signed(value: number, digits = 2): string {
  const text = fmt(value, digits);
  return value > 0 ? `+${text}` : text;
}

interface PopulationStyle {
  readonly stroke: string;
  readonly width: number;
  readonly dash?: string;
}

/**
 * Series styles use color plus dash pattern plus line width so that curves
 * stay distinguishable without relying on color alone.
 */
const POPULATION_STYLE: Readonly<Record<BasalGangliaPopulationId, PopulationStyle>> = {
  cortex: { stroke: 'var(--viz-node)', width: 2.2 },
  direct: { stroke: 'var(--viz-node-jade)', width: 2.0 },
  indirect: { stroke: 'var(--viz-signal)', width: 2.0 },
  gpe: { stroke: 'var(--viz-node-inhib)', width: 1.9 },
  stn: { stroke: 'var(--viz-node-jade)', width: 1.5, dash: '2 3' },
  output: { stroke: 'var(--viz-node)', width: 1.6, dash: '7 3' },
  thalamus: { stroke: 'var(--viz-signal)', width: 1.5, dash: '2 3' },
};

function seriesPoints(
  times: readonly number[],
  values: readonly number[],
  x: (value: number) => number,
  y: (value: number) => number,
  maxPoints = 1000,
): string {
  const stride = Math.max(1, Math.ceil(times.length / maxPoints));
  const parts: string[] = [];
  for (let index = 0; index < times.length; index += stride) {
    parts.push(`${x(times[index] as number).toFixed(2)},${y(values[index] as number).toFixed(2)}`);
  }
  const lastIndex = times.length - 1;
  if (lastIndex % stride !== 0) {
    parts.push(`${x(times[lastIndex] as number).toFixed(2)},${y(values[lastIndex] as number).toFixed(2)}`);
  }
  return parts.join(' ');
}

/* ------------------------------------------------ population activity plot */

const ACT_WIDTH = 880;
const ACT_HEIGHT = 360;
const ACT_MARGIN = { top: 20, right: 26, bottom: 46, left: 62 };

export function PopulationActivityPlot({
  result,
  selectedPopulation,
  onSelectPopulation,
  className,
}: {
  readonly result: BasalGangliaSimulationResult;
  readonly selectedPopulation: BasalGangliaPopulationId;
  readonly onSelectPopulation?: (population: BasalGangliaPopulationId) => void;
  readonly className?: string;
}) {
  const data = result.data;
  const times = data.timesMs;
  const plotLeft = ACT_MARGIN.left;
  const plotRight = ACT_WIDTH - ACT_MARGIN.right;
  const plotTop = ACT_MARGIN.top;
  const plotBottom = ACT_HEIGHT - ACT_MARGIN.bottom;
  let yPeak = 0;
  for (const id of BASAL_GANGLIA_POPULATION_IDS) {
    for (const value of data.activities[id]) {
      if (value > yPeak) yPeak = value;
    }
  }
  const yMax = Math.max(0.25, yPeak * 1.12);
  const x = scaleLinear().domain([0, data.durationMs]).range([plotLeft, plotRight]);
  const y = scaleLinear().domain([0, yMax]).range([plotBottom, plotTop]);
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(5);
  const polylines = BASAL_GANGLIA_POPULATION_IDS.map((id) => ({
    id,
    points: seriesPoints(times, data.activities[id], x, y),
  }));
  const summaryParts = BASAL_GANGLIA_POPULATION_IDS.map((id) => {
    const series = data.activities[id];
    return `${BASAL_GANGLIA_POPULATION_BY_ID[id].name} ${fmt(series[series.length - 1] as number, 2)}`;
  });
  const label = `Population activity over time for seven basal ganglia populations from 0 to ${fmt(data.durationMs, 0)} milliseconds (timestep ${fmt(data.dtMs, 2)} ms). Final activities: ${summaryParts.join(', ')}. Normalised activity in arbitrary units.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div role="group" aria-label="Select a population to highlight" className="flex flex-wrap gap-1.5 px-3 pt-3 sm:px-5">
        {BASAL_GANGLIA_POPULATIONS.map((population) => {
          const style = POPULATION_STYLE[population.id];
          const selected = population.id === selectedPopulation;
          return (
            <button
              key={population.id}
              type="button"
              data-testid={`bg-legend-${population.id}`}
              aria-pressed={selected}
              onClick={() => onSelectPopulation?.(population.id)}
              className={cn(
                'inline-flex min-h-8 items-center gap-1.5 rounded-sm border px-2 py-1 text-xs transition-colors',
                selected
                  ? 'border-ink bg-ink font-medium text-paper'
                  : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true" className="shrink-0">
                <line
                  x1="1"
                  y1="4"
                  x2="21"
                  y2="4"
                  stroke={style.stroke}
                  strokeWidth={selected ? 2.6 : 2}
                  strokeDasharray={style.dash}
                  strokeLinecap="round"
                />
              </svg>
              {population.shortName}
              <span className="sr-only">— {population.name}</span>
            </button>
          );
        })}
      </div>
      <svg
        data-testid="bg-activity-plot"
        role="img"
        aria-label={label}
        viewBox={`0 0 ${ACT_WIDTH} ${ACT_HEIGHT}`}
        className="block h-auto w-full"
      >
        <rect x={plotLeft} y={plotTop} width={plotRight - plotLeft} height={plotBottom - plotTop} fill="var(--viz-surface)" />
        {yTicks.map((tick) => (
          <g key={`y-${tick}`}>
            <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} className="stroke-[var(--viz-line)]" />
            <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
              {fmt(tick, 2)}
            </text>
          </g>
        ))}
        {xTicks.map((tick) => (
          <g key={`x-${tick}`}>
            <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 5} className="stroke-[var(--viz-line-strong)]" />
            <text x={x(tick)} y={plotBottom + 19} textAnchor="middle" className={TICK_LABEL}>
              {fmt(tick, 0)}
            </text>
          </g>
        ))}
        {polylines.map(({ id, points }) => {
          const style = POPULATION_STYLE[id];
          const selected = id === selectedPopulation;
          return (
            <polyline
              key={id}
              data-testid={`bg-series-${id}`}
              points={points}
              fill="none"
              stroke={style.stroke}
              strokeWidth={selected ? style.width + 0.9 : style.width}
              strokeDasharray={style.dash}
              strokeOpacity={selected ? 1 : 0.42}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        })}
        <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
        <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
        <text x={(plotLeft + plotRight) / 2} y={ACT_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
          Time (ms)
        </text>
        <text
          x={15}
          y={(plotTop + plotBottom) / 2}
          textAnchor="middle"
          transform={`rotate(-90 15 ${(plotTop + plotBottom) / 2})`}
          className={AXIS_LABEL}
        >
          Activity (a.u.)
        </text>
      </svg>
    </div>
  );
}

/* --------------------------------------------- selected population activity */

const SEL_WIDTH = 880;
const SEL_HEIGHT = 280;
const SEL_MARGIN = { top: 22, right: 26, bottom: 44, left: 62 };

export function SelectedPopulationPlot({
  result,
  populationId,
  className,
}: {
  readonly result: BasalGangliaSimulationResult;
  readonly populationId: BasalGangliaPopulationId;
  readonly className?: string;
}) {
  const data = result.data;
  const times = data.timesMs;
  const series = data.activities[populationId];
  const population = BASAL_GANGLIA_POPULATION_BY_ID[populationId];
  const plotLeft = SEL_MARGIN.left;
  const plotRight = SEL_WIDTH - SEL_MARGIN.right;
  const plotTop = SEL_MARGIN.top;
  const plotBottom = SEL_HEIGHT - SEL_MARGIN.bottom;
  let peak = 0;
  let peakIndex = 0;
  let sum = 0;
  for (let index = 0; index < series.length; index += 1) {
    const value = series[index] as number;
    sum += value;
    if (value > peak) {
      peak = value;
      peakIndex = index;
    }
  }
  const mean = series.length > 0 ? sum / series.length : 0;
  const final = series[series.length - 1] as number;
  const peakTime = times[peakIndex] as number;
  const yMax = Math.max(0.15, peak * 1.18);
  const x = scaleLinear().domain([0, data.durationMs]).range([plotLeft, plotRight]);
  const y = scaleLinear().domain([0, yMax]).range([plotBottom, plotTop]);
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(4);
  const linePoints = seriesPoints(times, series, x, y);
  const areaPoints = `${x(0).toFixed(2)},${y(0).toFixed(2)} ${linePoints} ${x(times[times.length - 1] as number).toFixed(2)},${y(0).toFixed(2)}`;
  const peakX = x(peakTime);
  const peakY = y(peak);
  const meanY = y(mean);
  const label = `${population.name} activity over time. Peak ${fmt(peak, 3)} at ${fmt(peakTime, 0)} milliseconds, mean ${fmt(mean, 3)}, final ${fmt(final, 3)} arbitrary units.`;

  return (
    <div className={cn('min-w-0', className)}>
      <dl className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
        {[
          ['Final', `${fmt(final, 3)} a.u.`],
          ['Mean', `${fmt(mean, 3)} a.u.`],
          ['Peak', `${fmt(peak, 3)} a.u.`],
          ['Time of peak', `${fmt(peakTime, 0)} ms`],
        ].map(([term, value]) => (
          <div key={term} className="min-w-0 bg-raised px-4 py-2.5">
            <dt className="label-mono text-muted">{term}</dt>
            <dd className="mt-1 font-mono text-sm text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <svg
        data-testid="bg-selected-plot"
        role="img"
        aria-label={label}
        viewBox={`0 0 ${SEL_WIDTH} ${SEL_HEIGHT}`}
        className="block h-auto w-full"
      >
        <rect x={plotLeft} y={plotTop} width={plotRight - plotLeft} height={plotBottom - plotTop} fill="var(--viz-surface)" />
        {yTicks.map((tick) => (
          <g key={`sy-${tick}`}>
            <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} className="stroke-[var(--viz-line)]" />
            <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
              {fmt(tick, 2)}
            </text>
          </g>
        ))}
        {xTicks.map((tick) => (
          <g key={`sx-${tick}`}>
            <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 5} className="stroke-[var(--viz-line-strong)]" />
            <text x={x(tick)} y={plotBottom + 19} textAnchor="middle" className={TICK_LABEL}>
              {fmt(tick, 0)}
            </text>
          </g>
        ))}
        <polygon points={areaPoints} fill="var(--viz-signal-soft)" />
        <polyline
          points={linePoints}
          fill="none"
          className="stroke-[var(--viz-node-jade)]"
          strokeWidth={2.2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <line
          x1={plotLeft}
          x2={plotRight}
          y1={meanY}
          y2={meanY}
          className="stroke-[var(--viz-signal)]"
          strokeWidth={1.3}
          strokeDasharray="5 4"
        />
        <text x={plotRight - 4} y={meanY - 6} textAnchor="end" className={TICK_LABEL}>
          Mean {fmt(mean, 3)}
        </text>
        <circle cx={x(peakTime)} cy={peakY} r={4.2} className="fill-[var(--viz-signal)]" />
        <text
          x={peakX > plotRight - 150 ? peakX - 8 : peakX + 8}
          y={Math.max(plotTop + 12, peakY - 8)}
          textAnchor={peakX > plotRight - 150 ? 'end' : 'start'}
          className={TICK_LABEL}
        >
          Peak {fmt(peak, 3)} · {fmt(peakTime, 0)} ms
        </text>
        <circle cx={x(times[times.length - 1] as number)} cy={y(final)} r={3.6} className="fill-[var(--viz-node)]" />
        <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
        <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
        <text x={(plotLeft + plotRight) / 2} y={SEL_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
          Time (ms)
        </text>
        <text
          x={15}
          y={(plotTop + plotBottom) / 2}
          textAnchor="middle"
          transform={`rotate(-90 15 ${(plotTop + plotBottom) / 2})`}
          className={AXIS_LABEL}
        >
          {population.shortName} activity (a.u.)
        </text>
      </svg>
    </div>
  );
}

/* ----------------------------------------------------- circuit connectivity */

const CIRCUIT_WIDTH = 880;
const CIRCUIT_HEIGHT = 450;
const NODE_WIDTH = 132;
const NODE_HEIGHT = 46;

const NODE_POSITIONS: Readonly<Record<BasalGangliaPopulationId, { readonly x: number; readonly y: number }>> = {
  cortex: { x: 440, y: 50 },
  direct: { x: 150, y: 150 },
  indirect: { x: 730, y: 150 },
  gpe: { x: 730, y: 270 },
  stn: { x: 440, y: 270 },
  output: { x: 150, y: 270 },
  thalamus: { x: 150, y: 395 },
};

interface EdgeGeometry {
  readonly path: string;
  readonly labelX: number;
  readonly labelY: number;
  readonly anchor?: 'start' | 'middle' | 'end';
}

/** Hand-routed paths between node borders so opposing edges stay readable. */
const EDGE_GEOMETRY: Readonly<Record<string, EdgeGeometry>> = {
  'cortex-to-direct': { path: 'M 396 73 C 332 102 252 102 192 125', labelX: 278, labelY: 90, anchor: 'middle' },
  'cortex-to-indirect': { path: 'M 484 73 C 548 102 628 102 688 125', labelX: 602, labelY: 90, anchor: 'middle' },
  'cortex-to-stn': { path: 'M 440 73 L 440 244', labelX: 448, labelY: 160, anchor: 'start' },
  'direct-to-output': { path: 'M 150 173 L 150 244', labelX: 158, labelY: 212, anchor: 'start' },
  'indirect-to-gpe': { path: 'M 746 173 L 746 244', labelX: 754, labelY: 212, anchor: 'start' },
  'gpe-to-indirect': { path: 'M 714 247 L 714 176', labelX: 706, labelY: 212, anchor: 'end' },
  'gpe-to-stn': { path: 'M 664 260 L 510 260', labelX: 587, labelY: 252, anchor: 'middle' },
  'stn-to-gpe': { path: 'M 506 281 L 660 281', labelX: 587, labelY: 295, anchor: 'middle' },
  'stn-to-output': { path: 'M 374 270 L 220 270', labelX: 297, labelY: 261, anchor: 'middle' },
  'output-to-thalamus': { path: 'M 150 293 L 150 369', labelX: 158, labelY: 335, anchor: 'start' },
  'thalamus-to-cortex': { path: 'M 84 395 L 38 395 L 38 50 L 370 50', labelX: 46, labelY: 228, anchor: 'start' },
};

export function BasalGangliaCircuitDiagram({
  result,
  selectedPopulation,
  onSelectPopulation,
  className,
}: {
  readonly result: BasalGangliaSimulationResult;
  readonly selectedPopulation: BasalGangliaPopulationId;
  readonly onSelectPopulation?: (population: BasalGangliaPopulationId) => void;
  readonly className?: string;
}) {
  const weights = result.data.weights;
  const neighbours = new Set<BasalGangliaPopulationId>();
  for (const connection of weights) {
    if (connection.weight === 0) continue;
    if (connection.from === selectedPopulation) neighbours.add(connection.to);
    if (connection.to === selectedPopulation) neighbours.add(connection.from);
  }
  const edgeSummaries = weights.map(
    (connection) =>
      `${BASAL_GANGLIA_POPULATION_BY_ID[connection.from].shortName} to ${BASAL_GANGLIA_POPULATION_BY_ID[connection.to].shortName}: ${signed(connection.weight, 2)}`,
  );
  const label = `Connectivity diagram of the reduced basal ganglia circuit with effective connection weights from the current run. ${edgeSummaries.join('. ')}. Positive weights are excitatory and negative weights are inhibitory.`;

  const handleKey = (event: React.KeyboardEvent<SVGGElement>, id: BasalGangliaPopulationId) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectPopulation?.(id);
    }
  };

  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-2.5 text-xs text-muted sm:px-5">
        <span className="inline-flex items-center gap-1.5">
          <svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true">
            <line x1="1" y1="4" x2="25" y2="4" stroke="var(--viz-node-jade)" strokeWidth="2" />
          </svg>
          Excitatory (+)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true">
            <line x1="1" y1="4" x2="25" y2="4" stroke="var(--viz-signal)" strokeWidth="2" />
          </svg>
          Inhibitory (−)
        </span>
        <span>Labels show effective weights w for this run; line width scales with |w|.</span>
      </div>
      <svg
        data-testid="bg-circuit-diagram"
        role="img"
        aria-label={label}
        viewBox={`0 0 ${CIRCUIT_WIDTH} ${CIRCUIT_HEIGHT}`}
        className="block h-auto w-full"
      >
        <defs>
          <marker id="bg-arrow-exc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--viz-node-jade)" />
          </marker>
          <marker id="bg-arrow-inh" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--viz-signal)" />
          </marker>
          <marker id="bg-arrow-zero" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--viz-node-inhib)" />
          </marker>
        </defs>
        <rect x="0" y="0" width={CIRCUIT_WIDTH} height={CIRCUIT_HEIGHT} fill="var(--viz-surface)" />
        {weights.map((connection) => {
          const geometry = EDGE_GEOMETRY[connection.id];
          if (!geometry) return null;
          const active = connection.from === selectedPopulation || connection.to === selectedPopulation;
          const tone = connection.weight > 0 ? 'exc' : connection.weight < 0 ? 'inh' : 'zero';
          const stroke = tone === 'exc' ? 'var(--viz-node-jade)' : tone === 'inh' ? 'var(--viz-signal)' : 'var(--viz-node-inhib)';
          return (
            <g key={connection.id} data-testid={`bg-edge-${connection.id}`} opacity={active ? 1 : 0.72}>
              <path
                d={geometry.path}
                fill="none"
                stroke={stroke}
                strokeWidth={1.1 + Math.min(2.6, Math.abs(connection.weight) * 1.5)}
                strokeLinecap="round"
                markerEnd={`url(#bg-arrow-${tone})`}
                strokeDasharray={tone === 'zero' ? '3 3' : undefined}
              />
              <text
                x={geometry.labelX}
                y={geometry.labelY}
                textAnchor={geometry.anchor ?? 'start'}
                className={TICK_LABEL}
                style={{ fill: stroke }}
              >
                {signed(connection.weight, 2)}
              </text>
            </g>
          );
        })}
        {BASAL_GANGLIA_POPULATION_IDS.map((id) => {
          const population = BASAL_GANGLIA_POPULATION_BY_ID[id];
          const position = NODE_POSITIONS[id];
          const selected = id === selectedPopulation;
          const neighbour = !selected && neighbours.has(id);
          return (
            <g
              key={id}
              data-testid={`bg-node-${id}`}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`${population.name} population. Select to show its activity${selected ? ' (selected)' : ''}.`}
              onClick={() => onSelectPopulation?.(id)}
              onKeyDown={(event) => handleKey(event, id)}
              className="cursor-pointer outline-none focus-visible:[&>rect]:stroke-[3]"
            >
              <rect
                x={position.x - NODE_WIDTH / 2}
                y={position.y - NODE_HEIGHT / 2}
                width={NODE_WIDTH}
                height={NODE_HEIGHT}
                rx={4}
                fill="var(--viz-surface)"
                stroke={selected ? 'var(--viz-signal)' : neighbour ? 'var(--viz-node-jade)' : 'var(--viz-line-strong)'}
                strokeWidth={selected ? 2.4 : neighbour ? 1.8 : 1.2}
              />
              <text x={position.x} y={position.y - 3} textAnchor="middle" className="fill-[var(--viz-node)] font-mono text-[12px] font-semibold">
                {population.shortName}
              </text>
              <text x={position.x} y={position.y + 12} textAnchor="middle" className="fill-[var(--viz-label)] font-sans text-[10px]">
                {population.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
