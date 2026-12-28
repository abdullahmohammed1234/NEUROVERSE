import { useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import type { DdmSimulationResult } from '@/engine';
import { cn } from '@/utils/cn';

/**
 * COGNITION visualizations. The evidence trajectory, decision boundaries,
 * starting point, decision-time marker, and histograms are all read from the
 * computed DDM result. Histograms include completed trials only; timeouts are
 * never plotted as decision or reaction times.
 */

const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.08em] uppercase';
const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px]';

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/* -------------------------------------------------- evidence trajectory plot */

const TRAJ_WIDTH = 880;
const TRAJ_HEIGHT = 360;
const TRAJ_MARGIN = { top: 62, right: 28, bottom: 50, left: 70 };

export function EvidenceTrajectoryPlot({
  result,
  className,
}: {
  readonly result: DdmSimulationResult;
  readonly className?: string;
}) {
  const data = result.data;
  const trajectory = data.firstTrialTrajectory;
  const upper = data.boundaryUpper;
  const lower = data.boundaryLower;
  const plotLeft = TRAJ_MARGIN.left;
  const plotRight = TRAJ_WIDTH - TRAJ_MARGIN.right;
  const plotTop = TRAJ_MARGIN.top;
  const plotBottom = TRAJ_HEIGHT - TRAJ_MARGIN.bottom;
  const finishedAt = trajectory.timesMs[trajectory.timesMs.length - 1] ?? 0;
  const xMax = Math.max(data.maxDurationMs, finishedAt);
  const x = scaleLinear().domain([0, xMax]).range([plotLeft, plotRight]);
  const y = scaleLinear()
    .domain([lower - 0.25, upper + 0.25])
    .range([plotBottom, plotTop]);
  const stride = Math.max(1, Math.ceil(trajectory.timesMs.length / 1200));
  const points = useMemo(() => {
    const parts: string[] = [];
    for (let index = 0; index < trajectory.timesMs.length; index += stride) {
      parts.push(`${x(trajectory.timesMs[index] as number).toFixed(2)},${y(trajectory.evidence[index] as number).toFixed(2)}`);
    }
    const lastIndex = trajectory.timesMs.length - 1;
    if (lastIndex % stride !== 0) {
      parts.push(`${x(trajectory.timesMs[lastIndex] as number).toFixed(2)},${y(trajectory.evidence[lastIndex] as number).toFixed(2)}`);
    }
    return parts.join(' ');
    // x and y are deterministic linear scales rebuilt each render from the same data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trajectory, stride, xMax, upper, lower]);

  const xTicks = x.ticks(6);
  const yTicks = y.ticks(5);
  const endX = x(finishedAt);
  const endY = y(trajectory.evidence[trajectory.evidence.length - 1] as number);
  const decisionTime = trajectory.decisionTimeMs;
  const reactionTime = decisionTime === null ? null : decisionTime + data.nonDecisionTimeMs;
  const label =
    trajectory.choice === 'timeout'
      ? `Single-trial evidence trajectory that timed out at ${fmt(finishedAt, 0)} milliseconds without reaching either boundary at plus or minus ${fmt(upper, 2)}. Final evidence ${fmt(trajectory.evidence[trajectory.evidence.length - 1] as number, 3)}.`
      : `Single-trial evidence trajectory from starting evidence ${fmt(data.startingEvidence, 3)} reaching the ${trajectory.choice} boundary at ${fmt(decisionTime ?? 0, 0)} milliseconds decision time. With non-decision time ${fmt(data.nonDecisionTimeMs, 0)} milliseconds, total reaction time is ${fmt(reactionTime ?? 0, 0)} milliseconds.`;

  return (
    <svg
      data-testid="ddm-trajectory-plot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${TRAJ_WIDTH} ${TRAJ_HEIGHT}`}
      className={cn('block h-auto w-full', className)}
    >
      <rect x={plotLeft} y={plotTop} width={plotRight - plotLeft} height={plotBottom - plotTop} fill="var(--viz-surface)" />

      {/* Decision-time / non-decision-time bar above the plot. */}
      <text x={plotLeft} y={16} className={TICK_LABEL}>
        Time composition · trial 1
      </text>
      {decisionTime !== null && reactionTime !== null ? (
        <>
          <rect x={x(0)} y={24} width={Math.max(1, x(decisionTime) - x(0))} height={12} className="fill-[var(--viz-node-jade)]" />
          <rect x={x(decisionTime)} y={24} width={Math.max(1, x(reactionTime) - x(decisionTime))} height={12} className="fill-[var(--viz-signal)]" />
          <text x={x(decisionTime) + 4} y={53} className={TICK_LABEL}>
            DT {fmt(decisionTime, 0)} ms · non-decision {fmt(data.nonDecisionTimeMs, 0)} ms → RT {fmt(reactionTime, 0)} ms
          </text>
        </>
      ) : (
        <>
          <rect x={x(0)} y={24} width={Math.max(1, x(finishedAt) - x(0))} height={12} className="fill-[var(--viz-node-inhib)]" fillOpacity={0.6} />
          <text x={x(0) + 4} y={53} className={TICK_LABEL}>
            Timed out at {fmt(finishedAt, 0)} ms · no decision time or reaction time reported
          </text>
        </>
      )}

      {yTicks.map((tick) => (
        <g key={`ty-${tick}`}>
          <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} className="stroke-[var(--viz-line)]" />
          <text x={plotLeft - 9} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
            {fmt(tick, 2)}
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <g key={`tx-${tick}`}>
          <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 5} className="stroke-[var(--viz-line-strong)]" />
          <text x={x(tick)} y={plotBottom + 20} textAnchor="middle" className={TICK_LABEL}>
            {fmt(tick, 0)}
          </text>
        </g>
      ))}

      {/* Decision boundaries and zero line. */}
      <line x1={plotLeft} x2={plotRight} y1={y(0)} y2={y(0)} className="stroke-[var(--viz-line)]" strokeDasharray="2 4" />
      <line x1={plotLeft} x2={plotRight} y1={y(upper)} y2={y(upper)} className="stroke-[var(--viz-signal)]" strokeWidth={1.6} />
      <line x1={plotLeft} x2={plotRight} y1={y(lower)} y2={y(lower)} className="stroke-[var(--viz-node-jade)]" strokeWidth={1.6} />
      <text x={plotRight - 4} y={y(upper) - 6} textAnchor="end" className={TICK_LABEL}>
        Upper boundary +a = {fmt(upper, 2)}
      </text>
      <text x={plotRight - 4} y={y(lower) + 15} textAnchor="end" className={TICK_LABEL}>
        Lower boundary −a = {fmt(lower, 2)}
      </text>

      <polyline points={points} fill="none" className="stroke-[var(--viz-node)]" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(0)} cy={y(trajectory.evidence[0] as number)} r={4.5} className="fill-[var(--viz-node)]" stroke="var(--viz-surface)" strokeWidth={1.5} />
      <text x={x(0) + 8} y={y(trajectory.evidence[0] as number) - 8} className={TICK_LABEL}>
        x(0) = {fmt(trajectory.evidence[0] as number, 3)}
      </text>
      <circle
        cx={endX}
        cy={endY}
        r={5}
        className={trajectory.choice === 'timeout' ? 'fill-[var(--viz-surface)] stroke-[var(--viz-node)]' : 'fill-[var(--viz-signal)] stroke-[var(--viz-node)]'}
        strokeWidth={1.8}
      />
      <text
        x={Math.min(endX + 8, plotRight - 8)}
        y={
          trajectory.choice === 'upper'
            ? Math.min(endY + 20, plotBottom - 8)
            : Math.max(endY - 10, plotTop + 14)
        }
        textAnchor={endX > plotRight - 140 ? 'end' : 'start'}
        className={TICK_LABEL}
      >
        {trajectory.choice === 'timeout' ? 'Timeout · no boundary reached' : `${trajectory.choice === 'upper' ? 'Upper' : 'Lower'} decision · ${fmt(decisionTime ?? 0, 0)} ms`}
      </text>

      <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
      <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
      <text x={(plotLeft + plotRight) / 2} y={TRAJ_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
        Time (ms)
      </text>
      <text x={16} y={(plotTop + plotBottom) / 2} textAnchor="middle" transform={`rotate(-90 16 ${(plotTop + plotBottom) / 2})`} className={AXIS_LABEL}>
        Evidence x
      </text>
    </svg>
  );
}

/* ------------------------------------------------------- time distributions */

const HIST_WIDTH = 880;
const HIST_PANEL_HEIGHT = 160;
const HIST_MARGIN = { top: 22, right: 26, bottom: 36, left: 62 };
const HIST_GAP = 48;

interface Histogram {
  readonly min: number;
  readonly max: number;
  readonly binWidth: number;
  readonly counts: readonly number[];
}

function buildHistogram(values: readonly number[], binCount: number): Histogram | null {
  if (values.length === 0) return null;
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < 1e-9) {
    const pad = Math.max(1, Math.abs(min) * 0.05);
    min -= pad;
    max += pad;
  }
  const binWidth = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);
  for (const value of values) {
    const index = Math.min(binCount - 1, Math.max(0, Math.floor((value - min) / binWidth)));
    counts[index] = (counts[index] as number) + 1;
  }
  return { min, max, binWidth, counts };
}

export function DdmDistributionsPlot({
  result,
  className,
}: {
  readonly result: DdmSimulationResult;
  readonly className?: string;
}) {
  const data = result.data;
  const completed = data.trials.filter((trial) => trial.choice !== 'timeout');
  const rtValues = completed.map((trial) => trial.reactionTimeMs as number);
  const dtValues = completed.map((trial) => trial.decisionTimeMs as number);
  const rtHistogram = useMemo(() => buildHistogram(rtValues, 18), [rtValues]);
  const dtHistogram = useMemo(() => buildHistogram(dtValues, 18), [dtValues]);
  const panels = [
    { key: 'rt', title: 'Reaction time · completed trials only', unit: 'ms', values: rtValues, histogram: rtHistogram, color: 'fill-[var(--viz-signal)]' },
    { key: 'dt', title: 'Decision time · completed trials only', unit: 'ms', values: dtValues, histogram: dtHistogram, color: 'fill-[var(--viz-node-jade)]' },
  ];
  const totalHeight = HIST_MARGIN.top + HIST_MARGIN.bottom + panels.length * HIST_PANEL_HEIGHT + (panels.length - 1) * HIST_GAP;
  const timeoutCount = data.trials.length - completed.length;
  const label = `Histograms of reaction time and decision time for the ${completed.length} completed trials only; ${timeoutCount} timeout ${timeoutCount === 1 ? 'trial is' : 'trials are'} excluded. ${
    rtValues.length > 0
      ? `Reaction times span ${fmt(Math.min(...rtValues), 0)} to ${fmt(Math.max(...rtValues), 0)} milliseconds; decision times span ${fmt(Math.min(...dtValues), 0)} to ${fmt(Math.max(...dtValues), 0)} milliseconds.`
      : 'No trial completed, so no distribution is plotted.'
  }`;

  return (
    <svg
      data-testid="ddm-distribution-plot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${HIST_WIDTH} ${totalHeight}`}
      className={cn('block h-auto w-full', className)}
    >
      {panels.map((panel, panelIndex) => {
        const plotLeft = HIST_MARGIN.left;
        const plotRight = HIST_WIDTH - HIST_MARGIN.right;
        const panelTop = HIST_MARGIN.top + panelIndex * (HIST_PANEL_HEIGHT + HIST_GAP);
        const plotBottom = panelTop + HIST_PANEL_HEIGHT;
        const histogram = panel.histogram;
        const maxCount = histogram ? Math.max(1, ...histogram.counts) : 1;
        const x = histogram
          ? scaleLinear().domain([histogram.min, histogram.max]).range([plotLeft, plotRight])
          : scaleLinear().domain([0, 1]).range([plotLeft, plotRight]);
        return (
          <g key={panel.key}>
            <text x={plotLeft} y={panelTop - 8} className={TICK_LABEL}>
              {panel.title} (n = {panel.values.length})
            </text>
            <rect x={plotLeft} y={panelTop} width={plotRight - plotLeft} height={HIST_PANEL_HEIGHT} fill="var(--viz-surface)" />
            {histogram ? (
              <>
                {histogram.counts.map((count, binIndex) => {
                  if (count === 0) return null;
                  const barX1 = x(histogram.min + binIndex * histogram.binWidth);
                  const barX2 = x(histogram.min + (binIndex + 1) * histogram.binWidth);
                  const barHeight = (count / maxCount) * (HIST_PANEL_HEIGHT - 12);
                  return (
                    <rect
                      key={binIndex}
                      x={barX1 + 0.6}
                      y={plotBottom - barHeight}
                      width={Math.max(1, barX2 - barX1 - 1.2)}
                      height={barHeight}
                      className={panel.color}
                      fillOpacity={0.85}
                    />
                  );
                })}
                {x.ticks(6).map((tick) => (
                  <g key={`hx-${tick}`}>
                    <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 4} className="stroke-[var(--viz-line-strong)]" />
                    <text x={x(tick)} y={plotBottom + 17} textAnchor="middle" className={TICK_LABEL}>
                      {fmt(tick, 0)}
                    </text>
                  </g>
                ))}
                <text x={plotRight} y={panelTop + 14} textAnchor="end" className={TICK_LABEL}>
                  bin {fmt(histogram.binWidth, 1)} ms
                </text>
              </>
            ) : (
              <text x={(plotLeft + plotRight) / 2} y={panelTop + HIST_PANEL_HEIGHT / 2 + 4} textAnchor="middle" className={TICK_LABEL}>
                No completed trials · timeouts are not included
              </text>
            )}
            <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
            <line x1={plotLeft} x2={plotLeft} y1={panelTop} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
            <text x={(plotLeft + plotRight) / 2} y={plotBottom + 30} textAnchor="middle" className={AXIS_LABEL}>
              {panel.unit}
            </text>
            <text x={plotLeft - 8} y={panelTop + 12} textAnchor="end" className={TICK_LABEL}>
              {maxCount}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
