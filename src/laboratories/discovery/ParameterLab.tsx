import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { scaleLinear } from 'd3-scale';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import type { SimulationParameterValue } from '@/engine/core';
import { GridSweepPanel } from './GridSweepPanel';
import {
  buildParameterValues,
  defaultSweepConfig,
  executeSweep,
  exportSweepJson,
  fixedParametersForConfig,
  formatSweepParameterValue,
  getSweepMetadata,
  listSweepMetadataForModel,
  listSweepModels,
  MAX_SAVED_SWEEPS,
  MAX_SWEEP_POINTS,
  MAX_SWEEP_REPLICATES,
  MIN_SWEEP_POINTS,
  MIN_SWEEP_REPLICATES,
  modelHasSeedParameter,
  rankSweepSensitivity,
  SENSITIVITY_METHOD_NOTE,
  SENSITIVITY_RANKING_NOTE,
  SWEEP_INTERVAL_NOTE,
  SWEEP_REPLICATE_POLICY_NOTE,
  SweepCancelledError,
  sweepInterpretation,
  validateSweepConfig,
  type SweepConfig,
  type SweepMetricDefinition,
  type SweepMetricSensitivity,
  type SweepParameterMetadata,
  type SweepPointResult,
  type SweepRecord,
} from '@/experiments/sweep';
import { useAlertDialogFocus } from '@/hooks/useAlertDialogFocus';
import { useSweepLibraryStore } from '@/stores/sweepLibraryStore';
import { formatDecimal, formatSigned } from '@/utils/format';
import { ErrorList, ReviewRow, formatDateShort } from './DiscoveryBits';

const MODELS = listSweepModels();

interface ChartSeriesPoint {
  readonly x: number;
  readonly y: number;
}

interface ChartBandPoint {
  readonly x: number;
  readonly lower: number;
  readonly upper: number;
}

interface SweepMetricChartProps {
  readonly definition: SweepMetricDefinition;
  readonly points: readonly SweepPointResult[];
  readonly precision: number;
}

const CHART_WIDTH = 680;
const CHART_HEIGHT = 270;
const CHART_MARGIN = { top: 22, right: 22, bottom: 52, left: 72 };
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
 * Line chart of actual sweep points only. The line connects adjacent completed
 * simulated points; failed/missing points break the line instead of being
 * interpolated.
 */
function SweepMetricChart({ definition, points, precision }: SweepMetricChartProps) {
  const completed = points.filter((point) => point.status === 'completed');
  const usable = completed.filter((point) => (point.metrics[definition.id] ?? null) !== null);
  const failedCount = points.length - completed.length;
  const missingCount = completed.length - usable.length;

  const geometry = useMemo(() => {
    if (usable.length === 0) return null;
    const intervalOf = (point: SweepPointResult) => {
      const interval = point.statistics?.[definition.id]?.interval;
      return interval && Number.isFinite(interval.lower) && Number.isFinite(interval.upper) ? interval : null;
    };
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const point of usable) {
      const y = point.metrics[definition.id] as number;
      minX = Math.min(minX, point.parameterValue);
      maxX = Math.max(maxX, point.parameterValue);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      const interval = intervalOf(point);
      if (interval) {
        minY = Math.min(minY, interval.lower);
        maxY = Math.max(maxY, interval.upper);
      }
    }
    const [xLow, xHigh] = padded(minX, maxX, 0.04);
    const [yLow, yHigh] = padded(minY, maxY, 0.14);
    const x = scaleLinear().domain([xLow, xHigh]).range([CHART_MARGIN.left, CHART_WIDTH - CHART_MARGIN.right]);
    const y = scaleLinear().domain([yLow, yHigh]).range([CHART_HEIGHT - CHART_MARGIN.bottom, CHART_MARGIN.top]);
    const segments: ChartSeriesPoint[][] = [];
    let current: ChartSeriesPoint[] = [];
    for (let index = 0; index < points.length; index += 1) {
      const point = points[index] as SweepPointResult;
      const metricValue = point.status === 'completed' ? point.metrics[definition.id] ?? null : null;
      if (metricValue === null) {
        if (current.length > 0) {
          segments.push(current);
          current = [];
        }
        continue;
      }
      const next: ChartSeriesPoint = { x: point.parameterValue, y: metricValue };
      const previous = current[current.length - 1];
      if (previous) {
        const expectedNext = points[index - 1];
        if (expectedNext && expectedNext.status !== 'completed') {
          segments.push(current);
          current = [next];
        } else {
          current.push(next);
        }
      } else {
        current = [next];
      }
    }
    if (current.length > 0) segments.push(current);
    const bandSegments: ChartBandPoint[][] = [];
    let currentBand: ChartBandPoint[] = [];
    for (let index = 0; index < points.length; index += 1) {
      const point = points[index] as SweepPointResult;
      const metricValue = point.status === 'completed' ? point.metrics[definition.id] ?? null : null;
      const interval = metricValue === null ? null : intervalOf(point);
      if (!interval) {
        if (currentBand.length > 0) {
          bandSegments.push(currentBand);
          currentBand = [];
        }
        continue;
      }
      const nextBand: ChartBandPoint = { x: point.parameterValue, lower: interval.lower, upper: interval.upper };
      const previousPoint = points[index - 1];
      if (currentBand.length > 0 && previousPoint && previousPoint.status === 'completed') {
        currentBand.push(nextBand);
      } else {
        if (currentBand.length > 0) bandSegments.push(currentBand);
        currentBand = [nextBand];
      }
    }
    if (currentBand.length > 0) bandSegments.push(currentBand);
    return { x, y, segments, bandSegments, minX, maxX, minY, maxY };
  }, [points, usable, definition.id]);

  if (!geometry) {
    return (
      <div className="px-4 py-8 text-center text-sm text-muted" data-testid={`sweep-chart-empty-${definition.id}`}>
        No finite completed values are available for {definition.label}. Failed or null results stay missing.
      </div>
    );
  }

  const plotLeft = CHART_MARGIN.left;
  const plotRight = CHART_WIDTH - CHART_MARGIN.right;
  const plotTop = CHART_MARGIN.top;
  const plotBottom = CHART_HEIGHT - CHART_MARGIN.bottom;
  const xTicks = geometry.x.ticks(5);
  const yTicks = geometry.y.ticks(5);
  const bandCount = geometry.bandSegments.filter((band) => band.length >= 2).length;
  const readable = `${definition.label} against swept parameter. Actual computed sweep points: ${usable.length} finite of ${points.length} proposed; ${failedCount} failed, ${missingCount} missing. X axis range ${formatDecimal(geometry.minX, precision)} to ${formatDecimal(geometry.maxX, precision)}; Y axis range ${formatDecimal(geometry.minY, 4)} to ${formatDecimal(geometry.maxY, 4)} ${definition.unit}. The line connects adjacent simulated points only and is not interpolated across gaps.${bandCount > 0 ? ' Shaded bands show the descriptive 95% t-interval for the mean of completed replicates at adjacent points; they describe simulated run variability only.' : ''}`;

  return (
    <div className="min-w-0">
      <div tabIndex={0} role="group" aria-label={`Scrollable chart: ${definition.label} sensitivity`} className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          role="img"
          aria-label={readable}
          data-testid={`sweep-chart-${definition.id}`}
          className="h-auto w-full min-w-[500px]"
        >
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
              <line x1={geometry.x(tick)} x2={geometry.x(tick)} y1={plotBottom} y2={plotBottom + 5} stroke="var(--viz-line-strong)" strokeWidth="1.2" />
              <text x={geometry.x(tick)} y={plotBottom + 20} textAnchor="middle" className={TICK_LABEL}>
                {formatSweepParameterValue(tick, Math.min(3, Math.max(0, precision)))}
              </text>
            </g>
          ))}
          {yTicks.map((tick) => (
            <g key={`ytick-${tick}`}>
              <line x1={plotLeft - 5} x2={plotLeft} y1={geometry.y(tick)} y2={geometry.y(tick)} stroke="var(--viz-line-strong)" strokeWidth="1.2" />
              <text x={plotLeft - 10} y={geometry.y(tick) + 4} textAnchor="end" className={TICK_LABEL}>
                {formatDecimal(tick, 4)}
              </text>
            </g>
          ))}
          <text x={(plotLeft + plotRight) / 2} y={CHART_HEIGHT - 10} textAnchor="middle" className={AXIS_LABEL}>
            Parameter value
          </text>
          <text
            x={16}
            y={(plotTop + plotBottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${(plotTop + plotBottom) / 2})`}
            className={AXIS_LABEL}
          >
            {definition.label} ({definition.unit})
          </text>
          {geometry.bandSegments
            .filter((band) => band.length >= 2)
            .map((band, index) => (
              <polygon
                key={`band-${index}`}
                data-testid={`sweep-band-${definition.id}`}
                points={[
                  ...band.map((point) => `${geometry.x(point.x).toFixed(2)},${geometry.y(point.upper).toFixed(2)}`),
                  ...[...band].reverse().map((point) => `${geometry.x(point.x).toFixed(2)},${geometry.y(point.lower).toFixed(2)}`),
                ].join(' ')}
                fill="var(--viz-signal)"
                fillOpacity="0.16"
                stroke="none"
              />
            ))}
          {geometry.segments.map((segment, index) => {
            if (segment.length === 1) {
              const point = segment[0] as ChartSeriesPoint;
              return (
                <circle key={`single-${index}`} cx={geometry.x(point.x)} cy={geometry.y(point.y)} r="3.4" fill="var(--viz-signal)" />
              );
            }
            return (
              <polyline
                key={`segment-${index}`}
                points={segment.map((point) => `${geometry.x(point.x).toFixed(2)},${geometry.y(point.y).toFixed(2)}`).join(' ')}
                fill="none"
                stroke="var(--viz-signal)"
                strokeWidth="1.8"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            );
          })}
          {geometry.segments.flatMap((segment, segmentIndex) =>
            segment.map((point) => (
              <circle
                key={`pt-${segmentIndex}-${point.x}`}
                cx={geometry.x(point.x)}
                cy={geometry.y(point.y)}
                r="3.2"
                fill="var(--viz-signal)"
                stroke="var(--viz-surface, transparent)"
                strokeWidth="0.8"
              />
            )),
          )}
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
        <span>{definition.label}</span>
        <span>
          {formatDecimal(geometry.minY, 4)} → {formatDecimal(geometry.maxY, 4)} {definition.unit} · {usable.length} simulated points
          {failedCount + missingCount > 0 ? ` · ${failedCount + missingCount} missing/failed` : ''}
        </span>
      </div>
    </div>
  );
}

function formatFixedValue(value: SimulationParameterValue): string {
  if (Array.isArray(value)) return `[${value.map((item) => formatDecimal(item, 4)).join(', ')}]`;
  if (typeof value === 'number') return formatDecimal(value, 6);
  return String(value);
}

function configKeyOf(config: SweepConfig): string {
  return JSON.stringify({
    title: config.title,
    researchQuestion: config.researchQuestion,
    modelId: config.modelId,
    parameterKey: config.parameterKey,
    min: Number.isFinite(config.min) ? config.min : 'nan',
    max: Number.isFinite(config.max) ? config.max : 'nan',
    pointCount: config.pointCount,
    seedPolicy: config.seedPolicy,
  });
}

function downloadText(filename: string, text: string, mime: string): boolean {
  try {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

function StatusBadge({ record, stale }: { readonly record: SweepRecord; readonly stale: boolean }) {
  if (stale) return <Badge tone="warning">Outdated</Badge>;
  const failed = record.points.filter((point) => point.status === 'failed').length;
  if (failed === record.points.length) return <Badge tone="warning">All points failed</Badge>;
  if (failed > 0) return <Badge tone="warning">{failed} failed</Badge>;
  return (
    <Badge tone="positive" dot>
      Actual engine output
    </Badge>
  );
}

function SensitivityTable({ sensitivity }: { readonly sensitivity: SweepMetricSensitivity }) {
  const rows = sensitivity.segments.filter((segment) => segment.absoluteSensitivity !== null || segment.deltaMetric !== null);
  return (
    <div data-testid={`sensitivity-${sensitivity.metricId}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-medium text-ink">
          {sensitivity.label} <span className="font-mono text-[11px] text-muted">({sensitivity.unit})</span>
        </h4>
        <span className="font-mono text-[11px] text-muted">
          net: {sensitivity.overallDirection} · {sensitivity.finitePointCount} finite points
          {sensitivity.failedPointCount > 0 ? ` · ${sensitivity.failedPointCount} failed` : ''}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 text-xs leading-relaxed text-muted">
          No adjacent completed points have finite values for this metric, so no sensitivity interval can be calculated.
        </p>
      ) : (
        <div tabIndex={0} role="region" aria-label="Scrollable sensitivity interval table" className="mt-2 overflow-x-auto rounded-sm border border-line">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <caption className="sr-only">
              Finite-difference sensitivity for {sensitivity.label} between adjacent simulated sweep points
            </caption>
            <thead>
              <tr className="border-b border-line-strong bg-paper">
                <th scope="col" className="label-mono px-3 py-2 text-muted">Interval</th>
                <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Δparameter</th>
                <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Δmetric</th>
                <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Absolute Δy/Δx</th>
                <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Normalized</th>
                <th scope="col" className="label-mono px-3 py-2 text-muted">Direction / note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((segment) => (
                <tr key={`${sensitivity.metricId}-${segment.segmentIndex}`}>
                  <th scope="row" className="whitespace-nowrap px-3 py-2 font-mono font-normal text-ink-soft">
                    {formatDecimal(segment.parameterFrom, 4)} → {formatDecimal(segment.parameterTo, 4)}
                  </th>
                  <td className="px-3 py-2 text-right font-mono text-ink-soft">{formatSigned(segment.deltaParameter, 4)}</td>
                  <td className="px-3 py-2 text-right font-mono text-ink-soft">
                    {segment.deltaMetric === null ? '—' : formatSigned(segment.deltaMetric, 5)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-ink">
                    {segment.absoluteSensitivity === null ? '—' : formatSigned(segment.absoluteSensitivity, 5)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-ink">
                    {segment.normalizedSensitivity === null ? '—' : formatSigned(segment.normalizedSensitivity, 4)}
                  </td>
                  <td className="px-3 py-2 text-[11px] leading-snug text-muted">
                    <span className="font-medium text-ink-soft">{segment.direction}.</span> {segment.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ParameterMetadataCard({ metadata }: { readonly metadata: SweepParameterMetadata }) {
  return (
    <div className="rounded-sm border border-line bg-paper px-3.5 py-3" data-testid="sweep-parameter-metadata">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-ink">
          {metadata.displayName} <span className="font-mono text-[11px] font-normal text-muted">({metadata.parameterKey})</span>
        </p>
        <Badge tone="neutral">{metadata.modelId} · v{metadata.modelVersion}</Badge>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{metadata.description}</p>
      <dl className="mt-2.5 grid gap-x-5 gap-y-1 text-[11px] sm:grid-cols-2">
        <div className="flex justify-between gap-2 border-b border-line/70 py-1">
          <dt className="label-mono text-muted">Unit</dt>
          <dd className="font-mono text-ink-soft">{metadata.unit}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-line/70 py-1">
          <dt className="label-mono text-muted">Schema range</dt>
          <dd className="font-mono text-ink-soft">{metadata.min} … {metadata.max}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-line/70 py-1">
          <dt className="label-mono text-muted">Default</dt>
          <dd className="font-mono text-ink-soft">{metadata.defaultValue}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-line/70 py-1">
          <dt className="label-mono text-muted">Step / precision</dt>
          <dd className="font-mono text-ink-soft">{metadata.step} · {metadata.precision} dp{metadata.integer ? ' · integer' : ''}</dd>
        </div>
      </dl>
      <div className="mt-2.5">
        <p className="label-mono text-muted">Validation constraints</p>
        <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-ink-soft">
          {metadata.constraints.map((constraint) => (
            <li key={constraint}>{constraint}</li>
          ))}
        </ul>
      </div>
      <div className="mt-2.5">
        <p className="label-mono text-muted">Supported output metrics</p>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">
          {metadata.metrics.map((item) => `${item.label} (${item.unit})`).join(' · ')}
        </p>
      </div>
      <div className="mt-2.5">
        <p className="label-mono text-muted">Scientific interpretation notes</p>
        <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-ink-soft">
          {metadata.interpretationNotes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * PARAMETER LAB — controlled one-dimensional parameter sweeps over the ten
 * registered computational models. Lives inside DISCOVERY and calls only the
 * existing experiment adapters. Results are stored in a separate versioned
 * sweep library (`neuroverse.sweeps`); history and the M5 experiment library
 * are untouched.
 */
export function ParameterLab() {
  const sweeps = useSweepLibraryStore((state) => state.sweeps);
  const addSweep = useSweepLibraryStore((state) => state.addSweep);
  const removeSweep = useSweepLibraryStore((state) => state.removeSweep);
  const clearSweeps = useSweepLibraryStore((state) => state.clearSweeps);

  const [mode, setMode] = useState<'1d' | '2d'>('1d');
  const [config, setConfig] = useState<SweepConfig>(() => defaultSweepConfig(MODELS[0]?.modelId ?? 'neurogenesis-lif'));
  const [record, setRecord] = useState<SweepRecord | null>(null);
  const [recordConfigKey, setRecordConfigKey] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [feedback, setFeedback] = useState(
    'Configure a model, approved parameter, range, and seed policy, then review and run the sweep. Points execute through the real existing engines.',
  );
  const [runError, setRunError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const deleteDialogRef = useAlertDialogFocus(pendingDeleteId !== null, () => setPendingDeleteId(null));

  const adapter = useMemo(() => MODELS.find((item) => item.modelId === config.modelId), [config.modelId]);
  const metadataList = useMemo(() => listSweepMetadataForModel(config.modelId), [config.modelId]);
  const metadata = useMemo(
    () => getSweepMetadata(config.modelId, config.parameterKey),
    [config.modelId, config.parameterKey],
  );
  const validation = useMemo(() => validateSweepConfig(config), [config]);
  const validationErrors = validation.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message);
  const canRun = Boolean(adapter && metadata) && validation.valid && !isRunning;
  const currentConfigKey = configKeyOf(config);
  const isStale = record !== null && recordConfigKey !== null && recordConfigKey !== currentConfigKey;
  const seedSupported = adapter ? modelHasSeedParameter(adapter) : false;
  const replicateCountDisplay = Number.isFinite(config.seedPolicy.replicateCount ?? 1)
    ? Math.max(1, Math.trunc(config.seedPolicy.replicateCount ?? 1))
    : 1;
  const lastSeedNote = (() => {
    if (!seedSupported || !Number.isInteger(config.seedPolicy.baseSeed)) return '';
    const requestedReplicates = config.seedPolicy.replicateCount ?? 1;
    if (!Number.isInteger(requestedReplicates) || requestedReplicates < 1) return '';
    if (requestedReplicates > MAX_SWEEP_REPLICATES) return '';
    if (config.seedPolicy.mode === 'increment') {
      if (!Number.isInteger(config.pointCount) || config.pointCount < 1) return '';
      return `Highest derived seed for the proposed sweep: ${config.seedPolicy.baseSeed + (config.pointCount - 1) * requestedReplicates + (requestedReplicates - 1)}.`;
    }
    return `Highest derived seed across ${requestedReplicates} replicate${requestedReplicates === 1 ? '' : 's'} per point: ${config.seedPolicy.baseSeed + requestedReplicates - 1}.`;
  })();

  const generatedValues = useMemo(() => {
    if (!metadata || !Number.isFinite(config.min) || !Number.isFinite(config.max)) return [];
    return buildParameterValues(metadata, config.min, config.max, config.pointCount);
  }, [metadata, config.min, config.max, config.pointCount]);

  const fixedParameters = useMemo(() => {
    try {
      if (!adapter || !metadata) return {};
      return fixedParametersForConfig(config);
    } catch {
      return {};
    }
  }, [adapter, metadata, config]);

  const fixedRows = useMemo(() => {
    if (!adapter) return [];
    return adapter.parameters
      .filter((spec) => spec.key !== config.parameterKey && spec.key !== adapter.seed.parameterKey)
      .map((spec) => ({
        key: spec.key,
        label: spec.label,
        unit: spec.unit ?? '',
        value: formatFixedValue(fixedParameters[spec.key] ?? spec.defaultValue),
      }));
  }, [adapter, config.parameterKey, fixedParameters]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const markChanged = (message: string) => {
    if (record) {
      setFeedback(
        `${message} The displayed results belong to the previous configuration and are marked outdated; select Run sweep to compute again.`,
      );
    } else {
      setFeedback(message);
    }
    setRunError(null);
    setSaveError(null);
  };

  const selectModel = (modelId: string) => {
    const nextMetadata = listSweepMetadataForModel(modelId)[0];
    if (!nextMetadata) return;
    setConfig(defaultSweepConfig(modelId, nextMetadata.parameterKey));
    setRecord(null);
    setRecordConfigKey(null);
    setSavedId(null);
    setProgress({ completed: 0, total: 0 });
    setFeedback(`Selected ${modelId}. Approved sweep parameter and defaults loaded.`);
    setRunError(null);
    setSaveError(null);
  };

  const selectParameter = (parameterKey: string) => {
    const nextMetadata = getSweepMetadata(config.modelId, parameterKey);
    if (!nextMetadata) return;
    setConfig((previous) => {
      const base = defaultSweepConfig(previous.modelId, parameterKey);
      return {
        ...base,
        title: previous.title,
        researchQuestion: previous.researchQuestion,
        seedPolicy: previous.seedPolicy,
      };
    });
    markChanged(`Selected approved parameter ${parameterKey}.`);
  };

  const updateConfig = (patch: Partial<SweepConfig>, message: string) => {
    setConfig((previous) => ({ ...previous, ...patch }));
    markChanged(message);
  };

  const updateSeed = (patch: Partial<SweepConfig['seedPolicy']>) => {
    setConfig((previous) => ({ ...previous, seedPolicy: { ...previous.seedPolicy, ...patch } }));
    markChanged('Seed policy changed.');
  };

  const resetDefaults = () => {
    if (!adapter || !metadata) return;
    setConfig(defaultSweepConfig(adapter.modelId, metadata.parameterKey));
    setRecord(null);
    setRecordConfigKey(null);
    setSavedId(null);
    setProgress({ completed: 0, total: 0 });
    setRunError(null);
    setSaveError(null);
    setFeedback('Defaults restored for the selected model and approved parameter.');
  };

  const handleRun = async () => {
    if (!adapter || !metadata || !canRun) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setRunError(null);
    setSaveError(null);
    setSavedId(null);
    setProgress({ completed: 0, total: config.pointCount });
    setFeedback(
      `Running ${config.pointCount} sweep points through ${adapter.modelName} v${adapter.modelVersion}. Each point calls the existing engine with all non-swept parameters fixed.`,
    );
    const snapshot: SweepConfig = {
      title: config.title,
      researchQuestion: config.researchQuestion,
      modelId: config.modelId,
      parameterKey: config.parameterKey,
      min: config.min,
      max: config.max,
      pointCount: config.pointCount,
      seedPolicy: { ...config.seedPolicy },
    };
    try {
      const completed = await executeSweep(snapshot, {
        signal: controller.signal,
        onProgress: ({ completed, total, index, parameterValue }) => {
          setProgress({ completed, total });
          setFeedback(
            `Executing sweep point ${index + 1} of ${total}: ${metadata.displayName} = ${formatSweepParameterValue(parameterValue, metadata.precision)} ${metadata.unit}. Completed ${completed} of ${total}.`,
          );
        },
      });
      setRecord(completed);
      setRecordConfigKey(configKeyOf(snapshot));
      const failed = completed.points.filter((point) => point.status === 'failed').length;
      setFeedback(
        failed === 0
          ? `Sweep complete: ${completed.points.length} of ${completed.points.length} points executed successfully through ${adapter.modelId} v${adapter.modelVersion}. Results are actual engine output and are not saved until you select Save sweep.`
          : `Sweep complete with errors: ${completed.points.length - failed} points completed and ${failed} failed. Failed points stay missing; no values were substituted. Review the errors and save only if you want to keep this sweep.`,
      );
    } catch (error) {
      if (error instanceof SweepCancelledError || (error instanceof Error && error.name === 'SweepCancelledError')) {
        setFeedback('Sweep cancelled before completion. No sweep record was saved; the previous results (if any) are unchanged.');
        setRunError(null);
      } else {
        const message = error instanceof Error ? error.message : 'The sweep could not be completed.';
        setRunError(message);
        setFeedback('Sweep failed. Review the configuration and try again.');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsRunning(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setFeedback('Cancelling sweep after the current point…');
  };

  const handleSave = () => {
    if (!record) return;
    if (isStale) {
      setSaveError('The displayed sweep is outdated relative to the current form. Run the sweep again before saving.');
      return;
    }
    const result = addSweep(record);
    if (!result.ok) {
      setSaveError(result.message);
      setFeedback(result.message);
      return;
    }
    setSavedId(record.id);
    setSaveError(null);
    setFeedback(`Sweep saved to the local sweep library (${result.message.replace(/^Sweep saved to the local sweep library\.?$/, `up to ${MAX_SAVED_SWEEPS} sweeps`)}) · separate from run history and the experiment library.`);
  };

  const handleExport = (target: SweepRecord) => {
    const filename = `${target.id}.json`;
    const text = exportSweepJson(target);
    if (downloadText(filename, text, 'application/json')) {
      setFeedback(`Exported ${target.title} as a versioned JSON sweep file (${filename}). Model code is not included and nothing is executed by the export.`);
    } else {
      setFeedback('The versioned JSON export was prepared, but this browser blocked the file download. The sweep remains available in the local sweep library.');
    }
  };

  const handleLoadSaved = (saved: SweepRecord) => {
    setConfig({
      title: saved.title,
      researchQuestion: saved.researchQuestion,
      modelId: saved.modelId,
      parameterKey: saved.sweepParameter.key,
      min: saved.range.min,
      max: saved.range.max,
      pointCount: saved.range.pointCount,
      seedPolicy: { ...saved.seedPolicy },
    });
    setRecord(saved);
    setRecordConfigKey(configKeyOf({
      title: saved.title,
      researchQuestion: saved.researchQuestion,
      modelId: saved.modelId,
      parameterKey: saved.sweepParameter.key,
      min: saved.range.min,
      max: saved.range.max,
      pointCount: saved.range.pointCount,
      seedPolicy: saved.seedPolicy,
    }));
    setSavedId(saved.id);
    setProgress({ completed: saved.points.length, total: saved.points.length });
    setRunError(null);
    setSaveError(null);
    setFeedback(`Loaded saved sweep “${saved.title}” from the local sweep library. Stored results are shown; nothing was executed.`);
  };

  const handleDelete = (id: string) => {
    const target = sweeps.find((item) => item.id === id);
    removeSweep(id);
    setPendingDeleteId(null);
    if (savedId === id) setSavedId(null);
    setFeedback(target ? `Deleted “${target.title}” from the local sweep library. Per-lab run history and the experiment library were not changed.` : 'Sweep deleted from the local sweep library.');
  };

  const resultInterpretation = record ? sweepInterpretation(record) : [];
  const failedPoints = record ? record.points.filter((point) => point.status === 'failed') : [];
  const ranking = record ? rankSweepSensitivity(record.sensitivity) : [];
  const hasUncertainty = record
    ? record.points.some((point) =>
        point.statistics ? Object.values(point.statistics).some((stat) => stat?.interval !== null && stat?.interval !== undefined) : false,
      )
    : false;

  return (
    <div className="space-y-8" data-testid="parameter-lab">
      <header className="border-b border-line pb-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[56rem]">
            <p className="label-mono text-orange-text">PARAMETER LAB · M6 · Controlled parameter sweeps &amp; sensitivity analysis</p>
            <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.85rem)] leading-[1.04] tracking-[-0.015em] text-ink">
              Parameter Lab
            </h2>
            <p className="mt-2 max-w-[72ch] text-sm leading-relaxed text-ink-soft">
              Change one approved model parameter across a controlled range, or vary two approved parameters on a small
              grid, while every other parameter stays fixed. Each sweep point or grid cell runs the real registered
              engine. Line charts, heatmaps, tables, replicate statistics, and finite-difference or marginal
              sensitivity describe only the computed points; failed points stay missing and are never substituted.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info" dot>{mode === '1d' ? 'One-dimensional sweeps' : 'Two-parameter grids'}</Badge>
              <Badge tone="neutral">Max {MAX_SWEEP_POINTS} points / grid cells</Badge>
              <Badge tone="neutral">Separate sweep library · {sweeps.length}/{MAX_SAVED_SWEEPS}</Badge>
            </div>
            <p className="max-w-[42ch] text-xs leading-relaxed text-muted lg:text-right">
              Sweeps are stored in <code>neuroverse.sweeps</code>, separate from run history and the M5 experiment library.{' '}
              {adapter ? (
                <Link to={`/labs/neuroguide?model=${adapter.modelId}`} className="link-editorial text-jade-text">
                  Read the NEUROGUIDE explanation for this model
                </Link>
              ) : null}
            </p>
          </div>
        </div>
      </header>

      <div role="group" aria-label="Sweep mode" className="flex flex-wrap items-center gap-2">
        <Button
          variant={mode === '1d' ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={mode === '1d'}
          onClick={() => setMode('1d')}
          data-testid="parameter-mode-1d"
        >
          One-dimensional sweep
        </Button>
        <Button
          variant={mode === '2d' ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={mode === '2d'}
          onClick={() => setMode('2d')}
          data-testid="parameter-mode-2d"
        >
          Two-parameter grid
        </Button>
        <span className="text-xs leading-relaxed text-muted">
          Both modes run through the same registered engines, allowlisted parameter metadata, and seed policy. Switch
          modes at any time; the inactive mode keeps its current results.
        </span>
      </div>

      {mode === '1d' ? (
      <div className="grid gap-x-8 gap-y-8 lg:grid-cols-12">
        <div className="min-w-0 space-y-8 lg:col-span-8">
          <section aria-labelledby="parameter-lab-setup-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h3 id="parameter-lab-setup-heading" className="font-display text-2xl leading-tight text-ink">
                1 · Model, parameter, and range
              </h3>
              <Button variant="ghost" size="sm" onClick={resetDefaults} disabled={isRunning}>
                Restore defaults
              </Button>
            </div>
            <div className="space-y-5 px-4 py-4 sm:px-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sweep-model" className="label-mono block text-muted">
                    Registered model
                  </label>
                  <select
                    id="sweep-model"
                    value={config.modelId}
                    disabled={isRunning}
                    onChange={(event) => selectModel(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
                  >
                    {MODELS.map((item) => (
                      <option key={item.modelId} value={item.modelId}>
                        {item.laboratoryName} · {item.modelName} (v{item.modelVersion})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-[11px] leading-snug text-muted">
                    Ten registered models. NEUROSCAPE is an anatomy explorer and has no runnable model or sweep parameters.
                  </p>
                </div>
                <div>
                  <label htmlFor="sweep-parameter" className="label-mono block text-muted">
                    Approved sweep parameter
                  </label>
                  <select
                    id="sweep-parameter"
                    value={config.parameterKey}
                    disabled={isRunning}
                    onChange={(event) => selectParameter(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
                  >
                    {metadataList.map((item) => (
                      <option key={item.parameterKey} value={item.parameterKey}>
                        {item.displayName} ({item.unit})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-[11px] leading-snug text-muted">
                    Allowlist only: seeds, counters, identifiers, text, arrays, and internal configuration fields are excluded.
                  </p>
                </div>
              </div>

              {metadata ? <ParameterMetadataCard metadata={metadata} /> : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sweep-title" className="text-sm font-medium text-ink">
                    Sweep title
                  </label>
                  <input
                    id="sweep-title"
                    type="text"
                    value={config.title}
                    maxLength={300}
                    disabled={isRunning}
                    onChange={(event) => updateConfig({ title: event.target.value }, 'Sweep title changed.')}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="sweep-question" className="text-sm font-medium text-ink">
                    Research question <span className="font-normal text-muted">(optional)</span>
                  </label>
                  <input
                    id="sweep-question"
                    type="text"
                    value={config.researchQuestion}
                    maxLength={5000}
                    disabled={isRunning}
                    onChange={(event) => updateConfig({ researchQuestion: event.target.value }, 'Research question changed.')}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="sweep-min" className="text-sm font-medium text-ink">
                    Minimum <span className="font-mono text-[11px] text-muted">({metadata?.unit})</span>
                  </label>
                  <input
                    id="sweep-min"
                    type="number"
                    inputMode="decimal"
                    value={Number.isFinite(config.min) ? String(config.min) : ''}
                    min={metadata?.min}
                    max={metadata?.max}
                    step={metadata?.step}
                    disabled={isRunning}
                    aria-invalid={validationErrors.length > 0 ? true : undefined}
                    onChange={(event) => {
                      const raw = event.target.value;
                      updateConfig({ min: raw.trim() === '' ? Number.NaN : Number(raw) }, 'Minimum changed.');
                    }}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 font-mono text-[13px] text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="sweep-max" className="text-sm font-medium text-ink">
                    Maximum <span className="font-mono text-[11px] text-muted">({metadata?.unit})</span>
                  </label>
                  <input
                    id="sweep-max"
                    type="number"
                    inputMode="decimal"
                    value={Number.isFinite(config.max) ? String(config.max) : ''}
                    min={metadata?.min}
                    max={metadata?.max}
                    step={metadata?.step}
                    disabled={isRunning}
                    aria-invalid={validationErrors.length > 0 ? true : undefined}
                    onChange={(event) => {
                      const raw = event.target.value;
                      updateConfig({ max: raw.trim() === '' ? Number.NaN : Number(raw) }, 'Maximum changed.');
                    }}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 font-mono text-[13px] text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="sweep-points" className="text-sm font-medium text-ink">
                    Number of sweep points
                  </label>
                  <input
                    id="sweep-points"
                    type="number"
                    inputMode="numeric"
                    value={Number.isFinite(config.pointCount) ? String(config.pointCount) : ''}
                    min={MIN_SWEEP_POINTS}
                    max={MAX_SWEEP_POINTS}
                    step={1}
                    disabled={isRunning}
                    aria-invalid={validationErrors.length > 0 ? true : undefined}
                    onChange={(event) => {
                      const raw = event.target.value;
                      updateConfig({ pointCount: raw.trim() === '' ? Number.NaN : Number(raw) }, 'Point count changed.');
                    }}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 font-mono text-[13px] text-ink"
                  />
                </div>
              </div>
              <p className="-mt-2 text-[11px] leading-relaxed text-muted">
                Evenly spaced values are generated between the minimum and maximum and rounded to the parameter
                precision. Range {MIN_SWEEP_POINTS}–{MAX_SWEEP_POINTS} points; a sweep is capped at {MAX_SWEEP_POINTS} real engine runs.
              </p>

              <div className="rounded-sm border border-line bg-paper px-3.5 py-3">
                <p className="label-mono text-muted">Seed policy</p>
                {seedSupported && adapter ? (
                  <div className="mt-2 grid gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="sweep-seed-mode" className="text-sm text-ink">
                        For seeded or stochastic configurations
                      </label>
                      <select
                        id="sweep-seed-mode"
                        value={config.seedPolicy.mode}
                        disabled={isRunning}
                        onChange={(event) => updateSeed({ mode: event.target.value === 'increment' ? 'increment' : 'fixed' })}
                        className="mt-1.5 h-10 w-full rounded-sm border border-line bg-bg px-2.5 text-sm text-ink"
                      >
                        <option value="fixed">Fixed seed for every point</option>
                        <option value="increment">Increment seed by 1 for each point</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sweep-seed-value" className="text-sm text-ink">
                        Base seed
                      </label>
                      <input
                        id="sweep-seed-value"
                        type="number"
                        min={0}
                        step={1}
                        value={Number.isFinite(config.seedPolicy.baseSeed) ? String(config.seedPolicy.baseSeed) : ''}
                        disabled={isRunning}
                        onChange={(event) => {
                          const raw = event.target.value;
                          updateSeed({ baseSeed: raw.trim() === '' ? Number.NaN : Number(raw) });
                        }}
                        className="mt-1.5 h-10 w-full rounded-sm border border-line bg-bg px-2.5 font-mono text-[13px] text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="sweep-replicates" className="text-sm text-ink">
                        Seeds per point (replicates)
                      </label>
                      <input
                        id="sweep-replicates"
                        data-testid="sweep-replicates"
                        type="number"
                        inputMode="numeric"
                        min={MIN_SWEEP_REPLICATES}
                        max={MAX_SWEEP_REPLICATES}
                        step={1}
                        aria-describedby="sweep-replicates-note"
                        value={Number.isFinite(config.seedPolicy.replicateCount ?? 1) ? String(config.seedPolicy.replicateCount ?? 1) : ''}
                        disabled={isRunning}
                        onChange={(event) => {
                          const raw = event.target.value;
                          updateSeed({ replicateCount: raw.trim() === '' ? Number.NaN : Number(raw) });
                        }}
                        className="mt-1.5 h-10 w-full rounded-sm border border-line bg-bg px-2.5 font-mono text-[13px] text-ink"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                    This model is deterministic for all configurations in this sweep: no random seed is consumed,
                    and the stored seed is 0 for schema compatibility.
                  </p>
                )}
                {seedSupported && adapter ? (
                  <p id="sweep-replicates-note" className="mt-2 text-[11px] leading-relaxed text-muted">
                    {adapter.seed.description} The same fixed seed uses common random numbers across points; incremental
                    seeds change both the parameter and the random stream, so they do not isolate the parameter alone.{' '}
                    {SWEEP_REPLICATE_POLICY_NOTE} With more than one seed per point, plotted values and sensitivities
                    use the mean across completed replicates, and per-point {MIN_SWEEP_REPLICATES}–{MAX_SWEEP_REPLICATES}{' '}
                    replicates are allowed only for seeded models. {lastSeedNote}
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          {/* ------------------------------------------------------ results */}
          {isRunning ? (
            <section aria-labelledby="sweep-progress-heading" className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 id="sweep-progress-heading" className="font-display text-2xl leading-tight text-ink">
                  Running sweep
                </h3>
                <span className="font-mono text-xs text-muted" data-testid="sweep-progress-label">
                  {progress.completed} / {progress.total} points
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Sweep execution progress"
                aria-valuemin={0}
                aria-valuemax={Math.max(1, progress.total)}
                aria-valuenow={progress.completed}
                className="mt-3 h-2 w-full overflow-hidden rounded-full bg-deep"
              >
                <div
                  className="h-full bg-jade transition-[width] duration-200 motion-reduce:transition-none"
                  style={{ width: `${progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={handleCancel}>
                  Cancel sweep
                </Button>
                <p className="text-xs leading-relaxed text-muted">
                  Cancellation is checked between points. A cancelled sweep is not saved.
                </p>
              </div>
            </section>
          ) : null}

          {runError ? (
            <div role="alert" className="rounded-sm border border-danger/50 bg-danger-wash px-4 py-3 text-sm text-danger">
              <span className="font-medium">Sweep failed.</span> {runError}
            </div>
          ) : null}

          {record ? (
            <section aria-labelledby="sweep-results-heading" data-testid="sweep-results" className="space-y-4">
              <div className="rounded-sm border border-line bg-raised">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
                  <div>
                    <h3 id="sweep-results-heading" className="font-display text-2xl leading-tight text-ink">
                      2 · Actual sweep results
                    </h3>
                    <p className="mt-1 font-mono text-[11px] text-muted">
                      {record.title} · {record.modelId} v{record.modelVersion} · {record.points.length} points · {formatDecimal(record.execution.computeTimeMs, 1)} ms total compute
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge record={record} stale={isStale} />
                    <Badge tone={savedId === record.id ? 'positive' : 'neutral'}>
                      {savedId === record.id ? 'Saved to sweep library' : 'Unsaved sweep'}
                    </Badge>
                  </div>
                </div>
                {isStale ? (
                  <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                    Outdated: these figures, tables, and sensitivities were computed with the previous form
                    configuration. Run the sweep again to replace them; Save sweep is disabled for outdated results.
                  </p>
                ) : null}
                <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
                  <div className="bg-raised px-4 py-3">
                    <dt className="label-mono text-muted">Swept parameter</dt>
                    <dd className="mt-1.5 font-mono text-sm text-ink">
                      {record.sweepParameter.displayName}
                      <span className="block text-[11px] text-muted">{record.sweepParameter.key} ({record.sweepParameter.unit})</span>
                    </dd>
                  </div>
                  <div className="bg-raised px-4 py-3">
                    <dt className="label-mono text-muted">Range</dt>
                    <dd className="mt-1.5 font-mono text-sm text-ink">
                      {formatDecimal(record.range.min, 4)} → {formatDecimal(record.range.max, 4)}
                      <span className="block text-[11px] text-muted">{record.range.pointCount} generated points</span>
                    </dd>
                  </div>
                  <div className="bg-raised px-4 py-3">
                    <dt className="label-mono text-muted">Execution</dt>
                    <dd className="mt-1.5 font-mono text-sm text-ink">
                      {record.points.length - failedPoints.length} completed · {failedPoints.length} failed
                      <span className="block text-[11px] text-muted">{record.execution.engineVersion} engine spec</span>
                    </dd>
                  </div>
                  <div className="bg-raised px-4 py-3">
                    <dt className="label-mono text-muted">Seed policy</dt>
                    <dd className="mt-1.5 font-mono text-sm text-ink">
                      {record.seedParameterKey ? record.seedPolicy.mode : 'deterministic'}
                      <span className="block text-[11px] text-muted">
                        {record.seedParameterKey
                          ? `base ${record.seedPolicy.baseSeed} · ${record.seedPolicy.replicateCount ?? 1} seed${(record.seedPolicy.replicateCount ?? 1) === 1 ? '' : 's'}/point`
                          : 'no randomness consumed'}
                      </span>
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSave}
                    disabled={isStale || savedId === record.id || isRunning}
                    data-testid="save-sweep"
                  >
                    <Icon name="document" className="h-4 w-4" />
                    {savedId === record.id ? 'Saved' : 'Save sweep'}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => handleExport(record)} data-testid="export-sweep">
                    Export JSON
                  </Button>
                  <Link
                    to={`/labs/neuroguide?model=${record.modelId}`}
                    className="link-editorial text-sm text-jade-text"
                  >
                    NEUROGUIDE model note
                  </Link>
                  {savedId === record.id ? (
                    <span className="font-mono text-[11px] text-positive">Sweep ID {record.id}</span>
                  ) : null}
                </div>
                {saveError ? (
                  <p role="alert" className="border-t border-line bg-danger-wash px-4 py-2.5 text-xs leading-relaxed text-danger sm:px-5">
                    {saveError}
                  </p>
                ) : null}
              </div>

              {failedPoints.length > 0 ? (
                <div role="alert" className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-3 text-xs leading-relaxed text-warning">
                  <p className="font-medium">Explicit point errors</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5">
                    {failedPoints.map((point) => (
                      <li key={point.index}>
                        Point {point.index + 1} ({record.sweepParameter.key} = {point.parameterValue}): {point.error ?? 'Engine run failed.'}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5">No replacement value was substituted for any failed point.</p>
                </div>
              ) : null}

              <div className="grid gap-4 xl:grid-cols-2">
                {record.metrics.map((definition, index) => (
                  <FigureFrame
                    key={definition.id}
                    figureId={`Fig. P-${String(index + 1).padStart(2, '0')}`}
                    title={`${definition.label} vs ${record.sweepParameter.displayName}`}
                    aside={<Badge tone="info">{record.points.length} proposed points</Badge>}
                    caption={`${definition.label} (${definition.unit}) against ${record.sweepParameter.displayName} (${record.sweepParameter.unit}). ${definition.description} Points are actual engine outputs. Lines connect only adjacent completed points; missing or failed points are not interpolated or imputed.${hasUncertainty ? ' Shaded bands show the descriptive 95% t-interval for the mean across completed replicates at each point; they describe simulated run variability only and are not biological or population intervals.' : ''}`}
                  >
                    <SweepMetricChart definition={definition} points={record.points} precision={record.sweepParameter.precision} />
                  </FigureFrame>
                ))}
              </div>

              <div className="rounded-sm border border-line bg-raised">
                <div className="border-b border-line px-4 py-3 sm:px-5">
                  <h3 className="font-display text-xl leading-tight text-ink">Actual result table</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    One row per proposed sweep point. “—” means a null or unavailable metric; “Failed” marks an
                    engine error with no substituted values. Seed columns show the seed applied to that point and
                    the seed the engine reported as consumed.
                  </p>
                </div>
                <div tabIndex={0} role="region" aria-label="Scrollable sweep results table" className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left text-xs" data-testid="sweep-results-table">
                    <caption className="sr-only">
                      Actual sweep point results for {record.sweepParameter.displayName} with all supported model output metrics
                    </caption>
                    <thead>
                      <tr className="border-b border-line-strong bg-paper">
                        <th scope="col" className="label-mono px-3 py-2 text-muted">#</th>
                        <th scope="col" className="label-mono px-3 py-2 text-muted">
                          {record.sweepParameter.displayName} ({record.sweepParameter.unit})
                        </th>
                        <th scope="col" className="label-mono px-3 py-2 text-muted">Status</th>
                        {record.metrics.map((definition) => (
                          <th key={definition.id} scope="col" className="label-mono px-3 py-2 text-right text-muted">
                            {definition.label} ({definition.unit})
                          </th>
                        ))}
                        <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Seed applied / used</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {record.points.map((point) => (
                        <tr key={point.index} data-testid={`sweep-row-${point.index}`}>
                          <td className="px-3 py-2 font-mono text-muted">{point.index + 1}</td>
                          <th scope="row" className="whitespace-nowrap px-3 py-2 font-mono font-normal text-ink">
                            {formatSweepParameterValue(point.parameterValue, record.sweepParameter.precision)}
                          </th>
                          <td className="px-3 py-2">
                            {point.status === 'completed' ? (
                              <span className="font-mono text-[11px] text-positive">{point.randomness}</span>
                            ) : (
                              <span className="font-mono text-[11px] text-warning">failed</span>
                            )}
                          </td>
                          {record.metrics.map((definition) => {
                            const value = point.metrics[definition.id] ?? null;
                            return (
                              <td key={definition.id} className="px-3 py-2 text-right font-mono text-ink">
                                {point.status === 'failed'
                                  ? '—'
                                  : value === null
                                    ? '—'
                                    : formatDecimal(value, definition.unit === 'fraction' ? 4 : 5)}
                              </td>
                            );
                          })}
                          <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-ink-soft">
                            {point.seedApplied} / {point.seedUsed === null ? 'unused' : point.seedUsed}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {hasUncertainty ? (
                <details className="rounded-sm border border-line bg-raised" data-testid="sweep-statistics">
                  <summary className="cursor-pointer px-4 py-3 sm:px-5">
                    <span className="font-display text-xl leading-tight text-ink">Replicate statistics and uncertainty intervals</span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted">
                      Per-point summaries over completed seeded replicates. Interval estimates are descriptive t-intervals
                      for the mean of these simulated runs only.
                    </span>
                  </summary>
                  <div className="border-t border-line px-4 py-3 sm:px-5">
                    <p className="text-xs leading-relaxed text-ink-soft">{SWEEP_INTERVAL_NOTE}</p>
                    <div tabIndex={0} role="region" aria-label="Scrollable replicate statistics table" className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[820px] border-collapse text-left text-xs" data-testid="sweep-statistics-table">
                        <caption className="sr-only">
                          Replicate summary statistics per sweep point and metric, including descriptive 95% t-intervals
                        </caption>
                        <thead>
                          <tr className="border-b border-line-strong bg-paper">
                            <th scope="col" className="label-mono px-3 py-2 text-muted">#</th>
                            <th scope="col" className="label-mono px-3 py-2 text-muted">
                              {record.sweepParameter.displayName} ({record.sweepParameter.unit})
                            </th>
                            <th scope="col" className="label-mono px-3 py-2 text-muted">Metric</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">n</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Mean</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Sample SD</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Median</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Min</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Max</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">95% t-interval</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {record.points.flatMap((point) =>
                            record.metrics.flatMap((definition) => {
                              const stat = point.statistics?.[definition.id];
                              if (!stat) return [];
                              const formatStat = (value: number | null) =>
                                value === null ? '—' : formatDecimal(value, definition.unit === 'fraction' ? 4 : 5);
                              return [
                                <tr key={`${point.index}-${definition.id}`}>
                                  <td className="px-3 py-2 font-mono text-muted">{point.index + 1}</td>
                                  <th scope="row" className="whitespace-nowrap px-3 py-2 font-mono font-normal text-ink">
                                    {formatSweepParameterValue(point.parameterValue, record.sweepParameter.precision)}
                                  </th>
                                  <td className="px-3 py-2 text-ink-soft">{definition.label}</td>
                                  <td className="px-3 py-2 text-right font-mono text-ink">{stat.n}</td>
                                  <td className="px-3 py-2 text-right font-mono text-ink">{formatStat(stat.mean)}</td>
                                  <td className="px-3 py-2 text-right font-mono text-ink">{formatStat(stat.sampleStandardDeviation)}</td>
                                  <td className="px-3 py-2 text-right font-mono text-ink">{formatStat(stat.median)}</td>
                                  <td className="px-3 py-2 text-right font-mono text-ink">{formatStat(stat.min)}</td>
                                  <td className="px-3 py-2 text-right font-mono text-ink">{formatStat(stat.max)}</td>
                                  <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-ink">
                                    {stat.interval
                                      ? `${formatStat(stat.interval.lower)} to ${formatStat(stat.interval.upper)} (df ${stat.interval.df})`
                                      : '—'}
                                  </td>
                                </tr>,
                              ];
                            }),
                          )}
                        </tbody>
                      </table>
                    </div>
                    {record.points.some((point) => point.error) ? (
                      <p className="mt-2 text-xs leading-relaxed text-warning">
                        Partial replicate failures:{' '}
                        {record.points
                          .filter((point) => point.error)
                          .map((point) => `point ${point.index + 1} (${point.error})`)
                          .join('; ')}
                        . Statistics use only completed finite replicates; failed replicates are never imputed.
                      </p>
                    ) : null}
                  </div>
                </details>
              ) : null}

              <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
                <h3 className="font-display text-xl leading-tight text-ink">Sensitivity analysis</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{SENSITIVITY_METHOD_NOTE}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  Local slopes use the chosen parameter spacing and should not be extrapolated beyond the sweep.
                  The global sweep covers the selected range only; it does not sample between points and does not
                  test causality or generalise to biological systems.
                </p>
                <div className="mt-4 space-y-5">
                  {record.sensitivity.map((sensitivity) => (
                    <SensitivityTable key={sensitivity.metricId} sensitivity={sensitivity} />
                  ))}
                </div>
                {ranking.length > 0 ? (
                  <div className="mt-5 border-t border-line pt-4" data-testid="sensitivity-ranking">
                    <h4 className="font-display text-lg leading-tight text-ink">Normalized sensitivity ranking</h4>
                    <p className="mt-1 text-xs leading-relaxed text-ink-soft">{SENSITIVITY_RANKING_NOTE}</p>
                    <div tabIndex={0} role="region" aria-label="Scrollable normalized sensitivity ranking table" className="mt-2 overflow-x-auto rounded-sm border border-line">
                      <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                        <caption className="sr-only">
                          Observed output metrics ranked by mean absolute normalized sensitivity for this sweep
                        </caption>
                        <thead>
                          <tr className="border-b border-line-strong bg-paper">
                            <th scope="col" className="label-mono px-3 py-2 text-muted">Rank</th>
                            <th scope="col" className="label-mono px-3 py-2 text-muted">Metric</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Mean |normalized|</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Max |normalized|</th>
                            <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Intervals used</th>
                            <th scope="col" className="label-mono px-3 py-2 text-muted">Net direction</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {ranking.map((entry) => (
                            <tr key={entry.metricId} data-testid={`sensitivity-rank-${entry.metricId}`}>
                              <td className="px-3 py-2 font-mono text-muted">{entry.rank}</td>
                              <th scope="row" className="px-3 py-2 font-normal text-ink">
                                {entry.label} <span className="font-mono text-[10px] text-muted">({entry.unit})</span>
                              </th>
                              <td className="px-3 py-2 text-right font-mono text-ink">
                                {entry.meanAbsoluteNormalizedSensitivity === null
                                  ? '—'
                                  : formatDecimal(entry.meanAbsoluteNormalizedSensitivity, 4)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-ink">
                                {entry.maxAbsoluteNormalizedSensitivity === null
                                  ? '—'
                                  : formatDecimal(entry.maxAbsoluteNormalizedSensitivity, 4)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-muted">{entry.segmentsUsed}</td>
                              <td className="px-3 py-2 font-mono text-[11px] text-ink-soft">{entry.overallDirection}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5" data-testid="sweep-interpretation">
                <h3 className="font-display text-xl leading-tight text-ink">Grounded interpretation</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  These statements explain the stored results using the implemented model, parameter metadata, and
                  limitations. They are not biological or clinical conclusions.
                </p>
                <ul className="mt-3 space-y-2">
                  {resultInterpretation.map((line) => (
                    <li key={line} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                      {line}
                    </li>
                  ))}
                </ul>
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm text-ink">Model limitations ({record.limitations.length})</summary>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-ink-soft">
                    {record.limitations.map((limitation) => (
                      <li key={limitation}>{limitation}</li>
                    ))}
                  </ul>
                </details>
                <p className="mt-3 text-[11px] leading-relaxed text-muted">
                  Recorded {formatDateShort(record.createdAt)} · provenance: {record.origin} · {record.references.length} verified references attached in the exported record.
                </p>
              </div>
            </section>
          ) : (
            <section className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-8" data-testid="sweep-empty-state">
              <p className="label-mono text-orange-text">Awaiting sweep execution</p>
              <h3 className="mt-2 font-display text-2xl leading-tight text-ink">No sweep results yet</h3>
              <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-ink-soft">
                Review the proposed experiment in the panel on the right, then select{' '}
                <span className="font-medium text-ink">Run sweep</span>. Nothing is computed or plotted until every
                proposed point is sent through the existing model engine. Charts and tables show only actual results.
              </p>
            </section>
          )}
        </div>

        {/* -------------------------------------------------------- side rail */}
        <aside className="min-w-0 space-y-5 lg:col-span-4">
          <section aria-labelledby="sweep-review-heading" className="rounded-sm border border-line bg-raised">
            <h3 id="sweep-review-heading" className="border-b border-line px-4 py-3 font-display text-2xl leading-tight text-ink">
              3 · Review &amp; execute
            </h3>
            <div className="px-4 py-4">
              <dl className="space-y-3">
                <ReviewRow label="Model" value={adapter ? `${adapter.modelName} v${adapter.modelVersion}` : 'No model selected'} />
                <ReviewRow label="Registry ID" value={adapter ? adapter.modelId : '—'} />
                <ReviewRow label="Laboratory" value={adapter ? adapter.laboratoryName : '—'} />
                <ReviewRow
                  label="Swept parameter"
                  value={metadata ? `${metadata.displayName} (${metadata.parameterKey}, ${metadata.unit})` : '—'}
                />
                <ReviewRow
                  label="Range / points"
                  value={
                    metadata && Number.isFinite(config.min) && Number.isFinite(config.max)
                      ? `${formatDecimal(config.min, metadata.precision)} → ${formatDecimal(config.max, metadata.precision)} ${metadata.unit} · ${String(config.pointCount)} points`
                      : '—'
                  }
                />
                <ReviewRow
                  label="Non-swept parameters"
                  value={
                    adapter
                      ? `${fixedRows.length} parameters stay fixed at model defaults${config.fixedParameterOverrides ? ' with explicit overrides' : ''}`
                      : '—'
                  }
                />
                <ReviewRow
                  label="Initial condition"
                  value={
                    adapter?.initialCondition
                      ? (() => {
                          try {
                            const derived = adapter.defaultInitialValue(fixedParameters);
                            return derived === null
                              ? `Default for ${adapter.initialCondition.key} (${adapter.initialCondition.unit})`
                              : `${adapter.initialCondition.key} = ${formatDecimal(derived, 3)} ${adapter.initialCondition.unit}`;
                          } catch {
                            return `Default for ${adapter.initialCondition.key}`;
                          }
                        })()
                      : 'None beyond parameters'
                  }
                />
                <ReviewRow
                  label="Seed policy"
                  value={
                    adapter
                      ? seedSupported
                        ? `${config.seedPolicy.mode === 'increment' ? 'Increment by 1 per point' : 'Fixed seed for every point'}${replicateCountDisplay > 1 ? ` · ${replicateCountDisplay} replicates per point` : ''} · base ${String(config.seedPolicy.baseSeed)} (${adapter.seed.parameterKey})`
                        : 'Deterministic — no random seed consumed (stored 0)'
                      : '—'
                  }
                />
                <ReviewRow
                  label="Execution"
                  value={`${validation.valid ? 'Valid' : `${validationErrors.length} validation issue${validationErrors.length === 1 ? '' : 's'}`} · calls the existing engine once per point · max ${MAX_SWEEP_POINTS} points`}
                />
              </dl>

              {generatedValues.length > 0 ? (
                <div className="mt-4 border-t border-line pt-3">
                  <p className="label-mono text-muted">Proposed point values ({generatedValues.length})</p>
                  <p className="mt-1.5 break-words font-mono text-[11px] leading-relaxed text-ink-soft">
                    {generatedValues.map((value) => formatSweepParameterValue(value, metadata?.precision ?? 3)).join(' · ')}
                  </p>
                </div>
              ) : null}

              {fixedRows.length > 0 ? (
                <details className="mt-3 border-t border-line pt-3">
                  <summary className="cursor-pointer text-sm text-ink">
                    Review fixed parameters ({fixedRows.length})
                  </summary>
                  <div tabIndex={0} role="region" aria-label="Scrollable fixed-parameters table" className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[280px] border-collapse text-left text-[11px]">
                      <caption className="sr-only">Non-swept model parameters held fixed for every sweep point</caption>
                      <thead>
                        <tr className="border-b border-line">
                          <th scope="col" className="label-mono py-1.5 pr-2 text-muted">Parameter</th>
                          <th scope="col" className="label-mono py-1.5 text-right text-muted">Fixed value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {fixedRows.map((row) => (
                          <tr key={row.key}>
                            <th scope="row" className="py-1.5 pr-2 font-normal text-ink-soft">
                              {row.label}
                              {row.unit ? <span className="block font-mono text-[10px] text-muted">{row.key} · {row.unit}</span> : <span className="block font-mono text-[10px] text-muted">{row.key}</span>}
                            </th>
                            <td className="py-1.5 text-right font-mono text-ink">{row.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ) : null}

              <div className="mt-4 border-t border-line pt-4">
                {validation.valid && metadata ? (
                  <p className="flex items-start gap-2 text-sm leading-relaxed text-positive">
                    <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
                    Configuration is valid. Running executes {generatedValues.length} actual engine points with only{' '}
                    {metadata.parameterKey} changing.
                  </p>
                ) : (
                  <ErrorList title="Fix these validation issues before running:" errors={validationErrors} />
                )}
              </div>

              <p role="status" aria-live="polite" data-testid="sweep-status" className="mt-3 min-h-5 text-xs leading-relaxed text-muted">
                {feedback}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void handleRun()}
                  disabled={!canRun}
                  data-testid="run-sweep"
                >
                  <Icon name="play" className="h-4 w-4" />
                  {isRunning ? 'Running…' : 'Run sweep'}
                </Button>
                {isRunning ? (
                  <Button variant="secondary" size="sm" onClick={handleCancel}>
                    Cancel
                  </Button>
                ) : null}
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Sweeps are saved to <code>neuroverse.sweeps</code> (schema 1, up to {MAX_SAVED_SWEEPS} records), separate
                from per-lab run history (12 per model, 36 total) and the M5 experiment library (24 records). An
                experiment library record is not created by a sweep; use DISCOVERY’s Experiment Studio for full A–G reports.
              </p>
            </div>
          </section>

          <section aria-labelledby="sweep-library-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
              <h3 id="sweep-library-heading" className="font-display text-2xl leading-tight text-ink">
                Saved sweeps
              </h3>
              <Badge tone={sweeps.length >= MAX_SAVED_SWEEPS ? 'warning' : 'neutral'}>
                {sweeps.length} / {MAX_SAVED_SWEEPS}
              </Badge>
            </div>
            <div className="px-4 py-4">
              {sweeps.length === 0 ? (
                <p className="text-xs leading-relaxed text-muted" data-testid="sweep-library-empty">
                  No saved sweeps yet. Run a sweep and select Save sweep to keep it in this browser.
                </p>
              ) : (
                <ul className="space-y-3" data-testid="sweep-library-list">
                  {sweeps.map((saved) => (
                    <li key={saved.id} className="rounded-sm border border-line bg-paper px-3 py-3" data-testid="sweep-library-entry">
                      <p className="break-words text-sm font-medium text-ink">{saved.title}</p>
                      <p className="mt-1 break-words font-mono text-[10.5px] leading-relaxed text-muted">
                        {saved.modelId} v{saved.modelVersion} · {saved.sweepParameter.key} {formatDecimal(saved.range.min, 4)}–{formatDecimal(saved.range.max, 4)} {saved.sweepParameter.unit} · {saved.points.length} points · saved {formatDateShort(saved.createdAt)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Button variant="secondary" size="sm" onClick={() => handleLoadSaved(saved)} data-testid="load-sweep">
                          Load
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => handleExport(saved)} data-testid="export-saved-sweep">
                          Export
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setPendingDeleteId(saved.id)}
                          aria-label={`Delete saved sweep ${saved.title}`}
                          className="text-muted hover:text-ink"
                          data-testid="delete-sweep"
                        >
                          Delete
                        </Button>
                      </div>
                      {pendingDeleteId === saved.id ? (
                        <div ref={deleteDialogRef} role="alertdialog" aria-label={`Confirm delete ${saved.title}`} tabIndex={-1} className="mt-2 rounded-sm border border-danger/50 bg-danger-wash px-3 py-2.5 outline-none" data-testid="sweep-delete-confirmation">
                          <p className="text-xs leading-relaxed text-danger">
                            Delete “{saved.title}” from the local sweep library? Run history and the experiment library are not affected.
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <Button variant="primary" size="sm" onClick={() => handleDelete(saved.id)} data-testid="confirm-delete-sweep">
                              Confirm delete
                            </Button>
                            <Button variant="secondary" size="sm" onClick={() => setPendingDeleteId(null)} data-autofocus data-testid="cancel-delete-sweep">
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {sweeps.length > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-3 text-muted hover:text-ink"
                  onClick={() => {
                    clearSweeps();
                    setSavedId(null);
                    setPendingDeleteId(null);
                    setFeedback('Cleared all saved sweeps from the local sweep library. Run history and the experiment library were not changed.');
                  }}
                  data-testid="clear-sweeps"
                >
                  Clear saved sweeps
                </Button>
              ) : null}
            </div>
          </section>
        </aside>
      </div>
      ) : (
        <GridSweepPanel />
      )}
    </div>
  );
}
