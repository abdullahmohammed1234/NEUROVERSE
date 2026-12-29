import { formatDecimal, formatSigned } from '@/utils/format';
import type { ComparisonRow } from './compare';
import type { SweepRecord } from './sweep';

export interface SweepMetricRow {
  readonly metricId: string;
  readonly label: string;
  readonly unit: string;
  readonly parameterValue: number;
  readonly a: number | null;
  readonly b: number | null;
  readonly delta: number | null;
}

export interface SweepMetricSummary {
  readonly metricId: string;
  readonly label: string;
  readonly unit: string;
  readonly aRange: string;
  readonly bRange: string;
  readonly maxAbsoluteDelta: string;
  readonly meanAbsoluteDelta: string;
  readonly note: string;
}

export interface SweepComparisonResult {
  readonly comparable: boolean;
  readonly reason: string | null;
  readonly badge: string;
  readonly configRows: readonly ComparisonRow[];
  readonly differingConfig: readonly ComparisonRow[];
  readonly provenanceRows: readonly ComparisonRow[];
  readonly metricRows: readonly SweepMetricRow[];
  readonly metricSummaries: readonly SweepMetricSummary[];
  readonly warnings: readonly string[];
}

function row(label: string, a: unknown, b: unknown): ComparisonRow {
  const aText = String(a);
  const bText = String(b);
  return { label, a: aText, b: bText, differs: aText !== bText };
}

function formatValue(value: number, precision: number): string {
  return formatDecimal(value, precision);
}

function summaryFor(metricId: string, a: SweepRecord, b: SweepRecord): SweepMetricSummary | null {
  const definition = a.metrics.find((item) => item.id === metricId);
  if (!definition) return null;
  const deltas: number[] = [];
  const valuesA: number[] = [];
  const valuesB: number[] = [];
  for (let index = 0; index < a.points.length; index += 1) {
    const pointA = a.points[index]!;
    const pointB = b.points[index]!;
    if (pointA.status !== 'completed' || pointB.status !== 'completed') continue;
    const valueA = pointA.metrics[metricId] ?? null;
    const valueB = pointB.metrics[metricId] ?? null;
    if (valueA === null || valueB === null) continue;
    valuesA.push(valueA);
    valuesB.push(valueB);
    deltas.push(valueB - valueA);
  }
  const range = (values: number[]) =>
    values.length === 0 ? '—' : `${formatDecimal(Math.min(...values), 6)} → ${formatDecimal(Math.max(...values), 6)}`;
  const maxAbs = deltas.length === 0 ? null : Math.max(...deltas.map((value) => Math.abs(value)));
  const meanAbs = deltas.length === 0 ? null : deltas.reduce((sum, value) => sum + Math.abs(value), 0) / deltas.length;
  return {
    metricId,
    label: definition.label,
    unit: definition.unit,
    aRange: range(valuesA),
    bRange: range(valuesB),
    maxAbsoluteDelta: maxAbs === null ? '—' : formatDecimal(maxAbs, 6),
    meanAbsoluteDelta: meanAbs === null ? '—' : formatDecimal(meanAbs, 6),
    note:
      deltas.length === 0
        ? 'No paired completed numeric points were available for this metric.'
        : `Derived statistic: B − A across ${deltas.length} paired completed points. This is a numerical comparison of stored records, not a new simulation or a significance test.`,
  };
}

/**
 * Compare two stored one-dimensional sweeps. Only sweeps over the same model,
 * same model version, same approved parameter, the same sampled parameter grid
 * and the same metric definitions are compared. Any mismatch is refused with
 * an explanation; no smooth interpolation or invented shared metric is made.
 */
export function compareSweeps(a: SweepRecord, b: SweepRecord): SweepComparisonResult {
  const base: SweepComparisonResult = {
    comparable: false,
    reason: null,
    badge: 'Not comparable',
    configRows: [],
    differingConfig: [],
    provenanceRows: [],
    metricRows: [],
    metricSummaries: [],
    warnings: [],
  };
  if (a.modelId !== b.modelId) {
    return {
      ...base,
      reason: `Direct sweep comparison is unavailable: "${a.title}" uses ${a.modelId} and "${b.title}" uses ${b.modelId}. Different models have different parameters, units, and output definitions, so NEUROVERSE does not invent a shared metric.`,
      badge: 'Not comparable · different models',
    };
  }
  if (a.modelVersion !== b.modelVersion) {
    return {
      ...base,
      reason: `Direct sweep comparison is unavailable: both sweeps use ${a.modelId}, but different model versions (v${a.modelVersion} vs v${b.modelVersion}). Their output schemas may not be compatible.`,
      badge: 'Not comparable · different model versions',
    };
  }
  if (a.sweepParameter.key !== b.sweepParameter.key) {
    return {
      ...base,
      reason: `Direct sweep comparison is unavailable: the sweeps vary different parameters (${a.sweepParameter.key} vs ${b.sweepParameter.key}). Their x axes and scientific meanings differ.`,
      badge: 'Not comparable · different swept parameters',
    };
  }
  if (a.points.length !== b.points.length) {
    return {
      ...base,
      reason: `Direct sweep comparison is unavailable: the sweeps have different point counts (${a.points.length} vs ${b.points.length}). Pairwise sensitivity comparison needs a shared grid.`,
      badge: 'Not comparable · different sweep grids',
    };
  }
  for (let index = 0; index < a.points.length; index += 1) {
    const xa = a.points[index]!.parameterValue;
    const xb = b.points[index]!.parameterValue;
    if (Math.abs(xa - xb) > 1e-9 * Math.max(1, Math.abs(xa), Math.abs(xb))) {
      return {
        ...base,
        reason: `Direct sweep comparison is unavailable: point ${index + 1} uses different parameter values (${formatDecimal(xa, 6)} vs ${formatDecimal(xb, 6)}). Pairwise comparison needs the same sampled grid.`,
        badge: 'Not comparable · different sweep grids',
      };
    }
  }
  const metricsA = a.metrics.map((item) => item.id).sort().join('|');
  const metricsB = b.metrics.map((item) => item.id).sort().join('|');
  if (metricsA !== metricsB) {
    return {
      ...base,
      reason: 'Direct sweep comparison is unavailable because the stored supported metric definitions differ between the two sweeps.',
      badge: 'Not comparable · incompatible metric schema',
    };
  }

  const warnings: string[] = [];
  if (a.origin === 'imported' || b.origin === 'imported') {
    warnings.push('At least one sweep is an imported record. Stored results are compared as data and were not re-executed for this comparison.');
  }
  if (a.seedPolicy.mode !== b.seedPolicy.mode || a.seedPolicy.baseSeed !== b.seedPolicy.baseSeed) {
    warnings.push('Seed policy differs between the sweeps. For stochastic models, output differences can reflect different random streams rather than only the swept parameter.');
  }
  if (a.execution.appVersion !== b.execution.appVersion) {
    warnings.push(`Sweeps were executed under different application versions (${a.execution.appVersion} vs ${b.execution.appVersion}).`);
  }
  if (a.execution.engineVersion !== b.execution.engineVersion) {
    warnings.push(`Sweeps were executed under different engine specifications (${a.execution.engineVersion} vs ${b.execution.engineVersion}). Stored outputs may not be directly equivalent.`);
  }

  const configRows: ComparisonRow[] = [
    row('Model', `${a.modelId} v${a.modelVersion}`, `${b.modelId} v${b.modelVersion}`),
    row('Swept parameter', `${a.sweepParameter.displayName} (${a.sweepParameter.key})`, `${b.sweepParameter.displayName} (${b.sweepParameter.key})`),
    row('Range', `${formatValue(a.range.min, a.sweepParameter.precision)}–${formatValue(a.range.max, a.sweepParameter.precision)} ${a.sweepParameter.unit}`, `${formatValue(b.range.min, b.sweepParameter.precision)}–${formatValue(b.range.max, b.sweepParameter.precision)} ${b.sweepParameter.unit}`),
    row('Point count', a.points.length, b.points.length),
    row('Seed policy', `${a.seedPolicy.mode} · base ${a.seedPolicy.baseSeed}`, `${b.seedPolicy.mode} · base ${b.seedPolicy.baseSeed}`),
  ];
  const fixedKeys = [...new Set([...Object.keys(a.fixedParameters), ...Object.keys(b.fixedParameters)])].sort();
  for (const key of fixedKeys) {
    const valueA = a.fixedParameters[key];
    const valueB = b.fixedParameters[key];
    configRows.push(row(`Fixed ${key}`, JSON.stringify(valueA ?? null), JSON.stringify(valueB ?? null)));
  }
  const provenanceRows: ComparisonRow[] = [
    row('Origin A / B', a.origin, b.origin),
    row('Title / ID', `${a.title} · ${a.id}`, `${b.title} · ${b.id}`),
    row('Created', a.createdAt, b.createdAt),
    row('Execution app version', a.execution.appVersion, b.execution.appVersion),
    row('Execution engine spec', a.execution.engineVersion, b.execution.engineVersion),
    row('Executed at', a.execution.completedAt, b.execution.completedAt),
    row('Compute time (ms)', formatDecimal(a.execution.computeTimeMs, 2), formatDecimal(b.execution.computeTimeMs, 2)),
  ];

  const metricRows: SweepMetricRow[] = [];
  for (let index = 0; index < a.points.length; index += 1) {
    const pointA = a.points[index]!;
    const pointB = b.points[index]!;
    for (const definition of a.metrics) {
      const valueA = pointA.status === 'completed' ? pointA.metrics[definition.id] ?? null : null;
      const valueB = pointB.status === 'completed' ? pointB.metrics[definition.id] ?? null : null;
      metricRows.push({
        metricId: definition.id,
        label: definition.label,
        unit: definition.unit,
        parameterValue: pointA.parameterValue,
        a: valueA,
        b: valueB,
        delta: valueA !== null && valueB !== null ? valueB - valueA : null,
      });
    }
  }
  const metricSummaries = a.metrics
    .map((definition) => summaryFor(definition.id, a, b))
    .filter((item): item is SweepMetricSummary => item !== null);

  return {
    comparable: true,
    reason: null,
    badge: `Same model, version, parameter and grid · ${a.points.length} points · compatible metric schema`,
    configRows,
    differingConfig: configRows.filter((item) => item.differs),
    provenanceRows,
    metricRows,
    metricSummaries,
    warnings,
  };
}

export function formatSweepDelta(delta: number | null): string {
  return delta === null ? '— (not available)' : formatSigned(delta, 6);
}
