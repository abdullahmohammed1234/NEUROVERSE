import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import {
  MAX_SWEEP_REPLICATES,
  MIN_SWEEP_REPLICATES,
  SWEEP_REPLICATE_POLICY_NOTE,
  formatSweepParameterValue,
  getSweepMetadata,
  listSweepMetadataForModel,
  listSweepModels,
  modelHasSeedParameter,
  type SweepMetricDefinition,
  type SweepSeedPolicy,
} from '@/experiments/sweep';
import {
  MAX_TWO_PARAMETER_AXIS_POINTS,
  MAX_TWO_PARAMETER_CELLS,
  MAX_TWO_PARAMETER_IMPORT_CHARS,
  MIN_TWO_PARAMETER_AXIS_POINTS,
  TWO_PARAMETER_SENSITIVITY_NOTE,
  defaultTwoParameterSweepConfig,
  executeTwoParameterSweep,
  exportTwoParameterSweepJson,
  parseTwoParameterSweepImport,
  twoParameterSweepInterpretation,
  validateTwoParameterSweepConfig,
  type TwoParameterCell,
  type TwoParameterMetricSensitivity,
  type TwoParameterSweepConfig,
  type TwoParameterSweepRecord,
} from '@/experiments/twoParameterSweep';
import { SweepCancelledError } from '@/experiments/sweep';
import { formatDecimal } from '@/utils/format';
import { ErrorList } from './DiscoveryBits';

const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.08em] uppercase';
const TICK_LABEL = 'fill-[var(--viz-label)] font-mono text-[11px]';

const GRID_MODELS = listSweepModels().filter((adapter) => listSweepMetadataForModel(adapter.modelId).length >= 2);

function createInitialConfig(): TwoParameterSweepConfig {
  return defaultTwoParameterSweepConfig(GRID_MODELS[0]?.modelId ?? 'neurogenesis-lif');
}

function configSnapshot(config: TwoParameterSweepConfig): TwoParameterSweepConfig {
  return JSON.parse(JSON.stringify(config)) as TwoParameterSweepConfig;
}

function configKeyOf(config: TwoParameterSweepConfig): string {
  return JSON.stringify({
    title: config.title.trim(),
    researchQuestion: config.researchQuestion.trim(),
    modelId: config.modelId,
    keyX: config.parameterKeyX,
    keyY: config.parameterKeyY,
    minX: Number.isFinite(config.minX) ? config.minX : 'nan',
    maxX: Number.isFinite(config.maxX) ? config.maxX : 'nan',
    pointCountX: config.pointCountX,
    minY: Number.isFinite(config.minY) ? config.minY : 'nan',
    maxY: Number.isFinite(config.maxY) ? config.maxY : 'nan',
    pointCountY: config.pointCountY,
    seedPolicy: config.seedPolicy,
  });
}

function recordConfigKey(record: TwoParameterSweepRecord): string {
  return JSON.stringify({
    title: record.title,
    researchQuestion: record.researchQuestion,
    modelId: record.modelId,
    keyX: record.parameterX.key,
    keyY: record.parameterY.key,
    minX: record.rangeX.min,
    maxX: record.rangeX.max,
    pointCountX: record.rangeX.pointCount,
    minY: record.rangeY.min,
    maxY: record.rangeY.max,
    pointCountY: record.rangeY.pointCount,
    seedPolicy: record.seedPolicy,
  });
}

function configFromRecord(record: TwoParameterSweepRecord): TwoParameterSweepConfig {
  return {
    title: record.title,
    researchQuestion: record.researchQuestion,
    modelId: record.modelId,
    parameterKeyX: record.parameterX.key,
    parameterKeyY: record.parameterY.key,
    minX: record.rangeX.min,
    maxX: record.rangeX.max,
    pointCountX: record.rangeX.pointCount,
    minY: record.rangeY.min,
    maxY: record.rangeY.max,
    pointCountY: record.rangeY.pointCount,
    seedPolicy: { ...record.seedPolicy },
  };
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

function formatHeatValue(value: number): string {
  const magnitude = Math.abs(value);
  if (magnitude !== 0 && (magnitude >= 10000 || magnitude < 0.001)) {
    return value.toExponential(1);
  }
  if (magnitude >= 100) return formatDecimal(value, 1);
  return formatDecimal(value, 3);
}

function cellMetricValue(cell: TwoParameterCell | undefined, metricId: string): number | null {
  if (!cell || cell.status !== 'completed') return null;
  const value = cell.metrics[metricId];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function GridHeatmap({ definition, record }: { readonly definition: SweepMetricDefinition; readonly record: TwoParameterSweepRecord }) {
  const xCount = record.xValues.length;
  const yCount = record.yValues.length;
  const patternId = `grid-missing-${record.id.replace(/[^a-zA-Z0-9_-]/g, '')}-${definition.id}`;

  const cellMap = useMemo(() => {
    const map = new Map<string, TwoParameterCell>();
    for (const cell of record.cells) map.set(`${cell.xIndex}:${cell.yIndex}`, cell);
    return map;
  }, [record.cells]);

  const values = useMemo(() => {
    const list: number[] = [];
    for (const cell of record.cells) {
      const value = cellMetricValue(cell, definition.id);
      if (value !== null) list.push(value);
    }
    return list;
  }, [record.cells, definition.id]);

  if (values.length === 0) {
    return (
      <div className="px-4 py-8 text-center text-sm text-muted" data-testid={`grid-heatmap-empty-${definition.id}`}>
        No finite completed cell values are available for {definition.label}. Failed or null cells stay missing.
      </div>
    );
  }

  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const cellW = Math.max(56, Math.min(84, Math.floor(420 / Math.max(xCount, yCount, 1))));
  const cellH = 58;
  const margin = { top: 16, right: 16, bottom: 58, left: 92 };
  const plotW = xCount * cellW;
  const plotH = yCount * cellH;
  const width = margin.left + plotW + margin.right;
  const height = margin.top + plotH + margin.bottom;
  const missingCount = record.cells.length - values.length;
  const failedCount = record.cells.filter((cell) => cell.status === 'failed').length;

  const labelFor = (value: number) => formatDecimal(value, definition.unit === 'fraction' ? 3 : 4);
  const readable = `Two-parameter heatmap of ${definition.label} (${definition.unit}) across ${record.parameterX.displayName} on the horizontal axis and ${record.parameterY.displayName} on the vertical axis. ${values.length} finite cells of ${record.cells.length}; ${missingCount} missing or failed. The color scale runs from ${labelFor(minValue)} at low values to ${labelFor(maxValue)} at high values; stronger orange marks higher values and gray marks missing cells. Exact values are listed in the grid cell table.`;

  return (
    <div className="min-w-0">
      <div tabIndex={0} role="group" aria-label={`Scrollable heatmap: ${definition.label} over two parameters`} className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={readable}
          data-testid={`grid-heatmap-${definition.id}`}
          style={{ minWidth: Math.min(width, 480) }}
          className="h-auto w-full"
        >
          <defs>
            <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--viz-line-strong)" strokeWidth="1" />
            </pattern>
          </defs>
          {Array.from({ length: yCount }, (_, rowFromTop) => {
            const yIndex = yCount - 1 - rowFromTop;
            const y0 = margin.top + rowFromTop * cellH;
            const yValue = record.yValues[yIndex] as number;
            return (
              <text
                key={`ytick-${yIndex}`}
                x={margin.left - 8}
                y={y0 + cellH / 2 + 4}
                textAnchor="end"
                className={TICK_LABEL}
              >
                {formatSweepParameterValue(yValue, Math.min(3, record.parameterY.precision))}
              </text>
            );
          })}
          {Array.from({ length: xCount }, (_, xIndex) => {
            const x0 = margin.left + xIndex * cellW;
            const xValue = record.xValues[xIndex] as number;
            return (
              <text
                key={`xtick-${xIndex}`}
                x={x0 + cellW / 2}
                y={margin.top + plotH + 20}
                textAnchor="middle"
                className={TICK_LABEL}
              >
                {formatSweepParameterValue(xValue, Math.min(3, record.parameterX.precision))}
              </text>
            );
          })}
          {Array.from({ length: yCount }, (_, rowFromTop) => {
            const yIndex = yCount - 1 - rowFromTop;
            const y0 = margin.top + rowFromTop * cellH;
            return Array.from({ length: xCount }, (_, xIndex) => {
              const x0 = margin.left + xIndex * cellW;
              const cell = cellMap.get(`${xIndex}:${yIndex}`);
              const value = cellMetricValue(cell, definition.id);
              const ratio =
                value === null ? 0 : maxValue > minValue ? (value - minValue) / (maxValue - minValue) : 0.55;
              const fillOpacity = value === null ? 0.4 : 0.14 + 0.78 * ratio;
              const textFill = value === null ? 'var(--viz-label)' : ratio > 0.55 ? 'var(--viz-signal-ink)' : 'var(--ink)';
              return (
                <g key={`cell-${xIndex}-${yIndex}`}>
                  <rect
                    x={x0 + 1}
                    y={y0 + 1}
                    width={cellW - 2}
                    height={cellH - 2}
                    rx="2"
                    fill={value === null ? `url(#${patternId})` : 'var(--viz-signal)'}
                    fillOpacity={fillOpacity}
                    stroke="var(--viz-line-strong)"
                    strokeWidth="1"
                    data-testid={`grid-cell-${definition.id}-${xIndex}-${yIndex}`}
                    data-status={value === null ? 'missing' : 'finite'}
                  >
                    <title>
                      {`${record.parameterX.displayName} = ${formatSweepParameterValue(record.xValues[xIndex] as number, record.parameterX.precision)} ${record.parameterX.unit}, ${record.parameterY.displayName} = ${formatSweepParameterValue(record.yValues[yIndex] as number, record.parameterY.precision)} ${record.parameterY.unit}: ${
                        value === null
                          ? cell?.status === 'failed'
                            ? `failed — ${cell.error ?? 'engine error'}`
                            : 'missing value'
                          : `${labelFor(value)} ${definition.unit}`
                      }`}
                    </title>
                  </rect>
                  <text
                    x={x0 + cellW / 2}
                    y={y0 + cellH / 2 + 4}
                    textAnchor="middle"
                    className="font-mono text-[10.5px]"
                    style={{ fill: textFill }}
                  >
                    {value === null ? '—' : formatHeatValue(value)}
                  </text>
                </g>
              );
            });
          })}
          <line
            x1={margin.left}
            x2={margin.left}
            y1={margin.top}
            y2={margin.top + plotH}
            stroke="var(--viz-line-strong)"
            strokeWidth="1.2"
          />
          <line
            x1={margin.left}
            x2={margin.left + plotW}
            y1={margin.top + plotH}
            y2={margin.top + plotH}
            stroke="var(--viz-line-strong)"
            strokeWidth="1.2"
          />
          <text x={margin.left + plotW / 2} y={height - 10} textAnchor="middle" className={AXIS_LABEL}>
            {record.parameterX.displayName} ({record.parameterX.unit})
          </text>
          <text
            x={16}
            y={margin.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${margin.top + plotH / 2})`}
            className={AXIS_LABEL}
          >
            {record.parameterY.displayName} ({record.parameterY.unit})
          </text>
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
        <span>{definition.label} ({definition.unit})</span>
        <span>
          Low {labelFor(minValue)} → high {labelFor(maxValue)} · {values.length} finite · {missingCount} missing/failed
          {failedCount > 0 ? ` (${failedCount} failed)` : ''}
        </span>
      </div>
    </div>
  );
}

function GridSensitivityCard({
  sensitivity,
  record,
}: {
  readonly sensitivity: TwoParameterMetricSensitivity;
  readonly record: TwoParameterSweepRecord;
}) {
  const dominantLabel =
    sensitivity.dominantParameter === 'x'
      ? record.parameterX.displayName
      : sensitivity.dominantParameter === 'y'
        ? record.parameterY.displayName
        : sensitivity.dominantParameter === 'similar'
          ? 'both axes similar'
          : 'not available';
  return (
    <div className="rounded-sm border border-line bg-paper px-3.5 py-3" data-testid={`grid-sensitivity-${sensitivity.metricId}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-lg leading-tight text-ink">
          {sensitivity.label} <span className="font-mono text-[11px] text-muted">({sensitivity.unit})</span>
        </h4>
        <span className="font-mono text-[11px] text-muted">
          {sensitivity.finiteCellCount} finite · {sensitivity.missingCellCount} missing/failed · {sensitivity.completeGrid ? 'complete grid' : 'incomplete grid'}
        </span>
      </div>
      <dl className="mt-2 grid gap-x-5 gap-y-1.5 text-xs sm:grid-cols-2">
        <div className="flex justify-between gap-2 border-b border-line py-1">
          <dt className="text-ink-soft">X main-effect range ({record.parameterX.displayName})</dt>
          <dd className="font-mono text-ink">
            {sensitivity.xMainEffectRange === null ? '—' : `${formatDecimal(sensitivity.xMainEffectRange, 5)} ${sensitivity.unit}`}
          </dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-line py-1">
          <dt className="text-ink-soft">Y main-effect range ({record.parameterY.displayName})</dt>
          <dd className="font-mono text-ink">
            {sensitivity.yMainEffectRange === null ? '—' : `${formatDecimal(sensitivity.yMainEffectRange, 5)} ${sensitivity.unit}`}
          </dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-line py-1">
          <dt className="text-ink-soft">Larger marginal range</dt>
          <dd className="font-mono text-ink">{dominantLabel}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-line py-1">
          <dt className="text-ink-soft">Max |additive interaction residual|</dt>
          <dd className="font-mono text-ink">
            {sensitivity.maxAbsInteractionResidual === null ? '— (requires complete grid)' : formatDecimal(sensitivity.maxAbsInteractionResidual, 5)}
          </dd>
        </div>
      </dl>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {([['X', sensitivity.xMarginal, record.parameterX], ['Y', sensitivity.yMarginal, record.parameterY]] as const).map(
          ([axis, marginal, parameter]) => (
            <div key={axis}>
              <p className="label-mono text-muted">
                {axis} marginal means · {parameter.displayName}
              </p>
              <div className="mt-1.5 overflow-x-auto rounded-sm border border-line">
                <table className="w-full border-collapse text-left text-[11px]">
                  <caption className="sr-only">
                    Marginal mean of {sensitivity.label} at each {axis} value, averaged across the other axis
                  </caption>
                  <thead>
                    <tr className="border-b border-line bg-raised">
                      <th scope="col" className="label-mono px-2 py-1.5 text-muted">Value ({parameter.unit})</th>
                      <th scope="col" className="label-mono px-2 py-1.5 text-right text-muted">Mean ({sensitivity.unit})</th>
                      <th scope="col" className="label-mono px-2 py-1.5 text-right text-muted">n</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {marginal.map((point) => (
                      <tr key={`${axis}-${point.index}`}>
                        <th scope="row" className="px-2 py-1.5 font-mono font-normal text-ink">
                          {formatSweepParameterValue(point.value, parameter.precision)}
                        </th>
                        <td className="px-2 py-1.5 text-right font-mono text-ink">
                          {point.mean === null ? '—' : formatDecimal(point.mean, 4)}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-muted">{point.n}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ),
        )}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">{sensitivity.note}</p>
    </div>
  );
}

/**
 * Two-parameter grid mode for the existing PARAMETER LAB. It reuses the same
 * allowlist metadata, seed policy, validation helpers, and seeded point runner
 * as the one-dimensional sweep; nothing is executed until Run grid is selected.
 */
export function GridSweepPanel() {
  const [config, setConfig] = useState<TwoParameterSweepConfig>(() => createInitialConfig());
  const [record, setRecord] = useState<TwoParameterSweepRecord | null>(null);
  const [recordKey, setRecordKey] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [feedback, setFeedback] = useState(
    'Choose a model, two distinct approved parameters, grid ranges, and a seed policy, then review and run the grid. Cells execute through the real existing engines.',
  );
  const [runError, setRunError] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const adapter = useMemo(() => GRID_MODELS.find((item) => item.modelId === config.modelId), [config.modelId]);
  const metadataList = useMemo(() => listSweepMetadataForModel(config.modelId), [config.modelId]);
  const metadataX = useMemo(
    () => getSweepMetadata(config.modelId, config.parameterKeyX),
    [config.modelId, config.parameterKeyX],
  );
  const metadataY = useMemo(
    () => getSweepMetadata(config.modelId, config.parameterKeyY),
    [config.modelId, config.parameterKeyY],
  );
  const validation = useMemo(() => validateTwoParameterSweepConfig(config), [config]);
  const validationErrors = validation.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message);
  const canRun = Boolean(adapter && metadataX && metadataY) && validation.valid && !isRunning;
  const seedSupported = adapter ? modelHasSeedParameter(adapter) : false;
  const currentConfigKey = configKeyOf(config);
  const isStale = record !== null && recordKey !== null && recordKey !== currentConfigKey;
  const interpretation = useMemo(() => (record ? twoParameterSweepInterpretation(record) : []), [record]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const markChanged = (message: string) => {
    if (record) {
      setFeedback(
        `${message} The displayed grid belongs to the previous configuration and is marked outdated; select Run grid to compute again.`,
      );
    } else {
      setFeedback(message);
    }
    setRunError(null);
    setImportErrors([]);
  };

  const selectModel = (modelId: string) => {
    if (listSweepMetadataForModel(modelId).length < 2) return;
    setConfig(defaultTwoParameterSweepConfig(modelId));
    setRecord(null);
    setRecordKey(null);
    setProgress({ completed: 0, total: 0 });
    setFeedback(`Selected ${modelId}. Two approved sweep parameters and default grid loaded.`);
    setRunError(null);
    setImportErrors([]);
    setImportWarnings([]);
  };

  const selectParameter = (axis: 'x' | 'y', parameterKey: string) => {
    if (!adapter) return;
    if (axis === 'x' && parameterKey === config.parameterKeyY) return;
    if (axis === 'y' && parameterKey === config.parameterKeyX) return;
    const nextKeyX = axis === 'x' ? parameterKey : config.parameterKeyX;
    const nextKeyY = axis === 'y' ? parameterKey : config.parameterKeyY;
    try {
      const base = defaultTwoParameterSweepConfig(config.modelId, nextKeyX, nextKeyY);
      setConfig((previous) => ({
        ...base,
        title: previous.title,
        researchQuestion: previous.researchQuestion,
        seedPolicy: { ...previous.seedPolicy },
      }));
    } catch {
      setFeedback('That parameter cannot be used for the selected grid axis.');
      return;
    }
    markChanged(`Selected ${axis.toUpperCase()} parameter ${parameterKey}.`);
  };

  const updateConfig = (patch: Partial<TwoParameterSweepConfig>, message: string) => {
    setConfig((previous) => ({ ...previous, ...patch }));
    markChanged(message);
  };

  const updateSeed = (patch: Partial<SweepSeedPolicy>) => {
    setConfig((previous) => ({ ...previous, seedPolicy: { ...previous.seedPolicy, ...patch } }));
    markChanged('Seed policy changed.');
  };

  const resetDefaults = () => {
    if (!adapter) return;
    setConfig(defaultTwoParameterSweepConfig(adapter.modelId));
    setRecord(null);
    setRecordKey(null);
    setProgress({ completed: 0, total: 0 });
    setRunError(null);
    setImportErrors([]);
    setImportWarnings([]);
    setFeedback('Defaults restored for the selected model and grid axes.');
  };

  const handleRun = async () => {
    if (!adapter || !metadataX || !metadataY || !canRun) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const snapshot = configSnapshot(config);
    const totalCells = snapshot.pointCountX * snapshot.pointCountY;
    setIsRunning(true);
    setRunError(null);
    setImportErrors([]);
    setImportWarnings([]);
    setProgress({ completed: 0, total: totalCells });
    setFeedback(`Running ${totalCells} grid cells through ${adapter.modelName} v${adapter.modelVersion}.`);
    try {
      const completed = await executeTwoParameterSweep(snapshot, {
        signal: controller.signal,
        onProgress: ({ completed, total, cellIndex }) => {
          setProgress({ completed, total });
          const cell = Math.min(cellIndex + 1, total);
          setFeedback(`Executing grid cell ${cell} of ${total}. Completed ${completed} of ${total}.`);
        },
      });
      setRecord(completed);
      setRecordKey(configKeyOf(snapshot));
      const failed = completed.cells.filter((cell) => cell.status === 'failed').length;
      setFeedback(
        failed === 0
          ? `Grid complete: ${completed.cells.length} of ${completed.cells.length} cells executed successfully through ${adapter.modelId} v${adapter.modelVersion}. Grids are not saved to the sweep library; use Export JSON to keep a copy.`
          : `Grid complete with errors: ${completed.cells.length - failed} cells completed and ${failed} failed. Failed cells stay missing; no values were substituted.`,
      );
    } catch (error) {
      if (error instanceof SweepCancelledError || (error instanceof Error && error.name === 'SweepCancelledError')) {
        setFeedback('Grid cancelled before completion. No grid record was created; the previous results (if any) are unchanged.');
        setRunError(null);
      } else {
        const message = error instanceof Error ? error.message : 'The two-parameter grid could not be completed.';
        setRunError(message);
        setFeedback('Grid failed. Review the configuration and try again.');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsRunning(false);
    }
  };

  const handleExport = () => {
    if (!record) return;
    const filename = `${record.id}.json`;
    const text = exportTwoParameterSweepJson(record);
    if (downloadText(filename, text, 'application/json')) {
      setFeedback(`Exported the grid as a versioned JSON file (${filename}). Model code is not included and nothing is executed by the export.`);
    } else {
      setFeedback('The export was prepared, but this browser blocked the file download.');
    }
  };

  const handleImportFile = async (file: File | null | undefined) => {
    setImportErrors([]);
    setImportWarnings([]);
    setRunError(null);
    if (!file) return;
    try {
      if (file.size > MAX_TWO_PARAMETER_IMPORT_CHARS * 4) {
        setImportErrors([`The file is larger than the ${MAX_TWO_PARAMETER_IMPORT_CHARS.toLocaleString('en-US')} character import limit.`]);
        return;
      }
      const text = await file.text();
      const result = parseTwoParameterSweepImport(text);
      if (!result.ok || !result.record) {
        setImportErrors(result.errors.length > 0 ? [...result.errors] : ['The file could not be imported.']);
        return;
      }
      const loaded = result.record;
      if (listSweepMetadataForModel(loaded.modelId).length >= 2) {
        setConfig(configFromRecord(loaded));
        setRecordKey(recordConfigKey(loaded));
      } else {
        setRecordKey(null);
      }
      setRecord(loaded);
      setProgress({ completed: loaded.cells.length, total: loaded.cells.length });
      setImportWarnings([...result.warnings]);
      setFeedback('Imported a stored two-parameter grid. Nothing was executed automatically; use Run grid to recompute with the current engine.');
    } catch {
      setImportErrors(['The selected file could not be read.']);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const recordSeedSupported = record ? record.seedParameterKey !== null : false;
  const replicateForRecord = record
    ? record.seedParameterKey
      ? record.seedPolicy.replicateCount ?? 1
      : 1
    : 1;

  return (
    <div className="space-y-6" data-testid="grid-sweep-panel">
      <section aria-labelledby="grid-setup-heading" className="rounded-sm border border-line bg-raised">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <h3 id="grid-setup-heading" className="font-display text-2xl leading-tight text-ink">
            Two-parameter grid setup
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="grid-import-file" className="sr-only">
              Import a two-parameter grid JSON file
            </label>
            <input
              ref={fileInputRef}
              id="grid-import-file"
              type="file"
              accept=".json,application/json"
              disabled={isRunning}
              onChange={(event) => void handleImportFile(event.target.files?.[0])}
              className="max-w-[220px] text-xs text-ink-soft file:mr-2 file:rounded-sm file:border file:border-line file:bg-paper file:px-2.5 file:py-1.5 file:text-xs file:text-ink"
              data-testid="import-grid-file"
            />
            <Button variant="ghost" size="sm" onClick={resetDefaults} disabled={isRunning}>
              Restore defaults
            </Button>
          </div>
        </div>
        <div className="space-y-5 px-4 py-4 sm:px-5">
          <p className="text-xs leading-relaxed text-ink-soft">
            Grids vary two approved parameters together while all other model parameters stay fixed. A grid is capped
            at {MAX_TWO_PARAMETER_CELLS} cells, with {MIN_TWO_PARAMETER_AXIS_POINTS}–{MAX_TWO_PARAMETER_AXIS_POINTS}{' '}
            points per axis. Cells run row-major through the same seeded point runner as one-dimensional sweeps.
          </p>
          {importErrors.length > 0 ? <ErrorList title="Import failed:" errors={importErrors} /> : null}
          {importWarnings.length > 0 ? (
            <div role="status" className="rounded-sm border border-info/40 bg-raised px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
              <p className="font-medium text-ink">Import notes</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {importWarnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="grid-model" className="label-mono block text-muted">
                Registered model
              </label>
              <select
                id="grid-model"
                value={config.modelId}
                disabled={isRunning}
                onChange={(event) => selectModel(event.target.value)}
                className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
              >
                {GRID_MODELS.map((item) => (
                  <option key={item.modelId} value={item.modelId}>
                    {item.laboratoryName} · {item.modelName} (v{item.modelVersion})
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] leading-snug text-muted">
                Models with at least two approved sweep parameters. Deterministic models accept only one replicate.
              </p>
            </div>
            <div>
              <label htmlFor="grid-title" className="text-sm font-medium text-ink">
                Grid title
              </label>
              <input
                id="grid-title"
                type="text"
                value={config.title}
                maxLength={300}
                disabled={isRunning}
                onChange={(event) => updateConfig({ title: event.target.value }, 'Grid title changed.')}
                className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="grid-param-x" className="label-mono block text-muted">
                X parameter (columns)
              </label>
              <select
                id="grid-param-x"
                value={config.parameterKeyX}
                disabled={isRunning}
                onChange={(event) => selectParameter('x', event.target.value)}
                className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
              >
                {metadataList
                  .filter((item) => item.parameterKey !== config.parameterKeyY)
                  .map((item) => (
                    <option key={item.parameterKey} value={item.parameterKey}>
                      {item.displayName} ({item.unit})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="grid-param-y" className="label-mono block text-muted">
                Y parameter (rows)
              </label>
              <select
                id="grid-param-y"
                value={config.parameterKeyY}
                disabled={isRunning}
                onChange={(event) => selectParameter('y', event.target.value)}
                className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
              >
                {metadataList
                  .filter((item) => item.parameterKey !== config.parameterKeyX)
                  .map((item) => (
                    <option key={item.parameterKey} value={item.parameterKey}>
                      {item.displayName} ({item.unit})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="space-y-4">
            {([['x', metadataX, config.minX, config.maxX, config.pointCountX, config.parameterKeyX], ['y', metadataY, config.minY, config.maxY, config.pointCountY, config.parameterKeyY]] as const).map(
              ([axis, metadata, min, max, pointCount, key]) =>
                metadata ? (
                  <div key={axis} className="rounded-sm border border-line bg-paper px-3.5 py-3">
                    <p className="label-mono text-muted">
                      {axis.toUpperCase()} axis · {metadata.displayName} ({metadata.unit})
                    </p>
                    <div className="mt-2 grid gap-3 sm:grid-cols-3">
                      <div>
                        <label htmlFor={`grid-min-${axis}`} className="text-xs font-medium text-ink">
                          Minimum <span className="font-mono text-[10px] text-muted">({metadata.unit})</span>
                        </label>
                        <input
                          id={`grid-min-${axis}`}
                          type="number"
                          inputMode="decimal"
                          value={Number.isFinite(min) ? String(min) : ''}
                          min={metadata.min}
                          max={metadata.max}
                          step={metadata.step}
                          disabled={isRunning}
                          onChange={(event) => {
                            const raw = event.target.value;
                            updateConfig(
                              axis === 'x'
                                ? { minX: raw.trim() === '' ? Number.NaN : Number(raw) }
                                : { minY: raw.trim() === '' ? Number.NaN : Number(raw) },
                              `${axis.toUpperCase()} minimum changed.`,
                            );
                          }}
                          className="mt-1 h-10 w-full rounded-sm border border-line bg-bg px-2.5 font-mono text-[13px] text-ink"
                        />
                      </div>
                      <div>
                        <label htmlFor={`grid-max-${axis}`} className="text-xs font-medium text-ink">
                          Maximum <span className="font-mono text-[10px] text-muted">({metadata.unit})</span>
                        </label>
                        <input
                          id={`grid-max-${axis}`}
                          type="number"
                          inputMode="decimal"
                          value={Number.isFinite(max) ? String(max) : ''}
                          min={metadata.min}
                          max={metadata.max}
                          step={metadata.step}
                          disabled={isRunning}
                          onChange={(event) => {
                            const raw = event.target.value;
                            updateConfig(
                              axis === 'x'
                                ? { maxX: raw.trim() === '' ? Number.NaN : Number(raw) }
                                : { maxY: raw.trim() === '' ? Number.NaN : Number(raw) },
                              `${axis.toUpperCase()} maximum changed.`,
                            );
                          }}
                          className="mt-1 h-10 w-full rounded-sm border border-line bg-bg px-2.5 font-mono text-[13px] text-ink"
                        />
                      </div>
                      <div>
                        <label htmlFor={`grid-points-${axis}`} className="text-xs font-medium text-ink">
                          Points on {axis.toUpperCase()} axis
                        </label>
                        <input
                          id={`grid-points-${axis}`}
                          type="number"
                          inputMode="numeric"
                          value={Number.isFinite(pointCount) ? String(pointCount) : ''}
                          min={MIN_TWO_PARAMETER_AXIS_POINTS}
                          max={MAX_TWO_PARAMETER_AXIS_POINTS}
                          step={1}
                          disabled={isRunning}
                          onChange={(event) => {
                            const raw = event.target.value;
                            updateConfig(
                              axis === 'x'
                                ? { pointCountX: raw.trim() === '' ? Number.NaN : Number(raw) }
                                : { pointCountY: raw.trim() === '' ? Number.NaN : Number(raw) },
                              `${axis.toUpperCase()} axis point count changed.`,
                            );
                          }}
                          className="mt-1 h-10 w-full rounded-sm border border-line bg-bg px-2.5 font-mono text-[13px] text-ink"
                        />
                      </div>
                    </div>
                    <p className="mt-1.5 font-mono text-[10.5px] text-muted">
                      Parameter key: {key} · allowed {formatDecimal(metadata.min, 4)}–{formatDecimal(metadata.max, 4)} {metadata.unit}
                    </p>
                  </div>
                ) : null,
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="grid-question" className="text-sm font-medium text-ink">
                Research question <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="grid-question"
                type="text"
                value={config.researchQuestion}
                maxLength={5000}
                disabled={isRunning}
                onChange={(event) => updateConfig({ researchQuestion: event.target.value }, 'Research question changed.')}
                className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>
            <div className="rounded-sm border border-line bg-paper px-3.5 py-3">
              <p className="label-mono text-muted">Seed policy</p>
              {seedSupported && adapter ? (
                <>
                  <div className="mt-2 grid gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="grid-seed-mode" className="text-xs text-ink">
                        Mode
                      </label>
                      <select
                        id="grid-seed-mode"
                        value={config.seedPolicy.mode}
                        disabled={isRunning}
                        onChange={(event) => updateSeed({ mode: event.target.value === 'increment' ? 'increment' : 'fixed' })}
                        className="mt-1 h-10 w-full rounded-sm border border-line bg-bg px-2 text-xs text-ink"
                      >
                        <option value="fixed">Fixed base seed</option>
                        <option value="increment">Increment per cell</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="grid-seed-value" className="text-xs text-ink">
                        Base seed
                      </label>
                      <input
                        id="grid-seed-value"
                        type="number"
                        min={0}
                        step={1}
                        value={Number.isFinite(config.seedPolicy.baseSeed) ? String(config.seedPolicy.baseSeed) : ''}
                        disabled={isRunning}
                        onChange={(event) => {
                          const raw = event.target.value;
                          updateSeed({ baseSeed: raw.trim() === '' ? Number.NaN : Number(raw) });
                        }}
                        className="mt-1 h-10 w-full rounded-sm border border-line bg-bg px-2.5 font-mono text-[13px] text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="grid-replicates" className="text-xs text-ink">
                        Seeds per cell (replicates)
                      </label>
                      <input
                        id="grid-replicates"
                        type="number"
                        inputMode="numeric"
                        min={MIN_SWEEP_REPLICATES}
                        max={MAX_SWEEP_REPLICATES}
                        step={1}
                        value={Number.isFinite(config.seedPolicy.replicateCount ?? 1) ? String(config.seedPolicy.replicateCount ?? 1) : ''}
                        disabled={isRunning}
                        onChange={(event) => {
                          const raw = event.target.value;
                          updateSeed({ replicateCount: raw.trim() === '' ? Number.NaN : Number(raw) });
                        }}
                        className="mt-1 h-10 w-full rounded-sm border border-line bg-bg px-2.5 font-mono text-[13px] text-ink"
                      />
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">{SWEEP_REPLICATE_POLICY_NOTE}</p>
                </>
              ) : (
                <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                  This model is deterministic for all grid configurations: no random seed is consumed, and repeated
                  runs at the same configuration are identical rather than independent samples.
                </p>
              )}
            </div>
          </div>

          {validationErrors.length > 0 ? (
            <ErrorList title="Fix these validation issues before running the grid:" errors={validationErrors} />
          ) : (
            <p className="flex items-start gap-2 text-sm leading-relaxed text-positive">
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
              Grid configuration is valid.
            </p>
          )}

          <p role="status" aria-live="polite" data-testid="grid-status" className="min-h-5 text-xs leading-relaxed text-muted">
            {feedback}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => void handleRun()} disabled={!canRun} data-testid="run-grid-sweep">
              <Icon name="play" className="h-4 w-4" />
              {isRunning ? 'Running…' : 'Run grid'}
            </Button>
            {isRunning ? (
              <>
                <Button variant="secondary" size="sm" onClick={() => abortRef.current?.abort()}>
                  Cancel grid
                </Button>
                <span className="font-mono text-xs text-muted" data-testid="grid-progress-label">
                  {progress.completed} / {progress.total} cells
                </span>
              </>
            ) : null}
          </div>

          {runError ? (
            <div role="alert" className="rounded-sm border border-danger/50 bg-danger-wash px-4 py-3 text-sm text-danger">
              <span className="font-medium">Grid failed.</span> {runError}
            </div>
          ) : null}
        </div>
      </section>

      {record ? (
        <section aria-labelledby="grid-results-heading" data-testid="grid-results" className="space-y-4">
          <div className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <div>
                <h3 id="grid-results-heading" className="font-display text-2xl leading-tight text-ink">
                  Actual two-parameter grid results
                </h3>
                <p className="mt-1 font-mono text-[11px] text-muted">
                  {record.title} · {record.modelId} v{record.modelVersion} · {record.xValues.length} × {record.yValues.length} ={' '}
                  {record.cells.length} cells · {formatDecimal(record.execution.computeTimeMs, 1)} ms compute
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={record.origin === 'imported' ? 'info' : 'positive'}>
                  {record.origin === 'imported' ? 'Imported · stored results, not recomputed' : 'Local engine results'}
                </Badge>
                {isStale ? <Badge tone="warning">Outdated</Badge> : null}
              </div>
            </div>
            {isStale ? (
              <p className="border-b border-line bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning sm:px-5">
                Outdated: these figures, tables, and sensitivities were computed with the previous form configuration.
                Select Run grid to replace them.
              </p>
            ) : null}
            <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
              <div className="bg-raised px-4 py-3">
                <dt className="label-mono text-muted">X axis</dt>
                <dd className="mt-1.5 font-mono text-sm text-ink">
                  {record.parameterX.displayName}
                  <span className="block text-[11px] text-muted">
                    {record.parameterX.key} ({record.parameterX.unit}) · {record.rangeX.min} → {record.rangeX.max}
                  </span>
                </dd>
              </div>
              <div className="bg-raised px-4 py-3">
                <dt className="label-mono text-muted">Y axis</dt>
                <dd className="mt-1.5 font-mono text-sm text-ink">
                  {record.parameterY.displayName}
                  <span className="block text-[11px] text-muted">
                    {record.parameterY.key} ({record.parameterY.unit}) · {record.rangeY.min} → {record.rangeY.max}
                  </span>
                </dd>
              </div>
              <div className="bg-raised px-4 py-3">
                <dt className="label-mono text-muted">Execution</dt>
                <dd className="mt-1.5 font-mono text-sm text-ink">
                  {record.cells.filter((cell) => cell.status === 'completed').length} completed ·{' '}
                  {record.cells.filter((cell) => cell.status === 'failed').length} failed
                  <span className="block text-[11px] text-muted">{record.execution.engineVersion} engine spec</span>
                </dd>
              </div>
              <div className="bg-raised px-4 py-3">
                <dt className="label-mono text-muted">Seed policy</dt>
                <dd className="mt-1.5 font-mono text-sm text-ink">
                  {recordSeedSupported ? record.seedPolicy.mode : 'deterministic'}
                  <span className="block text-[11px] text-muted">
                    {recordSeedSupported
                      ? `base ${record.seedPolicy.baseSeed} · ${replicateForRecord} seed${replicateForRecord === 1 ? '' : 's'} per cell`
                      : 'no randomness consumed'}
                  </span>
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
              <Button variant="secondary" size="sm" onClick={handleExport} data-testid="export-grid-sweep">
                <Icon name="document" className="h-4 w-4" />
                Export grid JSON
              </Button>
              <span className="font-mono text-[11px] text-muted">
                Grids are exported as JSON only; they are not added to the saved-sweep library.
              </span>
            </div>
          </div>

          {record.cells.some((cell) => cell.status === 'failed') ? (
            <div role="alert" className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-3 text-xs leading-relaxed text-warning">
              <p className="font-medium">Explicit cell errors</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {record.cells
                  .filter((cell) => cell.status === 'failed')
                  .map((cell) => (
                    <li key={cell.cellIndex}>
                      Cell {cell.cellIndex + 1} ({record.parameterX.key} = {cell.xValue}, {record.parameterY.key} = {cell.yValue}):{' '}
                      {cell.error ?? 'Engine run failed.'}
                    </li>
                  ))}
              </ul>
              <p className="mt-1.5">No replacement value was substituted for any failed cell; missing cells stay visible in each heatmap and table.</p>
            </div>
          ) : null}

          <div className="grid gap-4 xl:grid-cols-2">
            {record.metrics.map((definition, index) => (
              <FigureFrame
                key={definition.id}
                figureId={`Fig. G-${String(index + 1).padStart(2, '0')}`}
                title={`${definition.label} across ${record.parameterX.displayName} × ${record.parameterY.displayName}`}
                aside={<Badge tone="info">{record.cells.length} cells</Badge>}
                caption={`${definition.label} (${definition.unit}) is the per-cell central value from actual engine runs. Columns are ${record.parameterX.displayName} (${record.parameterX.unit}); rows are ${record.parameterY.displayName} (${record.parameterY.unit}), increasing upward. Gray hatched cells are missing or failed and are never interpolated.`}
              >
                <GridHeatmap definition={definition} record={record} />
              </FigureFrame>
            ))}
          </div>

          <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
            <h3 className="font-display text-xl leading-tight text-ink">Marginal sensitivity and interaction summary</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{TWO_PARAMETER_SENSITIVITY_NOTE}</p>
            <div className="mt-4 space-y-4">
              {record.sensitivity.map((sensitivity) => (
                <GridSensitivityCard key={sensitivity.metricId} sensitivity={sensitivity} record={record} />
              ))}
            </div>
          </div>

          <details className="rounded-sm border border-line bg-raised">
            <summary className="cursor-pointer px-4 py-3 font-display text-xl leading-tight text-ink">
              Grid cell table ({record.cells.length} cells)
            </summary>
            <div className="border-t border-line px-4 py-3">
              <p className="text-xs leading-relaxed text-muted">
                One row per grid cell in row-major order (X outer, Y inner). “—” means a null, missing, or failed
                metric; no values are substituted. Means and intervals summarize replicates of that cell only.
              </p>
              <div tabIndex={0} role="region" aria-label="Scrollable two-parameter grid cell table" className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs" data-testid="grid-cell-table">
                  <caption className="sr-only">
                    Actual per-cell results for the two-parameter grid over {record.parameterX.displayName} and{' '}
                    {record.parameterY.displayName}
                  </caption>
                  <thead>
                    <tr className="border-b border-line-strong bg-paper">
                      <th scope="col" className="label-mono px-3 py-2 text-muted">#</th>
                      <th scope="col" className="label-mono px-3 py-2 text-muted">
                        {record.parameterX.displayName} ({record.parameterX.unit})
                      </th>
                      <th scope="col" className="label-mono px-3 py-2 text-muted">
                        {record.parameterY.displayName} ({record.parameterY.unit})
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
                    {record.cells.map((cell) => (
                      <tr key={cell.cellIndex} data-testid={`grid-row-${cell.cellIndex}`}>
                        <td className="px-3 py-2 font-mono text-muted">{cell.cellIndex + 1}</td>
                        <th scope="row" className="whitespace-nowrap px-3 py-2 font-mono font-normal text-ink">
                          {formatSweepParameterValue(cell.xValue, record.parameterX.precision)}
                        </th>
                        <th scope="row" className="whitespace-nowrap px-3 py-2 font-mono font-normal text-ink">
                          {formatSweepParameterValue(cell.yValue, record.parameterY.precision)}
                        </th>
                        <td className="px-3 py-2">
                          {cell.status === 'completed' ? (
                            <span className="font-mono text-[11px] text-positive">{cell.randomness ?? 'deterministic'}</span>
                          ) : (
                            <span className="font-mono text-[11px] text-warning" title={cell.error ?? undefined}>
                              failed
                            </span>
                          )}
                        </td>
                        {record.metrics.map((definition) => {
                          const value = cellMetricValue(cell, definition.id);
                          return (
                            <td key={definition.id} className="px-3 py-2 text-right font-mono text-ink">
                              {value === null ? '—' : formatDecimal(value, definition.unit === 'fraction' ? 4 : 5)}
                            </td>
                          );
                        })}
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-ink-soft">
                          {cell.seedApplied} / {cell.seedUsed === null ? 'unused' : cell.seedUsed}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>

          <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5" data-testid="grid-interpretation">
            <h3 className="font-display text-xl leading-tight text-ink">Grounded interpretation</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              These statements describe the stored grid using the implemented model, parameter metadata, and
              limitations. They are not biological or clinical conclusions.
            </p>
            <ul className="mt-3 space-y-2">
              {interpretation.map((line) => (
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
              Created {record.createdAt} · provenance: {record.origin} · {record.references.length} verified references
              attached in the exported grid file.
            </p>
          </div>
        </section>
      ) : (
        <section className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-8" data-testid="grid-empty-state">
          <p className="label-mono text-orange-text">Awaiting grid execution</p>
          <h3 className="mt-2 font-display text-2xl leading-tight text-ink">No grid results yet</h3>
          <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-ink-soft">
            Configure the two axes, ranges, and seed policy above, then select{' '}
            <span className="font-medium text-ink">Run grid</span>. Nothing is computed or plotted until every cell is
            sent through the existing model engine. Importing a grid file only displays stored data and never executes
            code.
          </p>
        </section>
      )}
      <p className="text-[11px] leading-relaxed text-muted">
        Two-parameter grids are session results only and are not added to <code>neuroverse.sweeps</code>. Use Export
        grid JSON to keep a versioned copy; imports are validated as data only. Grid statistics reuse the same
        replicate policy, sample SD, and descriptive 95% t-interval as one-dimensional sweeps.
      </p>
    </div>
  );
}
