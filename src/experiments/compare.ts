import { getExperimentAdapter } from './catalog';
import type { ChartSeries, ExperimentRecord } from './types';
import { formatDecimal, formatSigned } from '@/utils/format';

export interface ComparisonRow {
  readonly label: string;
  readonly a: string;
  readonly b: string;
  readonly differs: boolean;
}

export interface ComparisonMetricRow {
  readonly label: string;
  readonly a: string;
  readonly b: string;
}

export interface SeriesDifferenceRow {
  readonly label: string;
  readonly aDescription: string;
  readonly bDescription: string;
  readonly difference: string;
}

export interface ComparisonResult {
  readonly comparable: boolean;
  /** Why direct comparison is unavailable. Null when comparable. */
  readonly reason: string | null;
  readonly badge: string;
  readonly configRows: readonly ComparisonRow[];
  readonly differingConfig: readonly ComparisonRow[];
  readonly parameterRows: readonly ComparisonRow[];
  readonly initialRows: readonly ComparisonRow[];
  readonly metricRows: readonly ComparisonMetricRow[];
  readonly metricDeltas: readonly { readonly label: string; readonly delta: string }[];
  readonly seriesRows: readonly SeriesDifferenceRow[];
}

function formatValue(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => formatValue(item)).join(', ')}]`;
  if (typeof value === 'number') return formatDecimal(value, 6);
  if (typeof value === 'string' || typeof value === 'boolean') return String(value);
  if (value === null || value === undefined) return '—';
  return JSON.stringify(value);
}

function configRow(label: string, a: unknown, b: unknown): ComparisonRow {
  const aText = formatValue(a);
  const bText = formatValue(b);
  return { label, a: aText, b: bText, differs: aText !== bText };
}

function prettyKey(key: string): string {
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Za-z])(\d)/g, '$1 $2');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function seriesRowsFor(a: ExperimentRecord, b: ExperimentRecord): SeriesDifferenceRow[] {
  const adapterA = getExperimentAdapter(a.modelId);
  const adapterB = getExperimentAdapter(b.modelId);
  if (!adapterA || !adapterB || !a.output || !b.output) return [];
  return compareSeries(adapterA.series(a.output, a.parameters), adapterB.series(b.output, b.parameters));
}

function numericSummaryDeltas(a: ExperimentRecord, b: ExperimentRecord): { label: string; delta: string }[] {
  const aRecord = a.summary as unknown as Record<string, unknown>;
  const bRecord = b.summary as unknown as Record<string, unknown>;
  const deltas: { label: string; delta: string }[] = [];
  for (const key of Object.keys(aRecord)) {
    if (!(key in bRecord)) continue;
    const aValue = aRecord[key];
    const bValue = bRecord[key];
    if (typeof aValue !== 'number' || typeof bValue !== 'number' || !Number.isFinite(aValue) || !Number.isFinite(bValue)) continue;
    const delta = bValue - aValue;
    deltas.push({
      label: prettyKey(key),
      delta: `${formatSigned(delta, 6)} (${formatDecimal(aValue, 6)} → ${formatDecimal(bValue, 6)})`,
    });
  }
  return deltas;
}

function compareSeries(a: readonly ChartSeries[], b: readonly ChartSeries[]): SeriesDifferenceRow[] {
  const rows: SeriesDifferenceRow[] = [];
  const bByLabel = new Map(b.map((series) => [series.label, series]));
  for (const seriesA of a) {
    const seriesB = bByLabel.get(seriesA.label);
    if (!seriesB) continue;
    const aPoints = seriesA.points;
    const bPoints = seriesB.points;
    if (aPoints.length === 0 || bPoints.length === 0) continue;
    const finalA = aPoints[aPoints.length - 1] as { x: number; y: number };
    const finalB = bPoints[bPoints.length - 1] as { x: number; y: number };
    const sameGrid = aPoints.length === bPoints.length;
    let difference: string;
    if (sameGrid) {
      let maxAbs = 0;
      let xMismatch = false;
      for (let index = 0; index < aPoints.length; index += 1) {
        const pa = aPoints[index] as { x: number; y: number };
        const pb = bPoints[index] as { x: number; y: number };
        if (Math.abs(pa.x - pb.x) > 1e-9 * Math.max(1, Math.abs(pa.x), Math.abs(pb.x))) xMismatch = true;
        maxAbs = Math.max(maxAbs, Math.abs(pb.y - pa.y));
      }
      difference = xMismatch
        ? `Different x sampling; final y differs by ${formatSigned(finalB.y - finalA.y, 6)}.`
        : `Final y differs by ${formatSigned(finalB.y - finalA.y, 6)}; maximum pointwise |Δy| = ${formatDecimal(maxAbs, 6)}.`;
    } else {
      difference = `Stored series have different display sample counts (${aPoints.length} vs ${bPoints.length}); final y differs by ${formatSigned(finalB.y - finalA.y, 6)}.`;
    }
    rows.push({
      label: seriesA.label,
      aDescription: `${aPoints.length} points; final (${formatDecimal(finalA.x, 4)}, ${formatDecimal(finalA.y, 6)})`,
      bDescription: `${bPoints.length} points; final (${formatDecimal(finalB.x, 4)}, ${formatDecimal(finalB.y, 6)})`,
      difference,
    });
  }
  return rows;
}

/**
 * Compare two experiments only when the model and model version match.
 * Different models have different parameters, units and outputs, so the
 * comparison is rejected with an explicit explanation instead of inventing a
 * shared metric.
 */
export function compareExperiments(a: ExperimentRecord, b: ExperimentRecord): ComparisonResult {
  const base: Omit<ComparisonResult, 'comparable' | 'reason' | 'badge'> = {
    configRows: [],
    differingConfig: [],
    parameterRows: [],
    initialRows: [],
    metricRows: [],
    metricDeltas: [],
    seriesRows: [],
  };

  if (a.execution.status === 'archived' || b.execution.status === 'archived' || !getExperimentAdapter(a.modelId) || !getExperimentAdapter(b.modelId)) {
    const reason =
      'Direct comparison is unavailable because at least one experiment is archived or belongs to a model not available in this build. Archived records cannot be recomputed or compared against current output schemas.';
    return { ...base, comparable: false, reason, badge: 'Not comparable · archived or unavailable model' };
  }
  if (a.modelId !== b.modelId) {
    const reason = `Direct comparison is unavailable: "${a.title}" uses ${a.modelId} and "${b.title}" uses ${b.modelId}. Different models have different parameters, units, and output definitions; NEUROVERSE does not invent a shared metric.`;
    return { ...base, comparable: false, reason, badge: 'Not comparable · different models' };
  }
  if (a.modelVersion !== b.modelVersion) {
    const reason = `Direct comparison is unavailable: both experiments use ${a.modelId}, but different model versions (v${a.modelVersion} vs v${b.modelVersion}). Their output schemas may not be compatible.`;
    return { ...base, comparable: false, reason, badge: 'Not comparable · different model versions' };
  }
  const adapter = getExperimentAdapter(a.modelId)!;
  if (a.modelVersion !== adapter.modelVersion) {
    // Defense in depth for direct API callers: signed/imported records are
    // archived before storage, but a hand-built record with an old version
    // must never be formatted by the installed model's current adapter.
    const reason = `Direct comparison is unavailable because the stored model version (v${a.modelVersion}) does not match the version installed in this build (v${adapter.modelVersion}).`;
    return { ...base, comparable: false, reason, badge: 'Not comparable · archived or unavailable model version' };
  }
  if (!adapter.validateOutput(a.output, a.parameters, a.settings) || !adapter.validateOutput(b.output, b.parameters, b.settings)) {
    const reason = 'Direct comparison is unavailable because one stored output does not match the current model output schema.';
    return { ...base, comparable: false, reason, badge: 'Not comparable · incompatible output schema' };
  }

  const parameterRows = adapter.parameters.map((spec) =>
    configRow(
      `${spec.label}${spec.unit ? ` (${spec.unit})` : ''}`,
      a.parameters[spec.key],
      b.parameters[spec.key],
    ),
  );
  const initialRows: ComparisonRow[] = [];
  const initialKeys = [...new Set([...Object.keys(a.initialConditions), ...Object.keys(b.initialConditions)])].sort();
  for (const key of initialKeys) {
    initialRows.push(configRow(prettyKey(key), a.initialConditions[key], b.initialConditions[key]));
  }
  const settingRows = [
    configRow(`Timestep dt (${a.settings.unit})`, a.settings.dt, b.settings.dt),
    configRow(`Duration T (${a.settings.unit})`, a.settings.duration, b.settings.duration),
    configRow('Settings unit', a.settings.unit, b.settings.unit),
    configRow('Random seed', a.seed, b.seed),
    configRow('Randomness mode', a.randomness, b.randomness),
  ];
  const configRows = [...parameterRows, ...initialRows, ...settingRows];
  const differingConfig = configRows.filter((row) => row.differs);

  const metricRows: ComparisonMetricRow[] = adapter
    .metrics(a.summary, a.parameters, a.settings)
    .map((metricA) => {
      const metricB = adapter.metrics(b.summary, b.parameters, b.settings).find((item) => item.label === metricA.label);
      return { label: metricA.label, a: metricA.value, b: metricB?.value ?? '—' };
    });

  return {
    comparable: true,
    reason: null,
    badge: `Same model and version · v${a.modelVersion} · compatible output schema`,
    configRows,
    differingConfig,
    parameterRows,
    initialRows,
    metricRows,
    metricDeltas: numericSummaryDeltas(a, b),
    seriesRows: seriesRowsFor(a, b),
  };
}

