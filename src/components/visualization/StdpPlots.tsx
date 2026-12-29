import { useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import type { StdpParameters, StdpSimulationResult } from '@/engine';
import { stdpDeltaWeight } from '@/engine/synapses/stdp';
import { cn } from '@/utils/cn';

/**
 * STDP visualizations. Every curve and marker is computed from the model
 * functions (stdpDeltaWeight) or read from a completed result; nothing here
 * calls the simulation or invents data.
 */

const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.08em] uppercase';
const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px]';

const POTENTIATION_COLOR = 'var(--viz-signal)';
const DEPRESSION_COLOR = 'var(--viz-node-jade)';
const INK_COLOR = 'var(--viz-node)';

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

/* --------------------------------------------------------- learning window */

interface StdpLearningWindowPlotProps {
  readonly params: StdpParameters;
  /** Current single-pair Δt (ms) for the marker, or null when unavailable. */
  readonly deltaTMs: number | null;
  readonly className?: string;
}

const WINDOW_WIDTH = 660;
const WINDOW_HEIGHT = 300;
const WINDOW_MARGIN = { top: 24, right: 22, bottom: 50, left: 64 };

/** Live plot of Δw(Δt) over −100..+100 ms generated from stdpDeltaWeight. */
export function StdpLearningWindowPlot({ params, deltaTMs, className }: StdpLearningWindowPlotProps) {
  const windowMs = 100;
  const ruleValid =
    Number.isFinite(params.aPlus) &&
    Number.isFinite(params.aMinus) &&
    Number.isFinite(params.tauPlusMs) &&
    Number.isFinite(params.tauMinusMs) &&
    params.aPlus > 0 &&
    params.aMinus > 0 &&
    params.tauPlusMs > 0 &&
    params.tauMinusMs > 0;

  const { x, y, positivePath, negativePath, sampleCount } = useMemo(() => {
    const safe = {
      ...params,
      aPlus: ruleValid ? params.aPlus : 0.05,
      aMinus: ruleValid ? params.aMinus : 0.05,
      tauPlusMs: ruleValid ? params.tauPlusMs : 20,
      tauMinusMs: ruleValid ? params.tauMinusMs : 20,
    };
    const yMin = -safe.aMinus * 1.12;
    const yMax = safe.aPlus * 1.12;
    const xScale = scaleLinear()
      .domain([-windowMs, windowMs])
      .range([WINDOW_MARGIN.left, WINDOW_WIDTH - WINDOW_MARGIN.right]);
    const yScale = scaleLinear()
      .domain([yMin, yMax])
      .range([WINDOW_HEIGHT - WINDOW_MARGIN.bottom, WINDOW_MARGIN.top]);
    const step = 0.5;
    const positive: string[] = [];
    const negative: string[] = [];
    let samples = 0;
    for (let t = -windowMs; t <= windowMs + 1e-9; t += step) {
      const value = stdpDeltaWeight(t, safe);
      if (!Number.isFinite(value)) continue;
      const point = `${xScale(t).toFixed(2)},${yScale(value).toFixed(2)}`;
      if (t > 0) positive.push(point);
      else if (t < 0) negative.push(point);
      samples += 1;
    }
    return {
      x: xScale,
      y: yScale,
      positivePath: positive.join(' '),
      negativePath: negative.join(' '),
      sampleCount: samples,
    };
  }, [params, ruleValid]);

  if (!ruleValid) {
    return (
      <div className={cn('px-4 py-8 text-sm leading-relaxed text-ink-soft', className)}>
        The learning window is unavailable until A+, A−, τ+, and τ− are finite and greater than zero.
      </div>
    );
  }

  const plotLeft = WINDOW_MARGIN.left;
  const plotRight = WINDOW_WIDTH - WINDOW_MARGIN.right;
  const plotTop = WINDOW_MARGIN.top;
  const plotBottom = WINDOW_HEIGHT - WINDOW_MARGIN.bottom;
  const xTicks = x.ticks(4);
  const yTicks = y.ticks(4);
  const zeroY = y(0);
  const zeroX = x(0);
  const marker =
    deltaTMs !== null && Number.isFinite(deltaTMs) && Math.abs(deltaTMs) <= windowMs
      ? (() => {
          const dw = stdpDeltaWeight(deltaTMs, params);
          return Number.isFinite(dw)
            ? { cx: x(deltaTMs), cy: y(dw), dw }
            : null;
        })()
      : null;

  const readable = `STDP learning window Δw against spike timing Δt from minus 100 to plus 100 milliseconds, computed from the current parameters. A+ = ${fmt(params.aPlus, 3)}, τ+ = ${fmt(params.tauPlusMs, 1)} ms; A− = ${fmt(params.aMinus, 3)}, τ− = ${fmt(params.tauMinusMs, 1)} ms. Pre-before-post timings (Δt > 0) produce potentiation up to +${fmt(params.aPlus, 3)}; post-before-pre timings (Δt < 0) produce depression down to −${fmt(params.aMinus, 3)}; Δt = 0 gives zero change.${marker && deltaTMs !== null ? ` Current pair: Δt = ${signed(deltaTMs)} ms, Δw = ${signed(marker.dw, 4)}.` : ''}`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${WINDOW_WIDTH} ${WINDOW_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="stdp-learning-window"
          className="h-auto w-full min-w-[520px]"
        >
          {yTicks.map((tick) => (
            <g key={`y-${tick}`}>
              <line
                x1={plotLeft}
                x2={plotRight}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--viz-line)"
                strokeWidth={1}
              />
              <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                {fmt(tick, 3)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <g key={`x-${tick}`}>
              <line
                x1={x(tick)}
                x2={x(tick)}
                y1={plotTop}
                y2={plotBottom}
                stroke="var(--viz-line)"
                strokeWidth={1}
              />
              <text x={x(tick)} y={plotBottom + 18} textAnchor="middle" className={TICK_LABEL}>
                {tick > 0 ? `+${tick}` : tick}
              </text>
            </g>
          ))}

          {/* Zero lines */}
          <line x1={plotLeft} x2={plotRight} y1={zeroY} y2={zeroY} stroke="var(--viz-line-strong)" strokeWidth={1} />
          <line x1={zeroX} x2={zeroX} y1={plotTop} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1} strokeDasharray="3 3" />

          {/* Axes */}
          <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />
          <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />

          <polyline points={positivePath} fill="none" stroke={POTENTIATION_COLOR} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={negativePath} fill="none" stroke={DEPRESSION_COLOR} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />

          {marker ? (
            <g>
              <line x1={marker.cx} x2={marker.cx} y1={marker.cy} y2={zeroY} stroke={INK_COLOR} strokeWidth={1} strokeDasharray="2 3" />
              <circle cx={marker.cx} cy={marker.cy} r={5} fill={INK_COLOR} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <text
                x={marker.cx > (plotLeft + plotRight) / 2 ? marker.cx - 9 : marker.cx + 9}
                y={Math.max(plotTop + 12, marker.cy - 9)}
                textAnchor={marker.cx > (plotLeft + plotRight) / 2 ? 'end' : 'start'}
                className="fill-[var(--viz-node)] font-mono text-[11px]"
              >
                Δt {deltaTMs !== null ? signed(deltaTMs, 1) : ''} ms · Δw {signed(marker.dw, 4)}
              </text>
            </g>
          ) : null}

          {/* Axis labels */}
          <text x={(plotLeft + plotRight) / 2} y={WINDOW_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
            Δt = t_post − t_pre (ms)
          </text>
          <text
            x={16}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            Weight change Δw
          </text>

          {/* Region annotations */}
          <text x={plotRight - 4} y={plotTop + 12} textAnchor="end" className="fill-[var(--viz-signal)] font-mono text-[10px]">
            POTENTIATION (pre → post)
          </text>
          <text x={plotLeft + 4} y={plotBottom - 18} textAnchor="start" className="fill-[var(--jade-text)] font-mono text-[10px]">
            DEPRESSION (post → pre)
          </text>
        </svg>
      </div>
      <p className="border-t border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
        {sampleCount} samples · A+ {fmt(params.aPlus, 3)} · τ+ {fmt(params.tauPlusMs, 1)} ms · A− {fmt(params.aMinus, 3)} · τ− {fmt(params.tauMinusMs, 1)} ms
      </p>
    </div>
  );
}

/* ------------------------------------------------------------- single pair */

interface SinglePairTimelineProps {
  readonly params: StdpParameters;
  readonly className?: string;
}

const TIMELINE_WIDTH = 660;
const TIMELINE_HEIGHT = 168;
const TIMELINE_MARGIN = { top: 34, right: 22, bottom: 42, left: 30 };

/** Timeline of the current single presynaptic and postsynaptic spike with the Δt bracket. */
export function SinglePairTimeline({ params, className }: SinglePairTimelineProps) {
  const windowMs = 100;
  const valid =
    Number.isFinite(params.preSpikeMs) &&
    Number.isFinite(params.postSpikeMs) &&
    params.preSpikeMs >= 0 &&
    params.preSpikeMs <= windowMs &&
    params.postSpikeMs >= 0 &&
    params.postSpikeMs <= windowMs;
  if (!valid) {
    return (
      <div className={cn('px-4 py-6 text-sm leading-relaxed text-ink-soft', className)}>
        Spike markers appear when both spike times lie between 0 and {windowMs} ms.
      </div>
    );
  }
  const x = scaleLinear()
    .domain([0, windowMs])
    .range([TIMELINE_MARGIN.left, TIMELINE_WIDTH - TIMELINE_MARGIN.right]);
  const axisY = TIMELINE_HEIGHT - TIMELINE_MARGIN.bottom + 12;
  const preX = x(params.preSpikeMs);
  const postX = x(params.postSpikeMs);
  const deltaT = params.postSpikeMs - params.preSpikeMs;
  const ticks = [0, 20, 40, 60, 80, 100];
  const midX = (preX + postX) / 2;
  const bracketY = 104;

  const readable = `Single-pair timeline from 0 to 100 milliseconds. Presynaptic spike at ${fmt(params.preSpikeMs, 2)} milliseconds (orange marker); postsynaptic spike at ${fmt(params.postSpikeMs, 2)} milliseconds (jade marker). Timing difference Δt = t_post minus t_pre = ${signed(deltaT, 2)} milliseconds.${deltaT === 0 ? ' Spikes coincide, so this convention gives zero change.' : ''}`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${TIMELINE_WIDTH} ${TIMELINE_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="stdp-spike-timeline"
          className="h-auto w-full min-w-[480px]"
        >
          {/* Time axis */}
          <line
            x1={x(0)}
            x2={x(windowMs)}
            y1={axisY}
            y2={axisY}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.2}
          />
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={x(tick)} x2={x(tick)} y1={axisY - 5} y2={axisY + 5} stroke="var(--viz-line-strong)" strokeWidth={1} />
              <text x={x(tick)} y={axisY + 20} textAnchor="middle" className={TICK_LABEL}>
                {tick} ms
              </text>
            </g>
          ))}

          {/* Δt bracket */}
          <line x1={preX} x2={postX} y1={bracketY} y2={bracketY} stroke={INK_COLOR} strokeWidth={1.4} />
          <line x1={preX} x2={preX} y1={bracketY - 5} y2={bracketY + 5} stroke={INK_COLOR} strokeWidth={1.4} />
          <line x1={postX} x2={postX} y1={bracketY - 5} y2={bracketY + 5} stroke={INK_COLOR} strokeWidth={1.4} />
          <text
            x={midX}
            y={bracketY + (deltaT === 0 ? 20 : -9)}
            textAnchor="middle"
            className="fill-[var(--viz-node)] font-mono text-[11px]"
          >
            Δt = {signed(deltaT, 2)} ms{deltaT === 0 ? ' · no change' : ''}
          </text>

          {/* Presynaptic spike */}
          <g>
            <line x1={preX} x2={preX} y1={42} y2={axisY} stroke={POTENTIATION_COLOR} strokeWidth={2.4} />
            <circle cx={preX} cy={42} r={5.5} fill={POTENTIATION_COLOR} stroke="var(--viz-surface)" strokeWidth={1.5} />
            <text
              x={preX + (preX > TIMELINE_WIDTH - 150 ? -9 : 9)}
              y={30}
              textAnchor={preX > TIMELINE_WIDTH - 150 ? 'end' : 'start'}
              className="fill-[var(--viz-signal)] font-mono text-[11px]"
            >
              pre · {fmt(params.preSpikeMs, 2)} ms
            </text>
          </g>

          {/* Postsynaptic spike */}
          <g>
            <line x1={postX} x2={postX} y1={42} y2={axisY} stroke={DEPRESSION_COLOR} strokeWidth={2.4} />
            <circle cx={postX} cy={42} r={5.5} fill={DEPRESSION_COLOR} stroke="var(--viz-surface)" strokeWidth={1.5} />
            <text
              x={postX + (postX > TIMELINE_WIDTH - 150 ? -9 : 9)}
              y={58}
              textAnchor={postX > TIMELINE_WIDTH - 150 ? 'end' : 'start'}
              className="fill-[var(--jade-text)] font-mono text-[11px]"
            >
              post · {fmt(params.postSpikeMs, 2)} ms
            </text>
          </g>
        </svg>
      </div>
      <p className="border-t border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
        Pre spike · orange · postsynaptic spike · jade · Δt = t_post − t_pre
      </p>
    </div>
  );
}

/* --------------------------------------------------------- protocol trace */

interface StdpProtocolPlotProps {
  readonly result: StdpSimulationResult | null;
  readonly className?: string;
}

const TRACE_WIDTH = 880;
const TRACE_HEIGHT = 280;
const TRACE_MARGIN = { top: 26, right: 24, bottom: 52, left: 68 };

/** Weight across the multi-pair protocol, read from weightTraceTimesMs / weightTraceWeights. */
export function StdpProtocolPlot({ result, className }: StdpProtocolPlotProps) {
  const plot = useMemo(() => {
    if (!result) return null;
    const data = result.data;
    const times = data.weightTraceTimesMs;
    const weights = data.weightTraceWeights;
    if (times.length === 0 || times.length !== weights.length) return null;
    const params = data.modelParameters;
    const xMax = Math.max(data.durationMs, 1);
    const values = [...weights, params.minWeight, params.maxWeight];
    const low = Math.min(...values);
    const high = Math.max(...values);
    const pad = Math.max((high - low) * 0.12, 0.02);
    const x = scaleLinear()
      .domain([0, xMax])
      .range([TRACE_MARGIN.left, TRACE_WIDTH - TRACE_MARGIN.right]);
    const y = scaleLinear()
      .domain([Math.max(0, low - pad), high + pad])
      .nice(4)
      .range([TRACE_HEIGHT - TRACE_MARGIN.bottom, TRACE_MARGIN.top]);
    const path = times
      .map((time, index) => `${index === 0 ? 'M' : 'L'}${x(time).toFixed(2)},${y(weights[index] as number).toFixed(2)}`)
      .join(' ');
    // Step-like segments make the held weight between pair events easier to read.
    const stepPath = times
      .map((time, index) => {
        const previousWeight = weights[Math.max(0, index - 1)] as number;
        const weight = weights[index] as number;
        return `L${x(time).toFixed(2)},${y(previousWeight).toFixed(2)} L${x(time).toFixed(2)},${y(weight).toFixed(2)}`;
      })
      .slice(1)
      .join(' ');
    void path;
    const polyline = `M${x(times[0] as number).toFixed(2)},${y(weights[0] as number).toFixed(2)} ${stepPath}`;
    const pairMarks = data.pairs.map((pair) => ({
      timeMs: pair.eventTimeMs,
      classification: pair.classification,
    }));
    return { data, times, weights, params, x, y, polyline, pairMarks, xMax };
  }, [result]);

  if (!result || !plot) {
    return (
      <div
        data-testid="stdp-protocol-empty"
        className={cn('px-5 py-10 text-sm leading-relaxed text-ink-soft', className)}
      >
        No protocol run yet. Select <span className="font-medium text-ink">Run</span> to apply every
        pre × post spike pair and draw the weight across the 0–100 ms protocol window.
      </div>
    );
  }

  const { data, params, x, y, polyline, pairMarks, xMax } = plot;
  const plotLeft = TRACE_MARGIN.left;
  const plotRight = TRACE_WIDTH - TRACE_MARGIN.right;
  const plotTop = TRACE_MARGIN.top;
  const plotBottom = TRACE_HEIGHT - TRACE_MARGIN.bottom;
  const xTicks = x.ticks(5);
  const yTicks = y.ticks(4);
  const lastIndex = plot.times.length - 1;
  const lastX = x(plot.times[lastIndex] as number);
  const lastY = y(plot.weights[lastIndex] as number);

  const readable = `Protocol weight trace for the all-to-all multi-pair experiment. Weight starts at ${fmt(data.protocolWeightBefore, 4)} and ends at ${fmt(data.protocolWeightAfter, 4)} after ${data.pairCount} pairs over 0 to ${fmt(data.durationMs, 1)} milliseconds. ${data.potentiationPairs} potentiation pairs, ${data.depressionPairs} depression pairs, ${data.zeroPairs} zero-change pairs, ${data.clippedPairs} clipped at the weight bounds.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${TRACE_WIDTH} ${TRACE_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="stdp-protocol-trace"
          className="h-auto w-full min-w-[560px]"
        >
          {yTicks.map((tick) => (
            <g key={`y-${tick}`}>
              <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} stroke="var(--viz-line)" strokeWidth={1} />
              <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                {fmt(tick, 3)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <line key={`x-${tick}`} x1={x(tick)} x2={x(tick)} y1={plotTop} y2={plotBottom} stroke="var(--viz-line)" strokeWidth={1} />
          ))}
          {xTicks.map((tick) => (
            <text key={`xl-${tick}`} x={x(tick)} y={plotBottom + 18} textAnchor="middle" className={TICK_LABEL}>
              {fmt(tick, 1)}
            </text>
          ))}

          {/* Weight bounds */}
          <line x1={plotLeft} x2={plotRight} y1={y(params.maxWeight)} y2={y(params.maxWeight)} stroke="var(--viz-line-strong)" strokeWidth={1} strokeDasharray="5 4" />
          <line x1={plotLeft} x2={plotRight} y1={y(params.minWeight)} y2={y(params.minWeight)} stroke="var(--viz-line-strong)" strokeWidth={1} strokeDasharray="5 4" />
          <text x={plotRight - 4} y={y(params.maxWeight) - 5} textAnchor="end" className={TICK_LABEL}>
            w_max {fmt(params.maxWeight, 2)}
          </text>
          <text x={plotRight - 4} y={y(params.minWeight) + 14} textAnchor="end" className={TICK_LABEL}>
            w_min {fmt(params.minWeight, 2)}
          </text>

          {/* Axes */}
          <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />
          <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />

          {/* Pair event markers along the axis */}
          {pairMarks.map((pair, index) => (
            <line
              key={`pair-${index}`}
              x1={x(pair.timeMs)}
              x2={x(pair.timeMs)}
              y1={plotBottom}
              y2={plotBottom - 9}
              stroke={
                pair.classification === 'potentiation'
                  ? POTENTIATION_COLOR
                  : pair.classification === 'depression'
                    ? DEPRESSION_COLOR
                    : 'var(--viz-label)'
              }
              strokeWidth={2.2}
            >
              <title>
                {`Pair applied at ${fmt(pair.timeMs, 2)} ms (${pair.classification})`}
              </title>
            </line>
          ))}

          <path d={polyline} fill="none" stroke={INK_COLOR} strokeWidth={2} strokeLinejoin="round" />
          <circle cx={lastX} cy={lastY} r={5} fill={INK_COLOR} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <text
            x={Math.min(lastX, plotRight - 4)}
            y={Math.max(plotTop + 12, lastY - 10)}
            textAnchor={lastX > plotRight - 90 ? 'end' : 'start'}
            className="fill-[var(--viz-node)] font-mono text-[11px]"
          >
            w = {fmt(data.protocolWeightAfter, 4)}
          </text>

          <text x={(plotLeft + plotRight) / 2} y={TRACE_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
            Protocol time (ms)
          </text>
          <text
            x={16}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            Weight w
          </text>
          <text x={plotRight} y={plotTop - 10} textAnchor="end" className={TICK_LABEL}>
            window {(xMax / 1000).toFixed(3)} s · {pairMarks.length} pairs · all-to-all
          </text>
        </svg>
      </div>
      <p className="border-t border-line px-4 py-2 text-[11px] leading-relaxed text-muted">
        <span className="font-mono text-[10px] uppercase tracking-[0.08em]">Pair ticks along the axis</span> ·{' '}
        <span className="text-[var(--viz-signal)]">potentiation</span> ·{' '}
        <span className="text-[var(--jade-text)]">depression</span> · zero change. Weight is held between
        pair events and clipped to bounds after each pair.
      </p>
    </div>
  );
}
