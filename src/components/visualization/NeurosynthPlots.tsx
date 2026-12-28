import { useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import type {
  ArtificialSimulationResult,
  RateTimingSimulationResult,
  SpikingNetworkSimulationResult,
} from '@/engine';
import { cn } from '@/utils/cn';

/**
 * NEUROSYNTH visualizations. Every mark is read from a computed engine
 * result: loss curves from the training history, decision-boundary cells from
 * the network grid, spike ticks from recorded event times, membrane traces
 * from LIF samples, and rate windows from the selected observation window.
 * Colours follow the design tokens so both themes stay legible.
 */

const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.08em] uppercase';
const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px]';

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/* ------------------------------------------------------- training loss plot */

const LOSS_WIDTH = 880;
const LOSS_HEIGHT = 280;
const LOSS_MARGIN = { top: 22, right: 24, bottom: 50, left: 68 };

export function ArtificialLossPlot({
  result,
  className,
}: {
  readonly result: ArtificialSimulationResult;
  readonly className?: string;
}) {
  const data = result.data;
  const geometry = useMemo(() => {
    const history = data.lossHistory;
    const epochs = data.epochs;
    const valuesForRange = [data.initialLoss, ...history];
    const finite = valuesForRange.filter((value) => Number.isFinite(value));
    const maxValue = finite.length > 0 ? Math.max(...finite) : 1;
    const yMax = Math.max(1e-6, maxValue * 1.08);
    const x = scaleLinear()
      .domain([1, Math.max(2, epochs)])
      .range([LOSS_MARGIN.left, LOSS_WIDTH - LOSS_MARGIN.right]);
    const y = scaleLinear()
      .domain([0, yMax])
      .range([LOSS_HEIGHT - LOSS_MARGIN.bottom, LOSS_MARGIN.top]);
    const stride = Math.max(1, Math.ceil(history.length / 400));
    const points: string[] = [];
    for (let index = 0; index < history.length; index += stride) {
      points.push(`${x(index + 1).toFixed(2)},${y(history[index] as number).toFixed(2)}`);
    }
    const lastIndex = history.length - 1;
    if (lastIndex >= 0 && lastIndex % stride !== 0) {
      points.push(`${x(lastIndex + 1).toFixed(2)},${y(history[lastIndex] as number).toFixed(2)}`);
    }
    return { x, y, points: points.join(' '), lastIndex };
  }, [data]);

  const { x, y, points, lastIndex } = geometry;
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(5);
  const plotLeft = LOSS_MARGIN.left;
  const plotRight = LOSS_WIDTH - LOSS_MARGIN.right;
  const plotTop = LOSS_MARGIN.top;
  const plotBottom = LOSS_HEIGHT - LOSS_MARGIN.bottom;
  const lastLoss = data.lossHistory[lastIndex] ?? data.finalLoss;
  const lastX = lastIndex >= 0 ? x(lastIndex + 1) : x(1);
  const lastY = lastIndex >= 0 ? y(lastLoss) : y(data.finalLoss);
  const label = `Training loss over ${data.epochs} epochs for the ${data.inputDim} to ${data.hiddenDim} to ${data.outputDim} ${data.activation} network on the ${data.dataset === 'xor' ? 'XOR' : 'two-cluster'} dataset. Loss starts at ${fmt(data.initialLoss, 4)} and ends at ${fmt(data.finalLoss, 5)}.`;

  return (
    <svg
      data-testid="artificial-loss-plot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${LOSS_WIDTH} ${LOSS_HEIGHT}`}
      className={cn('block h-auto w-full', className)}
    >
      <rect x={plotLeft} y={plotTop} width={plotRight - plotLeft} height={plotBottom - plotTop} fill="var(--viz-surface)" />
      {yTicks.map((tick) => (
        <g key={`y-${tick}`}>
          <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} className="stroke-[var(--viz-line)]" strokeWidth={1} />
          <text x={plotLeft - 10} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
            {tick >= 1 ? fmt(tick, 2) : tick.toExponential(0)}
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <g key={`x-${tick}`}>
          <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 5} className="stroke-[var(--viz-line-strong)]" strokeWidth={1} />
          <text x={x(tick)} y={plotBottom + 20} textAnchor="middle" className={TICK_LABEL}>
            {Math.round(tick)}
          </text>
        </g>
      ))}
      <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" strokeWidth={1} />
      <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" strokeWidth={1} />
      {data.lossHistory.length > 1 ? (
        <polyline points={points} fill="none" className="stroke-[var(--viz-signal)]" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      ) : null}
      <circle cx={lastX} cy={lastY} r={3.5} className="fill-[var(--viz-signal)]" />
      <text x={(plotLeft + plotRight) / 2} y={LOSS_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
        Training epoch
      </text>
      <text x={16} y={(plotTop + plotBottom) / 2} textAnchor="middle" transform={`rotate(-90 16 ${(plotTop + plotBottom) / 2})`} className={AXIS_LABEL}>
        MSE loss
      </text>
    </svg>
  );
}

/* ---------------------------------------------------- decision boundary plot */

const BOUNDARY_SIZE = 420;
const BOUNDARY_PAD = { left: 52, top: 20, right: 18, bottom: 46 };

export function ArtificialDecisionBoundaryPlot({
  result,
  className,
}: {
  readonly result: ArtificialSimulationResult;
  readonly className?: string;
}) {
  const data = result.data;
  const boundary = data.decisionBoundary;

  if (!boundary) {
    return (
      <div
        data-testid="artificial-no-boundary"
        className={cn('flex min-h-[260px] items-center justify-center px-6 py-10 text-center', className)}
      >
        <p className="max-w-[46ch] text-sm leading-relaxed text-ink-soft">
          The decision-boundary view is defined for 2-input networks. This run has{' '}
          {data.inputDim} input {data.inputDim === 1 ? 'unit' : 'units'}; the training curve, loss
          history, and prediction table above still show the full computed result.
        </p>
      </div>
    );
  }

  const plotSize = BOUNDARY_SIZE - BOUNDARY_PAD.left - BOUNDARY_PAD.right;
  const resolution = boundary.resolution;
  const cell = plotSize / resolution;
  const x = scaleLinear().domain([boundary.min, boundary.max]).range([BOUNDARY_PAD.left, BOUNDARY_PAD.left + plotSize]);
  const y = scaleLinear().domain([boundary.min, boundary.max]).range([BOUNDARY_PAD.top + plotSize, BOUNDARY_PAD.top]);
  const plotLeft = BOUNDARY_PAD.left;
  const plotTop = BOUNDARY_PAD.top;
  const plotRight = plotLeft + plotSize;
  const plotBottom = plotTop + plotSize;
  const classAt = (ix: number, iy: number): boolean =>
    ((boundary.values[iy * resolution + ix] as number) >= 0.5);
  const xTicks = x.ticks(4);
  const yTicks = y.ticks(4);

  const label = `Decision boundary of output unit 1 for the trained ${data.inputDim} to ${data.hiddenDim} to ${data.outputDim} network on the ${data.dataset === 'xor' ? 'XOR' : 'two-cluster'} dataset, evaluated on a ${resolution} by ${resolution} grid from ${boundary.min} to ${boundary.max}. Jade region: output below 0.5; orange region: output at or above 0.5. ${data.predictions.length} training samples are marked by their target class.`;

  return (
    <svg
      data-testid="artificial-boundary-plot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${BOUNDARY_SIZE} ${BOUNDARY_SIZE}`}
      className={cn('mx-auto block h-auto w-full max-w-[520px]', className)}
    >
      <rect x={plotLeft} y={plotTop} width={plotSize} height={plotSize} fill="var(--viz-surface)" />
      {boundary.values.map((value, index) => {
        const ix = index % resolution;
        const iy = Math.floor(index / resolution);
        const high = value >= 0.5;
        const confidence = Math.min(1, Math.abs(value - 0.5) * 2);
        return (
          <rect
            key={index}
            x={plotLeft + ix * cell}
            y={plotTop + iy * cell}
            width={cell + 0.4}
            height={cell + 0.4}
            className={high ? 'fill-[var(--viz-signal)]' : 'fill-[var(--viz-node-jade)]'}
            fillOpacity={0.1 + confidence * 0.24}
          />
        );
      })}
      {/* Boundary between neighbouring cells with different class sides. */}
      {boundary.values.map((_, index) => {
        const ix = index % resolution;
        const iy = Math.floor(index / resolution);
        const here = classAt(ix, iy);
        const segments: { x1: number; y1: number; x2: number; y2: number; key: string }[] = [];
        if (ix + 1 < resolution && classAt(ix + 1, iy) !== here) {
          const edgeX = plotLeft + (ix + 1) * cell;
          segments.push({ x1: edgeX, y1: plotTop + iy * cell, x2: edgeX, y2: plotTop + (iy + 1) * cell, key: `v-${index}` });
        }
        if (iy + 1 < resolution && classAt(ix, iy + 1) !== here) {
          const edgeY = plotTop + (iy + 1) * cell;
          segments.push({ x1: plotLeft + ix * cell, y1: edgeY, x2: plotLeft + (ix + 1) * cell, y2: edgeY, key: `h-${index}` });
        }
        return segments.map((segment) => (
          <line
            key={segment.key}
            x1={segment.x1}
            y1={segment.y1}
            x2={segment.x2}
            y2={segment.y2}
            className="stroke-[var(--viz-node)]"
            strokeWidth={1.4}
          />
        ));
      })}
      {data.predictions.map((prediction) => {
        const inputX = prediction.input[0] as number;
        const inputY = prediction.input[1] as number;
        const targetHigh = (prediction.target[0] as number) >= 0.5;
        return (
          <g key={prediction.sampleIndex}>
            <circle
              cx={x(inputX)}
              cy={y(inputY)}
              r={6.5}
              className={targetHigh ? 'fill-[var(--viz-signal)]' : 'fill-[var(--viz-node-jade)]'}
              stroke="var(--viz-node)"
              strokeWidth={1.6}
            />
          </g>
        );
      })}
      {yTicks.map((tick) => (
        <g key={`by-${tick}`}>
          <line x1={plotLeft - 4} x2={plotLeft} y1={y(tick)} y2={y(tick)} className="stroke-[var(--viz-line-strong)]" />
          <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
            {fmt(tick, 2)}
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <g key={`bx-${tick}`}>
          <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 4} className="stroke-[var(--viz-line-strong)]" />
          <text x={x(tick)} y={plotBottom + 18} textAnchor="middle" className={TICK_LABEL}>
            {fmt(tick, 2)}
          </text>
        </g>
      ))}
      <rect x={plotLeft} y={plotTop} width={plotSize} height={plotSize} fill="none" className="stroke-[var(--viz-line-strong)]" strokeWidth={1} />
      <text x={(plotLeft + plotRight) / 2} y={BOUNDARY_SIZE - 8} textAnchor="middle" className={AXIS_LABEL}>
        Input x₁
      </text>
      <text x={14} y={(plotTop + plotBottom) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(plotTop + plotBottom) / 2})`} className={AXIS_LABEL}>
        Input x₂
      </text>
    </svg>
  );
}

/* ----------------------------------------------------------- spiking raster */

const RASTER_WIDTH = 880;
const RASTER_HEIGHT = 300;
const RASTER_MARGIN = { top: 20, right: 26, bottom: 50, left: 92 };

export function SpikingRasterPlot({
  result,
  className,
}: {
  readonly result: SpikingNetworkSimulationResult;
  readonly className?: string;
}) {
  const data = result.data;
  const rowCount = data.inputs.length + data.outputs.length;
  const geometry = useMemo(() => {
    const x = scaleLinear()
      .domain([0, Math.max(1, data.durationMs)])
      .range([RASTER_MARGIN.left, RASTER_WIDTH - RASTER_MARGIN.right]);
    const rowHeight = (RASTER_HEIGHT - RASTER_MARGIN.top - RASTER_MARGIN.bottom) / rowCount;
    return { x, rowHeight };
  }, [data.durationMs, rowCount]);
  const { x, rowHeight } = geometry;
  const plotTop = RASTER_MARGIN.top;
  const plotBottom = RASTER_HEIGHT - RASTER_MARGIN.bottom;
  const plotLeft = RASTER_MARGIN.left;
  const plotRight = RASTER_WIDTH - RASTER_MARGIN.right;
  const xTicks = x.ticks(6);
  const totalInputSpikes = data.inputs.reduce((sum, input) => sum + input.spikesMs.length, 0);
  const label = `Spike raster over ${fmt(data.durationMs, 0)} milliseconds. Input spike trains: ${data.inputs.map((input, index) => `input ${index + 1}, ${input.spikesMs.length} spikes`).join('; ')}. Output neurons: ${data.outputs.map((output, index) => `output ${index + 1}, ${output.spikeCount} spikes`).join('; ')}. ${totalInputSpikes} input spikes in total.`;

  return (
    <svg
      data-testid="spiking-raster-plot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${RASTER_WIDTH} ${RASTER_HEIGHT}`}
      className={cn('block h-auto w-full', className)}
    >
      <rect x={plotLeft} y={plotTop} width={plotRight - plotLeft} height={plotBottom - plotTop} fill="var(--viz-surface)" />
      {data.inputs.map((input, index) => {
        const centerY = plotTop + (index + 0.5) * rowHeight;
        return (
          <g key={`in-${input.inputIndex}`}>
            <line x1={plotLeft} x2={plotRight} y1={plotTop + index * rowHeight} y2={plotTop + index * rowHeight} className="stroke-[var(--viz-line)]" />
            <text x={plotLeft - 10} y={centerY + 4} textAnchor="end" className={TICK_LABEL}>
              Input {index + 1}
            </text>
            <text x={plotRight + 6} y={centerY + 4} className={TICK_LABEL}>
              {input.spikesMs.length}
            </text>
            {input.spikesMs.map((time, spikeIndex) => (
              <line
                key={spikeIndex}
                x1={x(time)}
                x2={x(time)}
                y1={centerY - rowHeight * 0.32}
                y2={centerY + rowHeight * 0.32}
                className="stroke-[var(--viz-node-jade)]"
                strokeWidth={2}
              />
            ))}
          </g>
        );
      })}
      {data.outputs.map((output, index) => {
        const rowIndex = data.inputs.length + index;
        const centerY = plotTop + (rowIndex + 0.5) * rowHeight;
        return (
          <g key={`out-${output.outputIndex}`}>
            <line x1={plotLeft} x2={plotRight} y1={plotTop + rowIndex * rowHeight} y2={plotTop + rowIndex * rowHeight} className="stroke-[var(--viz-line-strong)]" strokeWidth={1} />
            <text x={plotLeft - 10} y={centerY + 4} textAnchor="end" className={TICK_LABEL}>
              Output {index + 1}
            </text>
            <text x={plotRight + 6} y={centerY + 4} className={TICK_LABEL}>
              {output.spikeCount}
            </text>
            {output.spikesMs.map((time, spikeIndex) => (
              <line
                key={spikeIndex}
                x1={x(time)}
                x2={x(time)}
                y1={centerY - rowHeight * 0.36}
                y2={centerY + rowHeight * 0.36}
                className="stroke-[var(--viz-signal)]"
                strokeWidth={2.4}
              />
            ))}
          </g>
        );
      })}
      {xTicks.map((tick) => (
        <g key={`rx-${tick}`}>
          <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 5} className="stroke-[var(--viz-line-strong)]" />
          <text x={x(tick)} y={plotBottom + 20} textAnchor="middle" className={TICK_LABEL}>
            {fmt(tick, 0)}
          </text>
        </g>
      ))}
      <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
      <text x={(plotLeft + plotRight) / 2} y={RASTER_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
        Time (ms)
      </text>
    </svg>
  );
}

/* ------------------------------------------------------- membrane traces */

const TRACE_WIDTH = 880;
const TRACE_PANEL_HEIGHT = 150;
const TRACE_MARGIN = { top: 16, right: 24, bottom: 40, left: 64 };
const TRACE_GAP = 34;

export function SpikingMembranePlot({
  result,
  className,
}: {
  readonly result: SpikingNetworkSimulationResult;
  readonly className?: string;
}) {
  const data = result.data;
  const totalHeight = TRACE_MARGIN.top + TRACE_MARGIN.bottom + data.outputs.length * TRACE_PANEL_HEIGHT + (data.outputs.length - 1) * TRACE_GAP;
  const x = scaleLinear()
    .domain([0, Math.max(1, data.durationMs)])
    .range([TRACE_MARGIN.left, TRACE_WIDTH - TRACE_MARGIN.right]);
  const yTicks = [-55, -65, -75];
  const label = `Membrane potential traces of the two output LIF neurons over ${fmt(data.durationMs, 0)} milliseconds, from ${-80} to ${-50} millivolts with threshold at minus 55 and reset at minus 75 millivolts. ${data.outputs
    .map((output, index) => `Output ${index + 1}: ${output.spikeCount} spikes, minimum ${fmt(Math.min(...output.voltagesMv), 2)} millivolts, maximum ${fmt(Math.max(...output.voltagesMv), 2)} millivolts;`)
    .join(' ')}`;

  return (
    <svg
      data-testid="spiking-membrane-plot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${TRACE_WIDTH} ${totalHeight}`}
      className={cn('block h-auto w-full', className)}
    >
      {data.outputs.map((output, index) => {
        const panelTop = TRACE_MARGIN.top + index * (TRACE_PANEL_HEIGHT + TRACE_GAP);
        const panelBottom = panelTop + TRACE_PANEL_HEIGHT;
        const y = scaleLinear().domain([-80, -50]).range([panelBottom, panelTop]);
        const stride = Math.max(1, Math.ceil(data.timesMs.length / 800));
        const points: string[] = [];
        for (let sample = 0; sample < data.timesMs.length; sample += stride) {
          points.push(`${x(data.timesMs[sample] as number).toFixed(2)},${y(output.voltagesMv[sample] as number).toFixed(2)}`);
        }
        const lastSample = data.timesMs.length - 1;
        if (lastSample % stride !== 0) {
          points.push(`${x(data.timesMs[lastSample] as number).toFixed(2)},${y(output.voltagesMv[lastSample] as number).toFixed(2)}`);
        }
        return (
          <g key={`trace-${output.outputIndex}`}>
            <rect x={TRACE_MARGIN.left} y={panelTop} width={TRACE_WIDTH - TRACE_MARGIN.left - TRACE_MARGIN.right} height={TRACE_PANEL_HEIGHT} fill="var(--viz-surface)" />
            {yTicks.map((tick) => (
              <g key={`ty-${tick}`}>
                <line x1={TRACE_MARGIN.left} x2={TRACE_WIDTH - TRACE_MARGIN.right} y1={y(tick)} y2={y(tick)} className="stroke-[var(--viz-line)]" />
                <text x={TRACE_MARGIN.left - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                  {tick}
                </text>
              </g>
            ))}
            <line
              x1={TRACE_MARGIN.left}
              x2={TRACE_WIDTH - TRACE_MARGIN.right}
              y1={y(-55)}
              y2={y(-55)}
              className="stroke-[var(--viz-signal)]"
              strokeWidth={1.2}
              strokeDasharray="5 4"
            />
            <text x={TRACE_MARGIN.left - 8} y={y(-55) + 4} textAnchor="end" className={TICK_LABEL}>
              −55
            </text>
            <polyline points={points.join(' ')} fill="none" className="stroke-[var(--viz-node)]" strokeWidth={1.6} strokeLinejoin="round" />
            {output.spikesMs.map((time, spikeIndex) => (
              <circle key={spikeIndex} cx={x(time)} cy={y(-55)} r={2.6} className="fill-[var(--viz-signal)]" />
            ))}
            <text x={TRACE_MARGIN.left + 8} y={panelTop + 18} className={TICK_LABEL}>
              Output {index + 1} · {output.spikeCount} {output.spikeCount === 1 ? 'spike' : 'spikes'}
            </text>
            <rect x={TRACE_MARGIN.left} y={panelTop} width={TRACE_WIDTH - TRACE_MARGIN.left - TRACE_MARGIN.right} height={TRACE_PANEL_HEIGHT} fill="none" className="stroke-[var(--viz-line-strong)]" />
            {index === data.outputs.length - 1 ? (
              <>
                {x.ticks(6).map((tick) => (
                  <g key={`tx-${tick}`}>
                    <line x1={x(tick)} x2={x(tick)} y1={panelBottom} y2={panelBottom + 4} className="stroke-[var(--viz-line-strong)]" />
                    <text x={x(tick)} y={panelBottom + 18} textAnchor="middle" className={TICK_LABEL}>
                      {fmt(tick, 0)}
                    </text>
                  </g>
                ))}
                <text x={(TRACE_MARGIN.left + TRACE_WIDTH - TRACE_MARGIN.right) / 2} y={totalHeight - 8} textAnchor="middle" className={AXIS_LABEL}>
                  Time (ms)
                </text>
              </>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/* -------------------------------------------------------- rate vs timing */

const RATE_WIDTH = 880;
const RATE_HEIGHT = 330;
const RATE_MARGIN = { top: 54, right: 30, bottom: 46, left: 110 };

export function RateTimingPlot({
  result,
  className,
}: {
  readonly result: RateTimingSimulationResult;
  readonly className?: string;
}) {
  const data = result.data;
  const plotLeft = RATE_MARGIN.left;
  const plotRight = RATE_WIDTH - RATE_MARGIN.right;
  const plotTop = RATE_MARGIN.top;
  const plotBottom = RATE_HEIGHT - RATE_MARGIN.bottom;
  const x = scaleLinear().domain([0, data.durationMs]).range([plotLeft, plotRight]);
  const rowY = [plotTop + 26, plotTop + 86, plotTop + 146];
  const windowX1 = x(data.windowStartMs);
  const windowX2 = x(data.windowEndMs);
  const xTicks = x.ticks(8);
  const regular = data.trains[0];
  const bursty = data.trains[1];
  const label = `Comparison of a regular spike train and a bursty spike train over ${data.durationMs} milliseconds. Observation window ${fmt(data.windowStartMs, 1)} to ${fmt(data.windowEndMs, 1)} milliseconds. Regular train: ${regular?.spikeCountInWindow ?? 0} spikes in the window, rate ${fmt(regular?.rateHz ?? 0, 2)} hertz. Bursty train: ${bursty?.spikeCountInWindow ?? 0} spikes in the window, rate ${fmt(bursty?.rateHz ?? 0, 2)} hertz. Both trains contain 8 spikes in 400 milliseconds, 20 hertz.`;

  return (
    <svg
      data-testid="rate-timing-plot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${RATE_WIDTH} ${RATE_HEIGHT}`}
      className={cn('block h-auto w-full', className)}
    >
      <rect x={plotLeft} y={plotTop} width={plotRight - plotLeft} height={plotBottom - plotTop} fill="var(--viz-surface)" />
      {/* Observation window over all rows. */}
      <rect
        x={windowX1}
        y={plotTop}
        width={Math.max(1, windowX2 - windowX1)}
        height={plotBottom - plotTop}
        className="fill-[var(--viz-signal)]"
        fillOpacity={0.1}
      />
      <line x1={windowX1} x2={windowX1} y1={plotTop} y2={plotBottom} className="stroke-[var(--viz-signal)]" strokeWidth={1.2} strokeDasharray="4 3" />
      <line x1={windowX2} x2={windowX2} y1={plotTop} y2={plotBottom} className="stroke-[var(--viz-signal)]" strokeWidth={1.2} strokeDasharray="4 3" />
      <text x={windowX1 + 4} y={plotTop - 8} className={TICK_LABEL}>
        Window {fmt(data.windowStartMs, 1)}–{fmt(data.windowEndMs, 1)} ms
      </text>

      {/* Stimulus bar. */}
      <rect x={plotLeft} y={rowY[0] as number} width={plotRight - plotLeft} height={16} className="fill-[var(--viz-node-jade)]" fillOpacity={0.5} stroke="var(--viz-node)" strokeWidth={1} />
      <text x={plotLeft - 10} y={(rowY[0] as number) + 12} textAnchor="end" className={TICK_LABEL}>
        Stimulus
      </text>
      <text x={plotLeft + 8} y={(rowY[0] as number) + 30} className={TICK_LABEL}>
        Constant input · 0–{data.durationMs} ms
      </text>

      {[regular, bursty].map((train, index) => {
        if (!train) return null;
        const centerY = (rowY[index + 1] as number) + 22;
        return (
          <g key={train.id}>
            <line x1={plotLeft} x2={plotRight} y1={centerY - 24} y2={centerY - 24} className="stroke-[var(--viz-line)]" />
            <text x={plotLeft - 10} y={centerY + 4} textAnchor="end" className={TICK_LABEL}>
              {train.label}
            </text>
            {train.spikeTimesMs.map((time, spikeIndex) => {
              const inWindow = time >= data.windowStartMs - 1e-9 && time < data.windowEndMs - 1e-9;
              return (
                <line
                  key={spikeIndex}
                  x1={x(time)}
                  x2={x(time)}
                  y1={centerY - 20}
                  y2={centerY + 20}
                  className={inWindow ? 'stroke-[var(--viz-signal)]' : 'stroke-[var(--viz-node-jade)]'}
                  strokeWidth={inWindow ? 2.6 : 1.8}
                  strokeOpacity={inWindow ? 1 : 0.55}
                />
              );
            })}
            <text x={plotRight + 4} y={centerY + 4} className={TICK_LABEL}>
              r {fmt(train.rateHz, 1)} Hz
            </text>
          </g>
        );
      })}

      {xTicks.map((tick) => (
        <g key={`rate-x-${tick}`}>
          <line x1={x(tick)} x2={x(tick)} y1={plotBottom} y2={plotBottom + 5} className="stroke-[var(--viz-line-strong)]" />
          <text x={x(tick)} y={plotBottom + 20} textAnchor="middle" className={TICK_LABEL}>
            {fmt(tick, 0)}
          </text>
        </g>
      ))}
      <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
      <text x={(plotLeft + plotRight) / 2} y={RATE_HEIGHT - 8} textAnchor="middle" className={AXIS_LABEL}>
        Time (ms)
      </text>
    </svg>
  );
}
