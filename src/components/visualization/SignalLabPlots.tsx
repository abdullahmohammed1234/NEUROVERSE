import { useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import type { SignalAnalysis, SignalLabResult } from '@/engine/signals/waves/signalLab';
import { cn } from '@/utils/cn';

/**
 * NEURAL SIGNAL LAB visualizations. Every series is read from the computed
 * SignalLabResult; these views never generate a signal or compute a spectrum.
 */

const COLORS = [
  'var(--viz-signal)',
  'var(--viz-node-jade)',
  'var(--viz-node)',
  'var(--viz-node-inhib)',
] as const;
const DASHES = [undefined, '7 3', '2 3', '10 3 2 3'] as const;
const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.08em] uppercase';
const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px]';

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function fmtSci(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const magnitude = Math.abs(value);
  if (magnitude >= 0.01 && magnitude < 1000) return fmt(value, 3);
  return value.toExponential(1).replace('e+', 'e');
}

interface ChartSeries {
  readonly id: string;
  readonly label: string;
  readonly rawSignalMv: readonly number[];
  readonly signalMv: readonly number[];
  readonly analysis: SignalAnalysis;
  readonly color: string;
  readonly dash: string | undefined;
}

function collectSeries(
  result: SignalLabResult,
  visibleIds: readonly string[],
  showMix: boolean,
): ChartSeries[] {
  const series: ChartSeries[] = [];
  result.channels.forEach((channel, index) => {
    if (!visibleIds.includes(channel.id)) return;
    series.push({
      id: channel.id,
      label: channel.name,
      rawSignalMv: channel.rawSignalMv,
      signalMv: channel.signalMv,
      analysis: channel.analysis,
      color: COLORS[index % COLORS.length] as string,
      dash: DASHES[index % DASHES.length],
    });
  });
  if (showMix) {
    series.push({
      id: 'mix',
      label: result.mix.label,
      rawSignalMv: result.mix.rawSignalMv,
      signalMv: result.mix.signalMv,
      analysis: result.mix.analysis,
      color: COLORS[2],
      dash: DASHES[3],
    });
  }
  return series;
}

function maxPooledPoints(
  values: readonly number[],
  frequencies: readonly number[],
  xFor: (frequency: number) => number,
  yFor: (value: number) => number,
  maxPoints = 1000,
): string {
  const count = Math.min(values.length, frequencies.length);
  const bucket = Math.max(1, Math.ceil(count / maxPoints));
  const points: string[] = [];
  for (let start = 0; start < count; start += bucket) {
    const end = Math.min(count, start + bucket);
    let best = start;
    let bestValue = Number.NEGATIVE_INFINITY;
    for (let index = start; index < end; index += 1) {
      const value = values[index] as number;
      if (value > bestValue) {
        bestValue = value;
        best = index;
      }
    }
    points.push(`${xFor(frequencies[best] as number).toFixed(2)},${yFor(bestValue).toFixed(2)}`);
  }
  return points.join(' ');
}

/* ------------------------------------------------------------- waveform */

const WAVE_WIDTH = 880;
const WAVE_HEIGHT = 340;
const WAVE_MARGIN = { top: 22, right: 22, bottom: 48, left: 68 };
const MAX_WAVE_POINTS = 1600;

export interface SignalLabWaveformPlotProps {
  readonly result: SignalLabResult;
  readonly visibleIds: readonly string[];
  readonly showMix: boolean;
  /** Time window from t = 0 in seconds, or null for the full record. */
  readonly zoomS: number | null;
  readonly className?: string;
}

export function SignalLabWaveformPlot({
  result,
  visibleIds,
  showMix,
  zoomS,
  className,
}: SignalLabWaveformPlotProps) {
  const series = useMemo(
    () => collectSeries(result, visibleIds, showMix),
    [result, visibleIds, showMix],
  );
  const viewS = zoomS === null ? result.durationS : Math.min(zoomS, result.durationS);

  const geometry = useMemo(() => {
    if (series.length === 0) return null;
    const lastIndex = Math.max(
      0,
      Math.min(result.sampleCount - 1, Math.floor(viewS * result.sampleRateHz + 1e-6)),
    );
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const item of series) {
      for (let index = 0; index <= lastIndex; index += 1) {
        const value = item.signalMv[index] as number;
        if (value < min) min = value;
        if (value > max) max = value;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = -1;
      max = 1;
    }
    const span = max - min;
    const pad = span > 1e-9 ? span * 0.12 : 0.5;
    const x = scaleLinear()
      .domain([0, Math.max(viewS, 1e-9)])
      .range([WAVE_MARGIN.left, WAVE_WIDTH - WAVE_MARGIN.right]);
    const y = scaleLinear()
      .domain([min - pad, max + pad])
      .nice(4)
      .range([WAVE_HEIGHT - WAVE_MARGIN.bottom, WAVE_MARGIN.top]);
    const stride = Math.max(1, Math.ceil((lastIndex + 1) / MAX_WAVE_POINTS));
    const lines = series.map((item) => {
      const parts: string[] = [];
      for (let index = 0; index <= lastIndex; index += stride) {
        parts.push(
          `${x(result.timesS[index] as number).toFixed(2)},${y(item.signalMv[index] as number).toFixed(2)}`,
        );
      }
      if (lastIndex % stride !== 0) {
        parts.push(
          `${x(result.timesS[lastIndex] as number).toFixed(2)},${y(item.signalMv[lastIndex] as number).toFixed(2)}`,
        );
      }
      return { ...item, points: parts.join(' ') };
    });
    return { lastIndex, min, max, x, y, stride, lines };
  }, [result, series, viewS]);

  if (!geometry) {
    return (
      <div className={cn('px-5 py-10 text-sm leading-relaxed text-ink-soft', className)}>
        No channels are selected for display. Enable at least one channel to draw the synthetic
        waveform.
      </div>
    );
  }

  const { x, y, lines, min, max, stride } = geometry;
  const plotLeft = WAVE_MARGIN.left;
  const plotRight = WAVE_WIDTH - WAVE_MARGIN.right;
  const plotTop = WAVE_MARGIN.top;
  const plotBottom = WAVE_HEIGHT - WAVE_MARGIN.bottom;
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(5);
  const filterNote =
    result.filterMode === 'none'
      ? 'No filter applied'
      : `${result.filterMode === 'bandpass' ? 'Band-pass' : 'Band-stop'} filtered (${fmt(result.filterLowHz, 2)}–${fmt(result.filterHighHz, 2)} Hz)`;
  const readable = `Synthetic multi-channel waveform from 0 to ${fmt(viewS, 3)} seconds, sampled at ${result.sampleRateHz} hertz. ${lines.length} plotted ${lines.length === 1 ? 'series' : 'series'}: ${lines.map((line) => line.label).join(', ')}. Amplitude ranges from ${fmt(min, 3)} to ${fmt(max, 3)} millivolts. ${filterNote}.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${WAVE_WIDTH} ${WAVE_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="signal-lab-waveform-plot"
          data-zoom-s={String(viewS)}
          className="h-auto w-full min-w-[560px]"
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
                {fmt(tick, 2)}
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
                {fmt(tick, tick < 1 ? 2 : 1)}
              </text>
            </g>
          ))}
          <line
            x1={plotLeft}
            x2={plotRight}
            y1={plotBottom}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.2}
          />
          <line
            x1={plotLeft}
            x2={plotLeft}
            y1={plotTop}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.2}
          />
          {lines.map((line) => (
            <polyline
              key={line.id}
              points={line.points}
              fill="none"
              stroke={line.color}
              strokeWidth={1.5}
              strokeDasharray={line.dash}
              strokeLinejoin="round"
              data-testid={`signal-lab-wave-${line.id}`}
            />
          ))}
          <text x={(plotLeft + plotRight) / 2} y={WAVE_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
            Time (s)
          </text>
          <text
            x={17}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 17 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            Amplitude (mV)
          </text>
          <text x={plotLeft} y={plotTop - 7} className={TICK_LABEL}>
            {stride > 1 ? `drawn every ${stride} samples` : 'every sample drawn'}
          </text>
        </svg>
      </div>
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-4 py-2.5 font-mono text-[10px] text-muted"
        aria-label="Plotted synthetic channels"
      >
        {lines.map((line) => (
          <li key={line.id} className="inline-flex items-center gap-2">
            <svg width="22" height="8" aria-hidden="true" className="shrink-0">
              <line
                x1="0"
                x2="22"
                y1="4"
                y2="4"
                stroke={line.color}
                strokeWidth="2"
                strokeDasharray={line.dash}
              />
            </svg>
            {line.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------- spectrum */

export type SignalLabSpectrumMode = 'amplitude' | 'psd';

const SPEC_WIDTH = 880;
const SPEC_HEIGHT = 340;
const SPEC_MARGIN = { top: 28, right: 24, bottom: 52, left: 82 };

export interface SignalLabSpectrumPlotProps {
  readonly result: SignalLabResult;
  readonly visibleIds: readonly string[];
  readonly showMix: boolean;
  readonly mode: SignalLabSpectrumMode;
  readonly className?: string;
}

export function SignalLabSpectrumPlot({
  result,
  visibleIds,
  showMix,
  mode,
  className,
}: SignalLabSpectrumPlotProps) {
  const series = useMemo(
    () => collectSeries(result, visibleIds, showMix),
    [result, visibleIds, showMix],
  );

  const geometry = useMemo(() => {
    if (series.length === 0) return null;
    const x = scaleLinear()
      .domain([0, result.nyquistHz])
      .range([SPEC_MARGIN.left, SPEC_WIDTH - SPEC_MARGIN.right]);
    let maxValue = 0;
    for (const item of series) {
      const values =
        mode === 'amplitude' ? item.analysis.spectrum.amplitudeSpectrumMv : item.analysis.spectrum.psdMv2PerHz;
      for (const value of values) if (value > maxValue) maxValue = value;
    }
    const y = scaleLinear()
      .domain([0, maxValue > 0 ? maxValue * 1.14 : 1])
      .nice(4)
      .range([SPEC_HEIGHT - SPEC_MARGIN.bottom, SPEC_MARGIN.top]);
    const lines = series.map((item) => {
      const spectrum = item.analysis.spectrum;
      const values = mode === 'amplitude' ? spectrum.amplitudeSpectrumMv : spectrum.psdMv2PerHz;
      return {
        ...item,
        points: maxPooledPoints(values, spectrum.frequenciesHz, (freq) => x(freq), (value) => y(value)),
      };
    });
    return { x, y, lines, maxValue };
  }, [series, mode, result.nyquistHz]);

  if (!geometry) {
    return (
      <div className={cn('px-5 py-10 text-sm leading-relaxed text-ink-soft', className)}>
        No channels are selected for display. Enable at least one channel to draw the spectrum.
      </div>
    );
  }

  const { x, y, lines } = geometry;
  const plotLeft = SPEC_MARGIN.left;
  const plotRight = SPEC_WIDTH - SPEC_MARGIN.right;
  const plotTop = SPEC_MARGIN.top;
  const plotBottom = SPEC_HEIGHT - SPEC_MARGIN.bottom;
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(4);
  const formatTick = (value: number): string => (mode === 'psd' ? fmtSci(value) : fmt(value, 2));
  const readable = `Synthetic multi-channel single-sided ${mode === 'amplitude' ? 'amplitude spectrum in millivolts' : 'power spectral density in millivolts squared per hertz'} from 0 to ${fmt(result.nyquistHz, 1)} hertz, ${result.windowFunction} window, frequency resolution ${fmt(result.frequencyResolutionHz, 3)} hertz. Plotted series: ${lines.map((line) => `${line.label}, dominant bin ${fmt(line.analysis.dominantPeak.frequencyHz, 3)} hertz`).join('; ')}. Nyquist frequency ${fmt(result.nyquistHz, 1)} hertz. Conventional bands are shaded as half-open bin ranges.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${SPEC_WIDTH} ${SPEC_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="signal-lab-spectrum-plot"
          data-mode={mode}
          className="h-auto w-full min-w-[560px]"
        >
          {series[0]?.analysis.bands.map((band, index) => {
            if (band.lowHz >= result.nyquistHz) return null;
            const high = Math.min(band.highHz, result.nyquistHz);
            const left = x(band.lowHz);
            const right = x(high);
            const width = Math.max(0, right - left);
            if (width <= 0.01) return null;
            return (
              <rect
                key={band.band}
                x={left}
                y={plotTop}
                width={width}
                height={plotBottom - plotTop}
                fill={index % 2 === 0 ? 'var(--jade)' : 'var(--orange)'}
                opacity={0.09}
                data-band={band.band}
              />
            );
          })}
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
                {formatTick(tick)}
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
                {fmt(tick, tick < 10 ? 1 : 0)}
              </text>
            </g>
          ))}
          <line
            x1={plotRight}
            x2={plotRight}
            y1={plotTop}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.4}
            strokeDasharray="4 3"
          />
          <text x={plotRight - 4} y={plotTop + 12} textAnchor="end" className={TICK_LABEL}>
            Nyquist {fmt(result.nyquistHz, 1)} Hz
          </text>
          <line
            x1={plotLeft}
            x2={plotRight}
            y1={plotBottom}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.2}
          />
          <line
            x1={plotLeft}
            x2={plotLeft}
            y1={plotTop}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.2}
          />
          {lines.map((line) => (
            <polyline
              key={line.id}
              points={line.points}
              fill="none"
              stroke={line.color}
              strokeWidth={line.id === 'mix' ? 1.9 : 1.4}
              strokeDasharray={line.dash}
              strokeLinejoin="round"
              data-testid={`signal-lab-spectrum-${line.id}`}
            />
          ))}
          <text x={(plotLeft + plotRight) / 2} y={SPEC_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
            Frequency (Hz)
          </text>
          <text
            x={18}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 18 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            {mode === 'amplitude' ? 'Amplitude (mV)' : 'PSD (mV²/Hz)'}
          </text>
        </svg>
      </div>
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-4 py-2.5 font-mono text-[10px] text-muted"
        aria-label="Plotted synthetic spectra"
      >
        {lines.map((line) => (
          <li key={line.id} className="inline-flex items-center gap-2">
            <svg width="22" height="8" aria-hidden="true" className="shrink-0">
              <line
                x1="0"
                x2="22"
                y1="4"
                y2="4"
                stroke={line.color}
                strokeWidth="2"
                strokeDasharray={line.dash}
              />
            </svg>
            {line.label} · dominant {fmt(line.analysis.dominantPeak.frequencyHz, 3)} Hz
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------- filtered/original */

export interface SignalLabFilterPlotProps {
  readonly result: SignalLabResult;
  /** Channel ID or "mix". */
  readonly targetId: string;
  readonly className?: string;
}

export function SignalLabFilterPlot({ result, targetId, className }: SignalLabFilterPlotProps) {
  const targetChannel = result.channels.find((channel) => channel.id === targetId) ?? result.channels[0]!;
  const target = targetId === 'mix' ? result.mix : targetChannel;
  const label = targetId === 'mix' ? result.mix.label : targetChannel.name;
  const geometry = useMemo(() => {
    const raw = target.rawSignalMv;
    const analysed = target.signalMv;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (let index = 0; index < raw.length; index += 1) {
      const a = raw[index] as number;
      const b = analysed[index] as number;
      if (a < min) min = a;
      if (a > max) max = a;
      if (b < min) min = b;
      if (b > max) max = b;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = -1;
      max = 1;
    }
    const pad = max - min > 1e-9 ? (max - min) * 0.12 : 0.5;
    const x = scaleLinear()
      .domain([0, Math.max(result.durationS, 1e-9)])
      .range([WAVE_MARGIN.left, WAVE_WIDTH - WAVE_MARGIN.right]);
    const y = scaleLinear()
      .domain([min - pad, max + pad])
      .nice(4)
      .range([WAVE_HEIGHT - WAVE_MARGIN.bottom, WAVE_MARGIN.top]);
    const stride = Math.max(1, Math.ceil(raw.length / MAX_WAVE_POINTS));
    const build = (source: readonly number[]): string => {
      const parts: string[] = [];
      for (let index = 0; index < source.length; index += stride) {
        parts.push(
          `${x(result.timesS[index] as number).toFixed(2)},${y(source[index] as number).toFixed(2)}`,
        );
      }
      const last = source.length - 1;
      if (last % stride !== 0) {
        parts.push(
          `${x(result.timesS[last] as number).toFixed(2)},${y(source[last] as number).toFixed(2)}`,
        );
      }
      return parts.join(' ');
    };
    return { x, y, rawPoints: build(raw), analysedPoints: build(analysed), min, max };
  }, [result, target]);

  const { x, y, rawPoints, analysedPoints, min, max } = geometry;
  const plotLeft = WAVE_MARGIN.left;
  const plotRight = WAVE_WIDTH - WAVE_MARGIN.right;
  const plotTop = WAVE_MARGIN.top;
  const plotBottom = WAVE_HEIGHT - WAVE_MARGIN.bottom;
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(5);
  const filterText =
    result.filterMode === 'none'
      ? 'No filter is active, so the original and analysed signals coincide.'
      : `${result.filterMode === 'bandpass' ? 'Band-pass' : 'Band-stop'} zero-phase filter, ${fmt(result.filterLowHz, 2)} to ${fmt(result.filterHighHz, 2)} hertz with 1 hertz raised-cosine edges.`;
  const readable = `Synthetic filtered versus original signal for ${label}. Faint dashed line: original generated signal. Strong line: analysed signal. ${filterText} Amplitude ranges from ${fmt(min, 3)} to ${fmt(max, 3)} millivolts over ${fmt(result.durationS, 2)} seconds.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${WAVE_WIDTH} ${WAVE_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="signal-lab-filter-plot"
          data-filter-active={result.filtered ? 'true' : 'false'}
          className="h-auto w-full min-w-[560px]"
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
                {fmt(tick, 2)}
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
                {fmt(tick, tick < 1 ? 2 : 1)}
              </text>
            </g>
          ))}
          <line
            x1={plotLeft}
            x2={plotRight}
            y1={plotBottom}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.2}
          />
          <line
            x1={plotLeft}
            x2={plotLeft}
            y1={plotTop}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.2}
          />
          <polyline
            points={rawPoints}
            fill="none"
            stroke="var(--viz-line-strong)"
            strokeWidth={1.1}
            strokeDasharray="5 3"
            strokeLinejoin="round"
            data-testid="signal-lab-filter-raw"
          />
          <polyline
            points={analysedPoints}
            fill="none"
            stroke="var(--viz-signal)"
            strokeWidth={1.5}
            strokeLinejoin="round"
            data-testid="signal-lab-filter-analysed"
          />
          <text x={(plotLeft + plotRight) / 2} y={WAVE_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
            Time (s)
          </text>
          <text
            x={17}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 17 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            Amplitude (mV)
          </text>
          <text x={plotLeft} y={plotTop - 7} className={TICK_LABEL}>
            original (dashed) · analysed (solid)
          </text>
        </svg>
      </div>
      <p className="border-t border-line px-4 py-2.5 text-[11px] leading-relaxed text-muted">
        {label}. {filterText} The filter is circular over the finite record: edge samples can show
        wrap-around, and overlapping components are attenuated rather than separated perfectly.
      </p>
    </div>
  );
}

/* --------------------------------------------------- event-related average */

const EVENT_WIDTH = 880;
const EVENT_HEIGHT = 320;
const EVENT_MARGIN = { top: 22, right: 22, bottom: 48, left: 68 };

export interface SignalLabEventPlotProps {
  readonly result: SignalLabResult;
  readonly className?: string;
}

export function SignalLabEventPlot({ result, className }: SignalLabEventPlotProps) {
  const event = result.eventRelated;
  const geometry = useMemo(() => {
    const all = [...event.singleTrialMv, ...event.averageMv];
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const value of all) {
      if (value < min) min = value;
      if (value > max) max = value;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = -1;
      max = 1;
    }
    const pad = max - min > 1e-9 ? (max - min) * 0.14 : 0.5;
    const x = scaleLinear()
      .domain([0, Math.max(result.durationS, 1e-9)])
      .range([EVENT_MARGIN.left, EVENT_WIDTH - EVENT_MARGIN.right]);
    const y = scaleLinear()
      .domain([min - pad, max + pad])
      .nice(4)
      .range([EVENT_HEIGHT - EVENT_MARGIN.bottom, EVENT_MARGIN.top]);
    const stride = Math.max(1, Math.ceil(event.timesS.length / MAX_WAVE_POINTS));
    const build = (source: readonly number[]): string => {
      const parts: string[] = [];
      for (let index = 0; index < source.length; index += stride) {
        parts.push(
          `${x(event.timesS[index] as number).toFixed(2)},${y(source[index] as number).toFixed(2)}`,
        );
      }
      const last = source.length - 1;
      if (last % stride !== 0) {
        parts.push(
          `${x(event.timesS[last] as number).toFixed(2)},${y(source[last] as number).toFixed(2)}`,
        );
      }
      return parts.join(' ');
    };
    return {
      x,
      y,
      singlePoints: build(event.singleTrialMv),
      averagePoints: build(event.averageMv),
      min,
      max,
    };
  }, [event, result.durationS]);

  const { x, y, singlePoints, averagePoints, min, max } = geometry;
  const plotLeft = EVENT_MARGIN.left;
  const plotRight = EVENT_WIDTH - EVENT_MARGIN.right;
  const plotTop = EVENT_MARGIN.top;
  const plotBottom = EVENT_HEIGHT - EVENT_MARGIN.bottom;
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(5);
  const responseLeft = x(event.responseWindowS[0]);
  const responseRight = x(event.responseWindowS[1]);
  const readable = `Synthetic event-related demonstration, not a real ERP. ${event.trialCount} seeded noise trials are averaged. Faint line: single trial; strong line: average. Synthetic event at ${fmt(event.eventTimeS, 2)} seconds; synthetic response window from ${fmt(event.responseWindowS[0], 2)} to ${fmt(event.responseWindowS[1], 2)} seconds at ${fmt(event.responseFrequencyHz, 2)} hertz. Baseline RMS ${fmt(event.baselineRmsMv, 3)} millivolts; response-window RMS ${fmt(event.responseWindowRmsMv, 3)} millivolts. Amplitude ranges from ${fmt(min, 3)} to ${fmt(max, 3)} millivolts.`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${EVENT_WIDTH} ${EVENT_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="signal-lab-event-plot"
          className="h-auto w-full min-w-[560px]"
        >
          <rect
            x={Math.min(responseLeft, responseRight)}
            y={plotTop}
            width={Math.max(1, Math.abs(responseRight - responseLeft))}
            height={plotBottom - plotTop}
            fill="var(--orange)"
            opacity={0.1}
            data-testid="signal-lab-event-response-window"
          />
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
                {fmt(tick, 2)}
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
                {fmt(tick, tick < 1 ? 2 : 1)}
              </text>
            </g>
          ))}
          <line
            x1={x(event.eventTimeS)}
            x2={x(event.eventTimeS)}
            y1={plotTop}
            y2={plotBottom}
            stroke="var(--viz-signal)"
            strokeWidth={1.2}
            strokeDasharray="4 3"
          />
          <text
            x={x(event.eventTimeS) + 5}
            y={plotTop + 12}
            className={TICK_LABEL}
            textAnchor={x(event.eventTimeS) > plotRight - 80 ? 'end' : 'start'}
          >
            event
          </text>
          <line
            x1={plotLeft}
            x2={plotRight}
            y1={plotBottom}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.2}
          />
          <line
            x1={plotLeft}
            x2={plotLeft}
            y1={plotTop}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.2}
          />
          <polyline
            points={singlePoints}
            fill="none"
            stroke="var(--viz-line-strong)"
            strokeWidth={0.9}
            strokeDasharray="3 3"
            strokeLinejoin="round"
            data-testid="signal-lab-event-single"
          />
          <polyline
            points={averagePoints}
            fill="none"
            stroke="var(--viz-node-jade)"
            strokeWidth={1.8}
            strokeLinejoin="round"
            data-testid="signal-lab-event-average"
          />
          <text x={(plotLeft + plotRight) / 2} y={EVENT_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
            Time (s)
          </text>
          <text
            x={17}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 17 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            Amplitude (mV)
          </text>
          <text x={plotLeft} y={plotTop - 7} className={TICK_LABEL}>
            single trial (dashed) · {event.trialCount}-trial average (solid)
          </text>
        </svg>
      </div>
      <dl className="grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-4">
        {[
          ['Trials averaged', String(event.trialCount)],
          ['Baseline RMS', `${fmt(event.baselineRmsMv, 3)} mV`],
          ['Response-window RMS', `${fmt(event.responseWindowRmsMv, 3)} mV`],
          ['Response frequency', `${fmt(event.responseFrequencyHz, 2)} Hz`],
        ].map(([term, value]) => (
          <div key={term} className="bg-raised px-4 py-2.5">
            <dt className="label-mono text-[10px] text-muted">{term}</dt>
            <dd className="mt-1 font-mono text-sm text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
