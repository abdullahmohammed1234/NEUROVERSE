import { scaleLinear } from 'd3-scale';
import type { NeurochemSimulationResult } from '@/engine/synapses/neurochem';
import { cn } from '@/utils/cn';

/**
 * NEUROCHEM visualizations. Release input, concentration, receptor occupancy,
 * and the normalised decay curve are all read from the computed result.
 * Units are arbitrary model units (a.u.), not measured concentrations.
 */

const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[10.5px] tracking-[0.08em] uppercase';
const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px]';

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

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

/* ----------------------------------------------------- overview: 3 panels */

const OV_WIDTH = 880;
const OV_MARGIN = { top: 16, right: 26, bottom: 42, left: 64 };
const OV_PANEL_HEIGHT = 126;
const OV_PANEL_GAP = 42;
const OV_PANELS = 3;
const OV_HEIGHT =
  OV_MARGIN.top + OV_MARGIN.bottom + OV_PANELS * OV_PANEL_HEIGHT + (OV_PANELS - 1) * OV_PANEL_GAP;

export function NeurochemOverviewPlot({
  result,
  className,
}: {
  readonly result: NeurochemSimulationResult;
  readonly className?: string;
}) {
  const data = result.data;
  const times = data.timesMs;
  const plotLeft = OV_MARGIN.left;
  const plotRight = OV_WIDTH - OV_MARGIN.right;
  const x = scaleLinear().domain([0, data.durationMs]).range([plotLeft, plotRight]);

  const releasePeak = Math.max(0, ...data.releaseRates);
  const concentrationPeak = data.peakConcentration;
  const occupancyPeak = Math.max(0.05, data.peakOccupancy);
  const panels = [
    {
      key: 'release',
      testId: 'nc-release-panel',
      title: 'Release input R(t) · a.u./s',
      values: data.releaseRates,
      stroke: 'var(--viz-signal)',
      areaFill: 'var(--viz-signal-soft)',
      areaOpacity: 1,
      yMax: Math.max(0.1, releasePeak * 1.2),
    },
    {
      key: 'concentration',
      testId: 'nc-concentration-panel',
      title: 'Concentration C(t) · a.u.',
      values: data.concentrations,
      stroke: 'var(--viz-node-jade)',
      areaFill: 'var(--viz-node-jade)',
      areaOpacity: 0.14,
      yMax: Math.max(0.01, concentrationPeak * 1.22),
    },
    {
      key: 'occupancy',
      testId: 'nc-occupancy-panel',
      title: 'Receptor occupancy θ(t) · fraction',
      values: data.occupancies,
      stroke: 'var(--viz-node)',
      areaFill: 'var(--viz-node)',
      areaOpacity: 0.08,
      // Keep the θ = 0.5 guide inside the panel; occupancy is a fraction from 0 to 1.
      yMax: Math.max(0.6, occupancyPeak * 1.15),
    },
  ];

  const xTicks = x.ticks(7);
  let halfRecoveryIndex: number | null = null;
  if (data.halfRecoveryMs !== null && data.peakConcentration > 0) {
    const peakIndex = Math.round(data.timeToPeakMs / data.dtMs);
    for (let index = peakIndex + 1; index < data.concentrations.length; index += 1) {
      if ((data.concentrations[index] as number) <= 0.5 * data.peakConcentration) {
        halfRecoveryIndex = index;
        break;
      }
    }
  }

  const label = `Release input, concentration, and receptor occupancy over ${fmt(data.durationMs, 0)} milliseconds. Release pulse ${fmt(data.parameters.releaseMagnitude, 2)} model units per second from ${fmt(data.releaseStartMs, 0)} to ${fmt(data.releaseEndMs, 0)} milliseconds. Peak concentration ${fmt(data.peakConcentration, 4)} arbitrary units at ${fmt(data.timeToPeakMs, 0)} milliseconds; peak occupancy ${fmt(data.peakOccupancy, 3)}. ${
    data.halfRecoveryMs === null
      ? 'Concentration did not fall to half of its peak within the simulated duration.'
      : `Concentration first fell to half of its peak at ${fmt(data.halfRecoveryMs, 0)} milliseconds.`
  }`;

  return (
    <svg
      data-testid="nc-overview-plot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${OV_WIDTH} ${OV_HEIGHT}`}
      className={cn('block h-auto w-full', className)}
    >
      {panels.map((panel, panelIndex) => {
        const panelTop = OV_MARGIN.top + panelIndex * (OV_PANEL_HEIGHT + OV_PANEL_GAP);
        const plotBottom = panelTop + OV_PANEL_HEIGHT;
        const y = scaleLinear().domain([0, panel.yMax]).range([plotBottom, panelTop]);
        const yTicks = panel.key === 'occupancy' ? y.ticks(3) : y.ticks(4);
        const linePoints = seriesPoints(times, panel.values, x, y);
        const areaPoints = `${x(0).toFixed(2)},${y(0).toFixed(2)} ${linePoints} ${x(times[times.length - 1] as number).toFixed(2)},${y(0).toFixed(2)}`;
        return (
          <g key={panel.key} data-testid={panel.testId}>
            <text x={plotLeft} y={panelTop - 6} className={TICK_LABEL}>
              {panel.title}
            </text>
            <rect x={plotLeft} y={panelTop} width={plotRight - plotLeft} height={OV_PANEL_HEIGHT} fill="var(--viz-surface)" />
            {yTicks.map((tick) => (
              <g key={`${panel.key}-y-${tick}`}>
                <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} className="stroke-[var(--viz-line)]" />
                <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                  {fmt(tick, panel.key === 'occupancy' ? 2 : panel.key === 'concentration' ? 3 : 1)}
                </text>
              </g>
            ))}
            {/* Release window guides shared by every panel. */}
            {[data.releaseStartMs, data.releaseEndMs].map((boundary, boundaryIndex) => (
              <line
                key={`${panel.key}-guide-${boundaryIndex}`}
                x1={x(boundary)}
                x2={x(boundary)}
                y1={panelTop}
                y2={plotBottom}
                className="stroke-[var(--viz-line-strong)]"
                strokeDasharray="3 3"
              />
            ))}
            <polygon points={areaPoints} fill={panel.areaFill} fillOpacity={panel.areaOpacity} />
            <polyline
              points={linePoints}
              fill="none"
              stroke={panel.stroke}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {panel.key === 'concentration' && data.peakConcentration > 0 ? (
              <>
                <circle cx={x(data.timeToPeakMs)} cy={y(data.peakConcentration)} r={4.2} className="fill-[var(--viz-signal)]" />
                <text
                  x={x(data.timeToPeakMs) > plotRight - 190 ? x(data.timeToPeakMs) - 8 : x(data.timeToPeakMs) + 8}
                  y={Math.max(panelTop + 12, y(data.peakConcentration) - 8)}
                  textAnchor={x(data.timeToPeakMs) > plotRight - 190 ? 'end' : 'start'}
                  className={TICK_LABEL}
                >
                  Peak {fmt(data.peakConcentration, 4)} at {fmt(data.timeToPeakMs, 0)} ms
                </text>
                {halfRecoveryIndex !== null && data.halfRecoveryMs !== null ? (
                  <>
                    <circle
                      cx={x(data.halfRecoveryMs)}
                      cy={y(data.concentrations[halfRecoveryIndex] as number)}
                      r={3.6}
                      className="fill-[var(--viz-node-jade)]"
                    />
                    <text
                      x={x(data.halfRecoveryMs) > plotRight - 150 ? x(data.halfRecoveryMs) - 8 : x(data.halfRecoveryMs) + 8}
                      y={plotBottom - 10}
                      textAnchor={x(data.halfRecoveryMs) > plotRight - 150 ? 'end' : 'start'}
                      className={TICK_LABEL}
                    >
                      50% of peak · {fmt(data.halfRecoveryMs, 0)} ms
                    </text>
                  </>
                ) : null}
              </>
            ) : null}
            {panel.key === 'occupancy' ? (
              <>
                <line
                  x1={plotLeft}
                  x2={plotRight}
                  y1={y(0.5)}
                  y2={y(0.5)}
                  className="stroke-[var(--viz-line-strong)]"
                  strokeDasharray="5 4"
                />
                <text x={plotRight - 6} y={y(0.5) - 5} textAnchor="end" className={TICK_LABEL}>
                  θ = 0.5 at C = K_d
                </text>
              </>
            ) : null}
            <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
            <line x1={plotLeft} x2={plotLeft} y1={panelTop} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
          </g>
        );
      })}
      {xTicks.map((tick) => (
        <g key={`ov-x-${tick}`}>
          <line
            x1={x(tick)}
            x2={x(tick)}
            y1={OV_HEIGHT - OV_MARGIN.bottom}
            y2={OV_HEIGHT - OV_MARGIN.bottom + 5}
            className="stroke-[var(--viz-line-strong)]"
          />
          <text x={x(tick)} y={OV_HEIGHT - OV_MARGIN.bottom + 19} textAnchor="middle" className={TICK_LABEL}>
            {fmt(tick, 0)}
          </text>
        </g>
      ))}
      <text x={(plotLeft + plotRight) / 2} y={OV_HEIGHT - 8} textAnchor="middle" className={AXIS_LABEL}>
        Time (ms) · dashed vertical guides mark release start and end
      </text>
    </svg>
  );
}

/* ---------------------------------------------------------- decay after peak */

const DEC_WIDTH = 880;
const DEC_HEIGHT = 280;
const DEC_MARGIN = { top: 24, right: 26, bottom: 44, left: 62 };

export function NeurochemDecayPlot({
  result,
  className,
}: {
  readonly result: NeurochemSimulationResult;
  readonly className?: string;
}) {
  const data = result.data;
  const times = data.timesMs;
  const plotLeft = DEC_MARGIN.left;
  const plotRight = DEC_WIDTH - DEC_MARGIN.right;
  const plotTop = DEC_MARGIN.top;
  const plotBottom = DEC_HEIGHT - DEC_MARGIN.bottom;
  const peak = data.peakConcentration;
  const percent = data.concentrations.map((value) => (peak > 0 ? (100 * value) / peak : 0));
  const x = scaleLinear().domain([0, data.durationMs]).range([plotLeft, plotRight]);
  const y = scaleLinear().domain([0, 110]).range([plotBottom, plotTop]);
  const xTicks = x.ticks(6);
  const yTicks = [0, 25, 50, 75, 100];
  const linePoints = seriesPoints(times, percent, x, y);
  let halfIndex: number | null = null;
  if (data.halfRecoveryMs !== null && peak > 0) {
    const peakIndex = Math.round(data.timeToPeakMs / data.dtMs);
    for (let index = peakIndex + 1; index < data.concentrations.length; index += 1) {
      if ((data.concentrations[index] as number) <= 0.5 * peak) {
        halfIndex = index;
        break;
      }
    }
  }
  const label =
    peak > 0
      ? `Concentration after release normalised to the peak concentration of 100 percent over ${fmt(data.durationMs, 0)} milliseconds. The peak occurs at ${fmt(data.timeToPeakMs, 0)} milliseconds. ${
          data.halfRecoveryMs === null
            ? 'Concentration did not fall to 50 percent of the peak within the simulated duration.'
            : `The concentration first reaches 50 percent of the peak at ${fmt(data.halfRecoveryMs, 0)} milliseconds.`
        } After release ends, the curve follows exponential decay with rate constant ${fmt(data.parameters.clearanceRatePerS, 2)} per second.`
      : `Concentration is zero throughout because release magnitude is zero. No decay curve is defined.`;

  return (
    <svg
      data-testid="nc-decay-plot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${DEC_WIDTH} ${DEC_HEIGHT}`}
      className={cn('block h-auto w-full', className)}
    >
      <rect x={plotLeft} y={plotTop} width={plotRight - plotLeft} height={plotBottom - plotTop} fill="var(--viz-surface)" />
      {yTicks.map((tick) => (
        <g key={`dec-y-${tick}`}>
          <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} className="stroke-[var(--viz-line)]" />
          <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
            {tick}%
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <g key={`dec-x-${tick}`}>
          <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 5} className="stroke-[var(--viz-line-strong)]" />
          <text x={x(tick)} y={plotBottom + 19} textAnchor="middle" className={TICK_LABEL}>
            {fmt(tick, 0)}
          </text>
        </g>
      ))}
      <line
        x1={plotLeft}
        x2={plotRight}
        y1={y(50)}
        y2={y(50)}
        className="stroke-[var(--viz-signal)]"
        strokeWidth={1.3}
        strokeDasharray="5 4"
      />
      <text x={plotRight - 4} y={y(50) - 6} textAnchor="end" className={TICK_LABEL}>
        50% of peak
      </text>
      <line
        x1={x(data.releaseEndMs)}
        x2={x(data.releaseEndMs)}
        y1={plotTop}
        y2={plotBottom}
        className="stroke-[var(--viz-line-strong)]"
        strokeDasharray="3 3"
      />
      <text x={x(data.releaseEndMs) + 5} y={plotTop + 12} className={TICK_LABEL}>
        Release ends
      </text>
      <polyline
        points={linePoints}
        fill="none"
        className="stroke-[var(--viz-node-jade)]"
        strokeWidth={2.2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {peak > 0 ? (
        <>
          <circle cx={x(data.timeToPeakMs)} cy={y(100)} r={4.2} className="fill-[var(--viz-signal)]" />
          <text
            x={x(data.timeToPeakMs) > plotRight - 130 ? x(data.timeToPeakMs) - 8 : x(data.timeToPeakMs) + 8}
            y={y(100) + 4}
            textAnchor={x(data.timeToPeakMs) > plotRight - 130 ? 'end' : 'start'}
            className={TICK_LABEL}
          >
            100% · {fmt(data.timeToPeakMs, 0)} ms
          </text>
          {halfIndex !== null && data.halfRecoveryMs !== null ? (
            <>
              <circle
                cx={x(data.halfRecoveryMs)}
                cy={y(percent[halfIndex] as number)}
                r={3.8}
                className="fill-[var(--viz-node-jade)]"
              />
              <text
                x={x(data.halfRecoveryMs) > plotRight - 150 ? x(data.halfRecoveryMs) - 8 : x(data.halfRecoveryMs) + 8}
                y={y(50) + 16}
                textAnchor={x(data.halfRecoveryMs) > plotRight - 150 ? 'end' : 'start'}
                className={TICK_LABEL}
              >
                Half-recovery · {fmt(data.halfRecoveryMs, 0)} ms
              </text>
            </>
          ) : (
            <text x={plotRight - 4} y={plotTop + 30} textAnchor="end" className={TICK_LABEL}>
              Not recovered to 50% by {fmt(data.durationMs, 0)} ms
            </text>
          )}
        </>
      ) : (
        <text x={(plotLeft + plotRight) / 2} y={(plotTop + plotBottom) / 2} textAnchor="middle" className={TICK_LABEL}>
          Zero release: C(t) = 0 throughout
        </text>
      )}
      <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
      <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
      <text x={(plotLeft + plotRight) / 2} y={DEC_HEIGHT - 9} textAnchor="middle" className={AXIS_LABEL}>
        Time (ms)
      </text>
      <text
        x={15}
        y={(plotTop + plotBottom) / 2}
        textAnchor="middle"
        transform={`rotate(-90 15 ${(plotTop + plotBottom) / 2})`}
        className={AXIS_LABEL}
      >
        C(t) / peak (%)
      </text>
    </svg>
  );
}
