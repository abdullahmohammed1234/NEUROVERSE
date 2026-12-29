import { useId, useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import type { LifParameters, LifSimulationResult } from '@/engine';
import { cn } from '@/utils/cn';

/**
 * Computed LIF plots. These components only draw data they are given:
 * - The membrane and current plots read the actual result arrays.
 * - Before a run they draw labeled parameter markers and an empty state.
 * They never call the model or invent a curve.
 */

const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.08em] uppercase';
const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[12px]';
const GRID_STROKE = 'var(--viz-line)';
const AXIS_STROKE = 'var(--viz-line-strong)';

function fmt(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function safeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

function paddedDomain(min: number, max: number, pad: number, fallbackSpan = 20): [number, number] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [-fallbackSpan / 2, fallbackSpan / 2];
  if (max - min < 1e-9) {
    return [min - fallbackSpan / 2, max + fallbackSpan / 2];
  }
  const span = max - min;
  return [min - span * pad, max + span * pad];
}

/* ------------------------------------------------------- Membrane potential */

interface MembranePotentialPlotProps {
  /** Current parameters (used for the empty axis preview). Result params win when a result exists. */
  params: LifParameters;
  result: LifSimulationResult | null;
  durationMs: number;
  /** Reveal the trace up to this simulation time (ms). Null shows the full trace. */
  revealMs: number | null;
  className?: string;
}

const MEMBRANE_WIDTH = 880;
const MEMBRANE_HEIGHT = 340;
const MEMBRANE_MARGIN = { top: 26, right: 26, bottom: 48, left: 70 };

export function MembranePotentialPlot({
  params,
  result,
  durationMs,
  revealMs,
  className,
}: MembranePotentialPlotProps) {
  const rawId = useId();
  const clipId = `membrane-clip-${safeId(rawId)}`;
  const plotParams = result ? result.data.modelParameters : params;
  const xMax = result ? result.data.durationMs : durationMs;
  const x = scaleLinear().domain([0, xMax > 0 ? xMax : 1]).range([MEMBRANE_MARGIN.left, MEMBRANE_WIDTH - MEMBRANE_MARGIN.right]);

  const { y, dataMin, dataMax } = useMemo(() => {
    const values = [plotParams.restingPotential, plotParams.threshold, plotParams.resetPotential];
    if (result) {
      const voltages = result.data.voltages;
      if (voltages.length > 0) {
        values.push(Math.min(...voltages.map((value) => value)), Math.max(...voltages.map((value) => value)));
      }
    }
    const min = Math.min(...values);
    const max = Math.max(...values);
    const [low, high] = paddedDomain(min, max, 0.12, 20);
    return {
      y: scaleLinear().domain([low, high]).nice(5).range([MEMBRANE_HEIGHT - MEMBRANE_MARGIN.bottom, MEMBRANE_MARGIN.top]),
      dataMin: min,
      dataMax: max,
    };
  }, [plotParams, result]);

  const plotLeft = MEMBRANE_MARGIN.left;
  const plotRight = MEMBRANE_WIDTH - MEMBRANE_MARGIN.right;
  const plotTop = MEMBRANE_MARGIN.top;
  const plotBottom = MEMBRANE_HEIGHT - MEMBRANE_MARGIN.bottom;
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(5);

  const tracePoints = useMemo(() => {
    if (!result) return '';
    const { times, voltages } = result.data;
    const parts: string[] = [];
    for (let index = 0; index < times.length; index += 1) {
      parts.push(`${x(times[index] as number).toFixed(2)},${y(voltages[index] as number).toFixed(2)}`);
    }
    return parts.join(' ');
  }, [result, x, y]);

  const reveal = result ? (revealMs === null ? result.data.durationMs : Math.min(Math.max(revealMs, 0), result.data.durationMs)) : null;
  const revealX = reveal === null ? plotRight : x(reveal);
  const showCursor = result !== null && reveal !== null && reveal < result.data.durationMs - 1e-9;

  const thresholdY = y(plotParams.threshold);
  const restY = y(plotParams.restingPotential);
  const resetY = y(plotParams.resetPotential);

  const readable = result
    ? `Simulated membrane potential for the leaky integrate-and-fire neuron from 0 to ${fmt(result.data.durationMs, 1)} milliseconds. ${result.data.spikeCount} spikes. Membrane potential ranges from ${fmt(dataMin, 1)} to ${fmt(dataMax, 1)} millivolts. Dashed line marks threshold at ${fmt(plotParams.threshold, 1)} millivolts; dotted lines mark resting potential ${fmt(plotParams.restingPotential, 1)} millivolts and reset potential ${fmt(plotParams.resetPotential, 1)} millivolts.`
    : `Membrane potential axes from 0 to ${fmt(xMax, 1)} milliseconds. No simulation has run yet. Parameter markers show threshold at ${fmt(plotParams.threshold, 1)} millivolts, resting potential at ${fmt(plotParams.restingPotential, 1)} millivolts, and reset potential at ${fmt(plotParams.resetPotential, 1)} millivolts.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${MEMBRANE_WIDTH} ${MEMBRANE_HEIGHT}`}
          role="img"
          aria-label={readable}
          className="h-auto w-full min-w-[640px]"
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={plotLeft} y={plotTop} width={Math.max(0, revealX - plotLeft)} height={plotBottom - plotTop} />
            </clipPath>
          </defs>

          {/* Horizontal grid */}
          {yTicks.map((tick) => (
            <line key={`mgrid-${tick}`} x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} stroke={GRID_STROKE} strokeWidth="1" />
          ))}

          {/* Axes */}
          <g stroke={AXIS_STROKE} strokeWidth="1.2">
            <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} />
            <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} />
          </g>

          {/* X ticks */}
          {xTicks.map((tick) => (
            <g key={`mxtick-${tick}`}>
              <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 5} stroke={AXIS_STROKE} strokeWidth="1.2" />
              <text x={x(tick)} y={plotBottom + 20} textAnchor="middle" className={TICK_LABEL}>
                {fmt(tick, 1)}
              </text>
            </g>
          ))}

          {/* Y ticks */}
          {yTicks.map((tick) => (
            <g key={`mytick-${tick}`}>
              <line x1={plotLeft - 5} x2={plotLeft} y1={y(tick)} y2={y(tick)} stroke={AXIS_STROKE} strokeWidth="1.2" />
              <text x={plotLeft - 10} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                {fmt(tick, 1)}
              </text>
            </g>
          ))}

          {/* Axis titles */}
          <text x={(plotLeft + plotRight) / 2} y={MEMBRANE_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
            Time (ms)
          </text>
          <text
            x={18}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 18 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            Membrane potential (mV)
          </text>

          {/* Reference lines */}
          <line x1={plotLeft} x2={plotRight} y1={thresholdY} y2={thresholdY} stroke="var(--viz-signal)" strokeWidth="1.3" strokeDasharray="6 5" />
          <line x1={plotLeft} x2={plotRight} y1={restY} y2={restY} stroke={AXIS_STROKE} strokeWidth="1" strokeDasharray="2 4" />
          <line x1={plotLeft} x2={plotRight} y1={resetY} y2={resetY} stroke="var(--viz-node-jade)" strokeWidth="1.1" strokeDasharray="3 3" />

          <text x={plotRight - 4} y={thresholdY - 7} textAnchor="end" className="fill-[var(--viz-signal)] font-mono text-[12px]">
            V_th = {fmt(plotParams.threshold, 1)} mV
          </text>
          <text x={plotRight - 4} y={restY - 6} textAnchor="end" className="fill-[var(--viz-label)] font-mono text-[12px]">
            V_rest = {fmt(plotParams.restingPotential, 1)} mV
          </text>
          <text x={plotLeft + 6} y={resetY + 15} className="fill-[var(--viz-node-jade)] font-mono text-[12px]">
            V_reset = {fmt(plotParams.resetPotential, 1)} mV
          </text>

          {result ? (
            <>
              <g clipPath={`url(#${clipId})`}>
                {/* Spike events: threshold dot plus instantaneous reset line */}
                {result.data.spikeTimes.map((spikeTime, index) => (
                  <g key={`spike-${index}`}>
                    <line
                      x1={x(spikeTime)}
                      x2={x(spikeTime)}
                      y1={thresholdY}
                      y2={resetY}
                      stroke="var(--viz-signal)"
                      strokeWidth="1"
                      strokeDasharray="2 3"
                      opacity="0.65"
                    />
                    <circle cx={x(spikeTime)} cy={thresholdY} r="3" fill="var(--viz-signal)" />
                  </g>
                ))}
                <polyline
                  points={tracePoints}
                  fill="none"
                  stroke="var(--viz-node)"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>

              {showCursor && reveal !== null ? (
                <g>
                  <line x1={revealX} x2={revealX} y1={plotTop} y2={plotBottom} stroke="var(--viz-node)" strokeWidth="1" opacity="0.55" />
                  <text x={revealX + 5} y={plotTop + 12} className="fill-[var(--ink)] font-mono text-[11px]">
                    t = {fmt(reveal, 1)} ms
                  </text>
                </g>
              ) : null}
            </>
          ) : (
            <>
              <text
                x={(plotLeft + plotRight) / 2}
                y={y((plotParams.restingPotential + plotParams.threshold) / 2)}
                textAnchor="middle"
                fill="var(--viz-label)"
                style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic' }}
                className="text-[28px]"
              >
                No simulation yet
              </text>
              <text
                x={(plotLeft + plotRight) / 2}
                y={y((plotParams.restingPotential + plotParams.threshold) / 2) + 25}
                textAnchor="middle"
                fill="var(--viz-label)"
                className="font-mono text-[11px] tracking-[0.08em] uppercase"
              >
                Set parameters, then select Run to compute V(t)
              </text>
            </>
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-line px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted sm:px-5">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-[2px] w-5 bg-[var(--viz-node)]" />
          V(t) simulated
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-0 w-5 border-t-[1.5px] border-dashed border-[var(--viz-signal)]" />
          Threshold
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-0 w-5 border-t border-dotted border-[var(--viz-line-strong)]" />
          Resting potential
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-0 w-5 border-t border-dotted border-[var(--viz-node-jade)]" />
          Reset potential
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--viz-signal)]" />
          Spike
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Input current */

interface CurrentPlotProps {
  params: LifParameters;
  result: LifSimulationResult | null;
  durationMs: number;
  revealMs: number | null;
  className?: string;
}

const SMALL_WIDTH = 430;
const SMALL_HEIGHT = 190;
const SMALL_MARGIN = { top: 18, right: 18, bottom: 42, left: 60 };

function compactTicks(scale: ReturnType<typeof scaleLinear>, count: number): number[] {
  return scale.ticks(count).filter((tick) => {
    const [low, high] = scale.domain() as [number, number];
    return tick >= low - 1e-9 && tick <= high + 1e-9;
  });
}

export function InputCurrentPlot({ params, result, durationMs, revealMs, className }: CurrentPlotProps) {
  const rawId = useId();
  const clipId = `current-clip-${safeId(rawId)}`;
  const plotParams = result ? result.data.modelParameters : params;
  const xMax = result ? result.data.durationMs : durationMs;
  const x = scaleLinear().domain([0, xMax > 0 ? xMax : 1]).range([SMALL_MARGIN.left, SMALL_WIDTH - SMALL_MARGIN.right]);

  const y = useMemo(() => {
    let min: number;
    let max: number;
    if (result) {
      const values = result.data.currents;
      min = Math.min(...values);
      max = Math.max(...values);
    } else {
      const candidates: number[] = [0, plotParams.currentAmplitude];
      if (plotParams.inputProtocol === 'step') candidates.push(plotParams.baselineCurrent);
      min = Math.min(...candidates);
      max = Math.max(...candidates);
    }
    const [low, high] = paddedDomain(min, max, 0.18, 2);
    return scaleLinear().domain([low, high]).nice(3).range([SMALL_HEIGHT - SMALL_MARGIN.bottom, SMALL_MARGIN.top]);
  }, [plotParams, result]);

  const plotLeft = SMALL_MARGIN.left;
  const plotRight = SMALL_WIDTH - SMALL_MARGIN.right;
  const plotTop = SMALL_MARGIN.top;
  const plotBottom = SMALL_HEIGHT - SMALL_MARGIN.bottom;
  const xTicks = compactTicks(x, 4);
  const yTicks = y.ticks(3);

  // Step-after path compressed to current changes, built from the result samples.
  const stepPath = useMemo(() => {
    if (!result) return '';
    const { times, currents } = result.data;
    if (times.length === 0) return '';
    let path = `M ${x(times[0] as number).toFixed(2)} ${y(currents[0] as number).toFixed(2)}`;
    let previous = currents[0] as number;
    for (let index = 1; index < times.length; index += 1) {
      const value = currents[index] as number;
      if (value !== previous) {
        path += ` H ${x(times[index] as number).toFixed(2)} V ${y(value).toFixed(2)}`;
        previous = value;
      }
    }
    path += ` H ${x(result.data.durationMs).toFixed(2)}`;
    return path;
  }, [result, x, y]);

  const reveal = result ? (revealMs === null ? result.data.durationMs : Math.min(Math.max(revealMs, 0), result.data.durationMs)) : null;
  const revealX = reveal === null ? plotRight : x(reveal);

  const readable = result
    ? `Simulated injected current from 0 to ${fmt(result.data.durationMs, 2)} milliseconds. Values range from ${fmt(Math.min(...result.data.currents), 2)} to ${fmt(Math.max(...result.data.currents), 2)} nanoamperes.`
    : `Injected current axes from 0 to ${fmt(xMax, 2)} milliseconds. No simulation has run yet.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg viewBox={`0 0 ${SMALL_WIDTH} ${SMALL_HEIGHT}`} role="img" aria-label={readable} className="h-auto w-full min-w-[320px]">
          <defs>
            <clipPath id={clipId}>
              <rect x={plotLeft} y={plotTop} width={Math.max(0, revealX - plotLeft)} height={plotBottom - plotTop} />
            </clipPath>
          </defs>

          {yTicks.map((tick) => (
            <line key={`cgrid-${tick}`} x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} stroke={GRID_STROKE} strokeWidth="1" />
          ))}
          <g stroke={AXIS_STROKE} strokeWidth="1.2">
            <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} />
            <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} />
          </g>

          {xTicks.map((tick) => (
            <g key={`cxtick-${tick}`}>
              <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 4} stroke={AXIS_STROKE} strokeWidth="1.2" />
              <text x={x(tick)} y={plotBottom + 17} textAnchor="middle" className={TICK_LABEL}>
                {fmt(tick, 2)}
              </text>
            </g>
          ))}
          {yTicks.map((tick) => (
            <g key={`cyttick-${tick}`}>
              <line x1={plotLeft - 4} x2={plotLeft} y1={y(tick)} y2={y(tick)} stroke={AXIS_STROKE} strokeWidth="1.2" />
              <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                {fmt(tick, 2)}
              </text>
            </g>
          ))}

          <text x={(plotLeft + plotRight) / 2} y={SMALL_HEIGHT - 8} textAnchor="middle" className={AXIS_LABEL}>
            Time (ms)
          </text>
          <text
            x={14}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            I(t) (nA)
          </text>

          {result ? (
            <g clipPath={`url(#${clipId})`}>
              <path d={stepPath} fill="none" stroke="var(--viz-node-jade)" strokeWidth="1.8" strokeLinejoin="round" />
            </g>
          ) : (
            <text
              x={(plotLeft + plotRight) / 2}
              y={(plotTop + plotBottom) / 2 + 4}
              textAnchor="middle"
              fill="var(--viz-label)"
              style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic' }}
              className="text-[20px]"
            >
              No current yet
            </text>
          )}
        </svg>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Spike activity */

interface SpikePlotProps {
  result: LifSimulationResult | null;
  durationMs: number;
  revealMs: number | null;
  className?: string;
}

export function SpikeActivityPlot({ result, durationMs, revealMs, className }: SpikePlotProps) {
  const rawId = useId();
  const clipId = `spike-clip-${safeId(rawId)}`;
  const xMax = result ? result.data.durationMs : durationMs;
  const x = scaleLinear().domain([0, xMax > 0 ? xMax : 1]).range([SMALL_MARGIN.left, SMALL_WIDTH - SMALL_MARGIN.right]);

  const plotLeft = SMALL_MARGIN.left;
  const plotRight = SMALL_WIDTH - SMALL_MARGIN.right;
  const plotTop = SMALL_MARGIN.top;
  const plotBottom = SMALL_HEIGHT - SMALL_MARGIN.bottom;
  const centerY = (plotTop + plotBottom) / 2;
  const xTicks = compactTicks(x, 4);

  const reveal = result ? (revealMs === null ? result.data.durationMs : Math.min(Math.max(revealMs, 0), result.data.durationMs)) : null;
  const revealX = reveal === null ? plotRight : x(reveal);
  const spikes = result ? result.data.spikeTimes : [];
  const visibleSpikes = reveal === null ? spikes : spikes.filter((time) => time <= reveal + 1e-9);

  const readable = result
    ? `Spike times from the simulated leaky integrate-and-fire neuron over ${fmt(result.data.durationMs, 2)} milliseconds. ${result.data.spikeCount} spikes${result.data.spikeCount > 0 ? ` at ${spikes.map((time) => fmt(time, 2)).join(', ')} milliseconds` : ''}.`
    : `Spike activity axes from 0 to ${fmt(xMax, 2)} milliseconds. No simulation has run yet.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg viewBox={`0 0 ${SMALL_WIDTH} ${SMALL_HEIGHT}`} role="img" aria-label={readable} className="h-auto w-full min-w-[320px]">
          <defs>
            <clipPath id={clipId}>
              <rect x={plotLeft} y={plotTop} width={Math.max(0, revealX - plotLeft)} height={plotBottom - plotTop} />
            </clipPath>
          </defs>

          <line x1={plotLeft} x2={plotRight} y1={centerY} y2={centerY} stroke={GRID_STROKE} strokeWidth="1" />
          <g stroke={AXIS_STROKE} strokeWidth="1.2">
            <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} />
            <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} />
          </g>

          {xTicks.map((tick) => (
            <g key={`sxtick-${tick}`}>
              <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 4} stroke={AXIS_STROKE} strokeWidth="1.2" />
              <text x={x(tick)} y={plotBottom + 17} textAnchor="middle" className={TICK_LABEL}>
                {fmt(tick, 2)}
              </text>
            </g>
          ))}

          <text x={(plotLeft + plotRight) / 2} y={SMALL_HEIGHT - 8} textAnchor="middle" className={AXIS_LABEL}>
            Time (ms)
          </text>
          <text
            x={14}
            y={centerY}
            textAnchor="middle"
            transform={`rotate(-90 14 ${centerY})`}
            className={AXIS_LABEL}
          >
            Spikes
          </text>

          {result ? (
            <>
              <line x1={plotLeft} x2={plotRight} y1={centerY} y2={centerY} stroke={AXIS_STROKE} strokeWidth="1" />
              <g clipPath={`url(#${clipId})`}>
                {visibleSpikes.map((time, index) => (
                  <g key={`smark-${index}`}>
                    <line x1={x(time)} x2={x(time)} y1={centerY - 22} y2={centerY + 22} stroke="var(--viz-signal)" strokeWidth="2" />
                    <circle cx={x(time)} cy={centerY - 22} r="2.6" fill="var(--viz-signal)" />
                  </g>
                ))}
              </g>
              {spikes.length === 0 || visibleSpikes.length === 0 ? (
                <text
                  x={(plotLeft + plotRight) / 2}
                  y={centerY - 30}
                  textAnchor="middle"
                  fill="var(--viz-label)"
                  style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic' }}
                  className="text-[19px]"
                >
                  {spikes.length === 0 ? 'No spikes in this run' : 'Revealing spikes…'}
                </text>
              ) : null}
              <text x={plotRight - 2} y={plotTop + 10} textAnchor="end" className="fill-[var(--viz-label)] font-mono text-[11px]">
                {visibleSpikes.length} / {result.data.spikeCount}
              </text>
            </>
          ) : (
            <text
              x={(plotLeft + plotRight) / 2}
              y={centerY + 4}
              textAnchor="middle"
              fill="var(--viz-label)"
              style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic' }}
              className="text-[20px]"
            >
              No spikes yet
            </text>
          )}
        </svg>
      </div>
    </div>
  );
}
