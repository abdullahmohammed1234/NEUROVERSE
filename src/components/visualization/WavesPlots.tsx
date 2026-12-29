import { useEffect, useMemo, useRef, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import type { SpectrogramResult, WavesSimulationResult } from '@/engine';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/utils/cn';

/**
 * WAVES visualizations. All traces, peaks, and spectrogram pixels are read
 * from the computed WavesSimulationResult. These components never generate a
 * signal or compute a spectrum themselves.
 *
 * Colours come from the design tokens (--viz-* / --paper / --jade / --orange),
 * so the plates follow the light and dark themes.
 */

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

/* ------------------------------------------------------------- time domain */

interface SignalTimePlotProps {
  readonly result: WavesSimulationResult;
  /** Zoom window width in seconds from t = 0, or null for the full signal. */
  readonly zoomS: number | null;
  readonly className?: string;
}

const TIME_WIDTH = 880;
const TIME_HEIGHT = 320;
const TIME_MARGIN = { top: 20, right: 22, bottom: 48, left: 68 };
const MAX_TIME_POINTS = 1800;

export function SignalTimePlot({ result, zoomS, className }: SignalTimePlotProps) {
  const data = result.data;

  const geometry = useMemo(() => {
    const { timesS, rawSignalMv, signalMv, sampleRateHz, filtered, durationS } = data;
    const viewS = zoomS === null ? durationS : Math.min(zoomS, durationS);
    const lastIndex = Math.max(
      0,
      Math.min(timesS.length - 1, Math.floor(viewS * sampleRateHz + 1e-6)),
    );
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (let index = 0; index <= lastIndex; index += 1) {
      const analysed = signalMv[index] as number;
      if (analysed < min) min = analysed;
      if (analysed > max) max = analysed;
      if (filtered) {
        const raw = rawSignalMv[index] as number;
        if (raw < min) min = raw;
        if (raw > max) max = raw;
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
      .range([TIME_MARGIN.left, TIME_WIDTH - TIME_MARGIN.right]);
    const y = scaleLinear()
      .domain([min - pad, max + pad])
      .nice(4)
      .range([TIME_HEIGHT - TIME_MARGIN.bottom, TIME_MARGIN.top]);
    const stride = Math.max(1, Math.ceil((lastIndex + 1) / MAX_TIME_POINTS));
    const build = (source: readonly number[]): string => {
      const parts: string[] = [];
      for (let index = 0; index <= lastIndex; index += stride) {
        parts.push(`${x(timesS[index] as number).toFixed(2)},${y(source[index] as number).toFixed(2)}`);
      }
      if (lastIndex % stride !== 0) {
        parts.push(
          `${x(timesS[lastIndex] as number).toFixed(2)},${y(source[lastIndex] as number).toFixed(2)}`,
        );
      }
      return parts.join(' ');
    };
    return {
      viewS,
      lastIndex,
      min,
      max,
      x,
      y,
      analysedPoints: build(signalMv),
      rawPoints: filtered ? build(rawSignalMv) : null,
      stride,
    };
  }, [data, zoomS]);

  const { viewS, min, max, x, y, analysedPoints, rawPoints, stride } = geometry;
  const plotLeft = TIME_MARGIN.left;
  const plotRight = TIME_WIDTH - TIME_MARGIN.right;
  const plotTop = TIME_MARGIN.top;
  const plotBottom = TIME_HEIGHT - TIME_MARGIN.bottom;
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(5);

  const readable = `Synthetic time-domain signal from 0 to ${fmt(viewS, 3)} seconds, sampled at ${data.sampleRateHz} hertz. ${data.filtered ? 'Analysed signal after filtering' : 'Signal'} amplitude ranges from ${fmt(min, 3)} to ${fmt(max, 3)} millivolts.${
    data.filtered
      ? ` The faint trace is the raw generated signal; the strong trace is the analysed signal after the ${data.filter?.mode === 'bandpass' ? 'band-pass' : 'band-stop'} filter (${fmt(data.filter?.lowHz ?? 0, 2)} to ${fmt(data.filter?.highHz ?? 0, 2)} hertz).`
      : ''
  }`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${TIME_WIDTH} ${TIME_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="waves-time-plot"
          data-zoom-s={String(viewS)}
          className="h-auto w-full min-w-[560px]"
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
                {fmt(tick, tick < 1 ? 2 : 1)}
              </text>
            </g>
          ))}

          <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />
          <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />

          {rawPoints ? (
            <polyline
              points={rawPoints}
              fill="none"
              stroke="var(--viz-line-strong)"
              strokeWidth={1}
              strokeLinejoin="round"
              data-testid="waves-time-raw"
            />
          ) : null}
          <polyline
            points={analysedPoints}
            fill="none"
            stroke="var(--viz-node)"
            strokeWidth={1.4}
            strokeLinejoin="round"
            data-testid="waves-time-analysed"
          />

          <text x={(plotLeft + plotRight) / 2} y={TIME_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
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
            {data.filtered ? 'raw (faint) · analysed (strong)' : 'analysed signal'}
            {stride > 1 ? ` · drawn every ${stride} samples` : ''}
          </text>
        </svg>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- frequency domain */

export type SpectrumMode = 'amplitude' | 'psd';

interface SpectrumPlotProps {
  readonly result: WavesSimulationResult;
  readonly mode: SpectrumMode;
  readonly className?: string;
}

const SPECTRUM_WIDTH = 880;
const SPECTRUM_HEIGHT = 330;
const SPECTRUM_MARGIN = { top: 30, right: 24, bottom: 52, left: 82 };
const MAX_SPECTRUM_POINTS = 1100;

export function SpectrumPlot({ result, mode, className }: SpectrumPlotProps) {
  const data = result.data;

  const geometry = useMemo(() => {
    const frequencies = data.frequenciesHz;
    const values = mode === 'amplitude' ? data.amplitudeSpectrumMv : data.psdMv2PerHz;
    const binCount = values.length;
    const nyquist = data.nyquistHz;
    const x = scaleLinear()
      .domain([0, nyquist])
      .range([SPECTRUM_MARGIN.left, SPECTRUM_WIDTH - SPECTRUM_MARGIN.right]);
    let maxValue = 0;
    for (const value of values) {
      if (value > maxValue) maxValue = value;
    }
    const yTop = maxValue > 0 ? maxValue * 1.14 : 1;
    const y = scaleLinear()
      .domain([0, yTop])
      .nice(4)
      .range([SPECTRUM_HEIGHT - SPECTRUM_MARGIN.bottom, SPECTRUM_MARGIN.top]);

    // Max-pooling keeps peak heights while bounding the number of SVG points.
    const bucket = Math.max(1, Math.ceil(binCount / MAX_SPECTRUM_POINTS));
    const points: string[] = [];
    const area: string[] = [`${x(0).toFixed(2)},${y(0).toFixed(2)}`];
    for (let start = 0; start < binCount; start += bucket) {
      const end = Math.min(binCount, start + bucket);
      let bestIndex = start;
      let bestValue = Number.NEGATIVE_INFINITY;
      for (let index = start; index < end; index += 1) {
        const value = values[index] as number;
        if (value > bestValue) {
          bestValue = value;
          bestIndex = index;
        }
      }
      const pointX = x(frequencies[bestIndex] as number);
      const pointY = y(bestValue);
      points.push(`${pointX.toFixed(2)},${pointY.toFixed(2)}`);
      area.push(`${pointX.toFixed(2)},${pointY.toFixed(2)}`);
    }
    area.push(`${x(nyquist).toFixed(2)},${y(0).toFixed(2)}`);

    const binFor = (frequencyHz: number): number => {
      const index = Math.round(frequencyHz / data.frequencyResolutionHz);
      return Math.min(binCount - 1, Math.max(0, index));
    };
    const dominantBin = binFor(data.peakFrequencyHz);
    const dominant = {
      frequencyHz: data.peakFrequencyHz,
      value: values[dominantBin] as number,
      cx: x(data.peakFrequencyHz),
      cy: y(values[dominantBin] as number),
    };
    const peakMarkers = data.peaks.map((peak) => {
      const bin = binFor(peak.frequencyHz);
      return {
        frequencyHz: peak.frequencyHz,
        cx: x(peak.frequencyHz),
        cy: y(values[bin] as number),
      };
    });
    return { x, y, polyline: points.join(' '), polygon: area.join(' '), dominant, peakMarkers };
  }, [data, mode]);

  const { x, y, polyline, polygon, dominant, peakMarkers } = geometry;
  const plotLeft = SPECTRUM_MARGIN.left;
  const plotRight = SPECTRUM_WIDTH - SPECTRUM_MARGIN.right;
  const plotTop = SPECTRUM_MARGIN.top;
  const plotBottom = SPECTRUM_HEIGHT - SPECTRUM_MARGIN.bottom;
  const xTicks = x.ticks(6);
  const yTicks = y.ticks(4);
  const formatTick = (value: number): string => (mode === 'psd' ? fmtSci(value) : fmt(value, 2));
  const bands = data.bands;
  const unitLong =
    mode === 'amplitude'
      ? `${fmt(data.peakAmplitudeMv, 3)} millivolts`
      : `PSD ${fmtSci(dominant.value)} millivolts squared per hertz`;
  const readable = `Single-sided ${mode === 'amplitude' ? 'amplitude spectrum in millivolts' : 'power spectral density in millivolts squared per hertz'} over 0 to ${fmt(data.nyquistHz, 1)} hertz, ${data.windowFunction} window, frequency resolution ${fmt(data.frequencyResolutionHz, 3)} hertz. Dominant peak at ${fmt(data.peakFrequencyHz, 3)} hertz (bin centre), ${unitLong}. ${data.peaks.length} detected ${data.peaks.length === 1 ? 'peak' : 'peaks'}: ${data.peaks.map((peak) => `${fmt(peak.frequencyHz, 3)} hertz`).join(', ') || 'none'}. Nyquist frequency ${fmt(data.nyquistHz, 1)} hertz. Shaded conventional bands: Delta 0.5 to 4, Theta 4 to 8, Alpha 8 to 13, Beta 13 to 30, Gamma 30 to 100 hertz (half-open bin ranges).`;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Scrollable chart">
        <svg
          viewBox={`0 0 ${SPECTRUM_WIDTH} ${SPECTRUM_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid="waves-spectrum-plot"
          data-mode={mode}
          data-peak-frequency-hz={String(data.peakFrequencyHz)}
          data-peak-amplitude-mv={fmt(data.peakAmplitudeMv, 4)}
          data-nyquist-hz={String(data.nyquistHz)}
          data-frequency-resolution-hz={String(data.frequencyResolutionHz)}
          className="h-auto w-full min-w-[560px]"
        >
          {/* Band regions */}
          {bands.map((band, index) => {
            if (band.lowHz >= data.nyquistHz) return null;
            const high = Math.min(band.highHz, data.nyquistHz);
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
                opacity={0.1}
                data-band={band.band}
              >
                <title>{`${band.label}: ${band.lowHz}–${band.highHz} Hz`}</title>
              </rect>
            );
          })}

          {yTicks.map((tick) => (
            <g key={`y-${tick}`}>
              <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} stroke="var(--viz-line)" strokeWidth={1} />
              <text x={plotLeft - 8} y={y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                {formatTick(tick)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <g key={`x-${tick}`}>
              <line x1={x(tick)} x2={x(tick)} y1={plotTop} y2={plotBottom} stroke="var(--viz-line)" strokeWidth={1} />
              <text x={x(tick)} y={plotBottom + 18} textAnchor="middle" className={TICK_LABEL}>
                {fmt(tick, tick < 10 ? 1 : 0)}
              </text>
            </g>
          ))}

          {/* Nyquist marker */}
          <line
            x1={plotRight}
            x2={plotRight}
            y1={plotTop}
            y2={plotBottom}
            stroke="var(--viz-line-strong)"
            strokeWidth={1.4}
            strokeDasharray="4 3"
            data-testid="waves-nyquist-marker"
          />
          <text x={plotRight - 4} y={plotTop + 12} textAnchor="end" className={TICK_LABEL}>
            Nyquist {fmt(data.nyquistHz, 1)} Hz
          </text>

          {/* Axes */}
          <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />
          <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} stroke="var(--viz-line-strong)" strokeWidth={1.2} />

          <polygon points={polygon} fill="var(--jade)" opacity={0.18} />
          <polyline points={polyline} fill="none" stroke="var(--viz-node)" strokeWidth={1.3} strokeLinejoin="round" />

          {/* Detected peaks */}
          {peakMarkers.map((peak) => (
            <circle
              key={peak.frequencyHz}
              cx={peak.cx}
              cy={peak.cy}
              r={2.6}
              fill="var(--viz-node-jade)"
              stroke="var(--viz-surface)"
              strokeWidth={1}
            />
          ))}
          <line
            x1={dominant.cx}
            x2={dominant.cx}
            y1={dominant.cy}
            y2={plotBottom}
            stroke="var(--viz-signal)"
            strokeWidth={1}
            strokeDasharray="2 3"
          />
          <circle
            cx={dominant.cx}
            cy={dominant.cy}
            r={4.6}
            fill="var(--viz-signal)"
            stroke="var(--viz-surface)"
            strokeWidth={1.5}
            data-testid="waves-dominant-peak"
          />
          <text
            x={dominant.cx > plotLeft + (plotRight - plotLeft) * 0.72 ? dominant.cx - 9 : dominant.cx + 9}
            y={Math.max(plotTop + 28, dominant.cy - 10)}
            textAnchor={dominant.cx > plotLeft + (plotRight - plotLeft) * 0.72 ? 'end' : 'start'}
            className="fill-[var(--viz-node)] font-mono text-[11px]"
          >
            peak {fmt(data.peakFrequencyHz, 3)} Hz · {mode === 'amplitude' ? `${fmt(data.peakAmplitudeMv, 3)} mV` : `${fmtSci(dominant.value)} mV²/Hz`}
          </text>

          <text x={(plotLeft + plotRight) / 2} y={SPECTRUM_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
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
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-4 py-2.5 font-mono text-[10px] text-muted" aria-label="Conventional frequency bands shaded in the spectrum">
        {bands.map((band, index) => (
          <li key={band.band} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-[1px]"
              style={{
                background: index % 2 === 0 ? 'var(--jade)' : 'var(--orange)',
                opacity: 0.45,
              }}
            />
            {band.label} {band.lowHz}–{band.highHz} Hz
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- spectrogram */

interface SpectrogramCanvasProps {
  readonly spectrogram: SpectrogramResult;
  readonly nyquistHz: number;
  readonly className?: string;
}

const CANVAS_WIDTH = 880;
const CANVAS_HEIGHT = 320;

type Rgb = readonly [number, number, number];

function parseColor(value: string, fallback: Rgb): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return fallback;
  const hex = match[1] as string;
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/**
 * STFT spectrogram drawn on a Canvas 2D surface from `amplitudesMv[frame][bin]`.
 * Colour maps relative magnitude in dB (clamped to −60..0 dB relative to the
 * strongest frame/bin): surface (quiet) → jade → orange (strong).
 */
export function SpectrogramCanvas({ spectrogram, nyquistHz, className }: SpectrogramCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { resolved } = useTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (spectrogram.frameCount === 0 || spectrogram.amplitudesMv.length === 0) {
      setFailed(true);
      return;
    }
    try {
      if (typeof canvas.getContext !== 'function') {
        setFailed(true);
        return;
      }
      const context = canvas.getContext('2d');
      if (!context) {
        setFailed(true);
        return;
      }
      const binCount = spectrogram.frequenciesHz.length;
      const frameCount = spectrogram.frameCount;
      const offscreen = document.createElement('canvas');
      offscreen.width = frameCount;
      offscreen.height = binCount;
      const offscreenContext = typeof offscreen.getContext === 'function' ? offscreen.getContext('2d') : null;
      if (!offscreenContext) {
        setFailed(true);
        return;
      }
      const styles = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
      const low = parseColor(styles?.getPropertyValue('--viz-surface') ?? '', [236, 231, 220]);
      const mid = parseColor(styles?.getPropertyValue('--jade') ?? '', [102, 140, 135]);
      const high = parseColor(styles?.getPropertyValue('--orange') ?? '', [229, 138, 85]);
      const reference = spectrogram.maxAmplitudeMv > 0 ? spectrogram.maxAmplitudeMv : 1;
      const pixels = offscreenContext.createImageData(frameCount, binCount);
      for (let frame = 0; frame < frameCount; frame += 1) {
        const column = spectrogram.amplitudesMv[frame] as number[];
        for (let bin = 0; bin < binCount; bin += 1) {
          const amplitude = column[bin] as number;
          const db = 20 * Math.log10(Math.max(amplitude, 1e-12) / reference);
          const normalized = Math.min(1, Math.max(0, (db + 60) / 60));
          const color =
            normalized < 0.5 ? mix(low, mid, normalized * 2) : mix(mid, high, (normalized - 0.5) * 2);
          const row = binCount - 1 - bin; // high frequencies at the top
          const offset = (row * frameCount + frame) * 4;
          pixels.data[offset] = color[0];
          pixels.data[offset + 1] = color[1];
          pixels.data[offset + 2] = color[2];
          pixels.data[offset + 3] = 255;
        }
      }
      offscreenContext.putImageData(pixels, 0, 0);
      canvas.width = CANVAS_WIDTH;
      canvas.height = CANVAS_HEIGHT;
      context.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      context.imageSmoothingEnabled = true;
      context.drawImage(offscreen, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [spectrogram, resolved]);

  const firstTime = spectrogram.timesS[0] ?? 0;
  const lastTime = spectrogram.timesS[spectrogram.timesS.length - 1] ?? 0;

  if (spectrogram.frameCount === 0) {
    return (
      <div data-testid="waves-spectrogram-fallback" className={cn('px-5 py-10 text-sm leading-relaxed text-ink-soft', className)}>
        The signal is shorter than one spectrogram window, so no time-frequency frames were computed.
      </div>
    );
  }

  const readable = `Synthetic spectrogram of the analysed signal. Vertical axis: frequency from 0 hertz at the bottom to ${fmt(nyquistHz, 1)} hertz at the top. Horizontal axis: frame centre time from ${fmt(firstTime, 3)} to ${fmt(lastTime, 3)} seconds, ${spectrogram.frameCount} frames. STFT window ${fmt(spectrogram.windowDurationS, 3)} s (${spectrogram.windowLength} samples) periodic Hann, hop ${fmt(spectrogram.timeStepS, 3)} s, frequency spacing ${fmt(spectrogram.frequencyResolutionHz, 3)} hertz. Colour shows relative magnitude in decibels from minus 60 (surface colour) to 0 (orange).`;

  return (
    <div className={cn('min-w-0', className)}>
      {failed ? (
        <div
          data-testid="waves-spectrogram-fallback"
          role="img"
          aria-label={readable}
          className="px-5 py-10 text-sm leading-relaxed text-ink-soft"
        >
          Spectrogram rendering needs a canvas-capable browser. The computation succeeded:{' '}
          {spectrogram.frameCount} frames × {spectrogram.frequenciesHz.length} frequency bins
          (spacing {fmt(spectrogram.frequencyResolutionHz, 2)} Hz, window{' '}
          {fmt(spectrogram.windowDurationS, 3)} s, hop {fmt(spectrogram.timeStepS, 3)} s).
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          role="img"
          aria-label={readable}
          data-testid="waves-spectrogram-canvas"
          className="block h-auto w-full"
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
        <span>
          {spectrogram.frameCount} frames · 0 → {fmt(nyquistHz, 1)} Hz (bottom → top)
        </span>
        <span>
          frame centres {fmt(firstTime, 2)}–{fmt(lastTime, 2)} s · Δf {fmt(spectrogram.frequencyResolutionHz, 1)} Hz · hop {fmt(spectrogram.timeStepS, 3)} s
        </span>
        <span>−60 dB → 0 dB (surface → jade → orange)</span>
      </div>
    </div>
  );
}
