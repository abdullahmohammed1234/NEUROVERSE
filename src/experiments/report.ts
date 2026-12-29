import { getReference } from '@/research/referenceRegistry';
import { formatDecimal } from '@/utils/format';
import { getExperimentAdapter } from './catalog';
import type { ChartSeries, ExperimentOutput, ExperimentRecord } from './types';
import type { SimulationParameters } from '@/engine/core';

export interface ResolvedReportReference {
  readonly id: string;
  readonly authors: string;
  readonly year: number;
  readonly title: string;
  readonly source: string;
  readonly kind: string;
  readonly doi: string | null;
  readonly url: string | null;
  readonly note: string | null;
}

export interface ExperimentReport {
  readonly generatedAt: string;
  readonly record: ExperimentRecord;
  readonly modelName: string;
  readonly modelAvailable: boolean;
  readonly metrics: readonly { label: string; value: string }[];
  readonly interpretation: readonly string[];
  readonly charts: readonly ChartSeries[];
  readonly references: readonly ResolvedReportReference[];
  readonly missingReferences: readonly string[];
  readonly markdown: string;
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function displayValue(value: unknown): string {
  if (typeof value === 'number') return formatDecimal(value, 6);
  if (Array.isArray(value)) return `[${value.map((item) => displayValue(item)).join(', ')}]`;
  if (typeof value === 'string' || typeof value === 'boolean') return String(value);
  if (value === null || value === undefined) return 'Not available';
  return JSON.stringify(value);
}

function table(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const lines = [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.map(escapeCell).join(' | ')} |`),
  ];
  return lines.join('\n');
}

function samplePoints(steps: readonly { x: number; y: number }[], maxRows = 10): { x: number; y: number }[] {
  if (steps.length <= maxRows) return [...steps];
  const picked: { x: number; y: number }[] = [];
  for (let index = 0; index < maxRows; index += 1) {
    const position = Math.round((index * (steps.length - 1)) / (maxRows - 1));
    picked.push(steps[position]!);
  }
  return picked;
}

function referenceLine(reference: ResolvedReportReference): string {
  const parts: string[] = [`${reference.authors} (${reference.year}). ${reference.title}. ${reference.source}.`];
  if (reference.doi) parts.push(`DOI: [${reference.doi}](https://doi.org/${reference.doi})`);
  if (reference.url) parts.push(`URL: <${reference.url}>`);
  if (reference.note) parts.push(reference.note);
  return parts.join(' ');
}

function resolveReferences(ids: readonly string[]): { resolved: ResolvedReportReference[]; missing: string[] } {
  const resolved: ResolvedReportReference[] = [];
  const missing: string[] = [];
  for (const id of ids) {
    const reference = getReference(id);
    if (!reference) {
      missing.push(id);
      continue;
    }
    resolved.push({
      id: reference.id,
      authors: reference.authors.join(', '),
      year: reference.year,
      title: reference.title,
      source: reference.source,
      kind: reference.kind,
      doi: reference.doi ?? null,
      url: reference.url ?? null,
      note: reference.note ?? null,
    });
  }
  return { resolved, missing };
}

export function statusLabel(record: ExperimentRecord): string {
  if (record.execution.status === 'archived') return 'Archived (model version unavailable)';
  if (record.origin === 'imported') return 'Imported stored results (not recomputed in this build)';
  if (record.origin === 'recomputed') return 'Recomputed in this build and saved';
  return 'Executed in DISCOVERY';
}

export function originLabel(record: ExperimentRecord): string {
  if (record.origin === 'imported') return 'Imported from a portable NEUROVERSE experiment file';
  if (record.origin === 'recomputed') return 'Recomputed from stored configuration';
  return 'Created in this browser';
}

/**
 * Build a human-readable report from a validated saved experiment. All result
 * values, metrics, and charts come from the stored record; interpretation
 * strings come from the model adapter's grounded rules. This never runs a
 * simulation. Archived experiments are reported with explicit caveats.
 */
export function buildExperimentReport(record: ExperimentRecord, generatedAt = new Date().toISOString()): ExperimentReport {
  const adapter = getExperimentAdapter(record.modelId);
  const modelAvailable = adapter !== undefined && adapter.modelVersion === record.modelVersion && record.execution.status !== 'archived';
  const modelName = adapter?.modelName ?? record.modelId;
  // Only the installed adapter for this exact model version may format metrics
  // and charts. Archived imports keep their stored summary and output verbatim.
  const metrics = modelAvailable && adapter
    ? adapter.metrics(record.summary, record.parameters as unknown as SimulationParameters, record.settings)
    : [];
  const charts = modelAvailable && adapter && record.output ? adapter.series(record.output, record.parameters as unknown as SimulationParameters) : [];

  let interpretation: string[];
  if (!modelAvailable) {
    interpretation = [
      'The stored result values above are preserved imported data. This build cannot recompute them because the model or model version is unavailable, so the result cannot be independently reproduced here.',
      record.archivedReason ?? 'The record is archived because its model or model version is not available.',
    ];
  } else {
    interpretation = [...adapter.interpret(
      record.summary,
      record.output,
      record.parameters as unknown as SimulationParameters,
      record.settings,
      record.initialConditions,
    )];
    if (record.origin === 'imported') {
      interpretation.unshift(
        'These results are imported stored values and have not been recomputed by this build. Run Recompute in DISCOVERY to check whether the current engine produces an agreeing summary.',
      );
    }
  }

  const { resolved: references, missing: missingReferences } = resolveReferences(record.references);
  const parameters = modelAvailable ? adapter?.parameters : undefined;

  /* --------------------------------------------------------------- Markdown */
  const lines: string[] = [];
  lines.push(`# ${record.title}`);
  lines.push('');
  lines.push('> NEUROVERSE reproducible experiment report. Generated from a saved experiment record. This is a computational learning and exploration artifact, not a peer-reviewed research paper, and it does not claim scientific validation.');
  lines.push('');

  lines.push('## A. Experiment identity');
  lines.push('');
  lines.push(table(
    ['Field', 'Value'],
    [
      ['Title', record.title],
      ['Experiment ID', record.id],
      ['Created', record.createdAt],
      ['Last executed', record.execution.executedAt ?? 'Not available'],
      ['Last updated', record.updatedAt],
      ['Status', statusLabel(record)],
      ['Origin', originLabel(record)],
      ['Imported at', record.importedAt ?? 'Not applicable'],
      ['Exported at', record.exportedAt ?? 'Not applicable'],
    ],
  ));
  lines.push('');
  lines.push(`**Research question / hypothesis.** ${record.researchQuestion}`);
  lines.push('');
  lines.push(`**Description.** ${record.description.trim() ? record.description : 'No description was provided.'}`);
  lines.push('');

  lines.push('## B. Model information');
  lines.push('');
  lines.push(table(
    ['Field', 'Value'],
    [
      ['Laboratory', adapter?.laboratoryName ?? record.laboratoryId],
      ['Model name', modelName],
      ['Model ID', record.modelId],
      ['Model version', record.modelVersion],
      ['Schema version', String(record.schemaVersion)],
      ['Availability in this build', modelAvailable ? 'Available for recomputation' : 'Archived / unavailable for recomputation'],
    ],
  ));
  lines.push('');
  lines.push(`**Scientific purpose (from registered model metadata).** ${modelAvailable && adapter?.description ? adapter.description : 'The model description is not registered for this record version in this build. The stored experiment record remains self-describing.'}`);
  lines.push('');

  lines.push('## C. Methods');
  lines.push('');
  lines.push('### Model parameters');
  lines.push('');
  if (parameters && parameters.length > 0) {
    lines.push(table(
      ['Parameter', 'Key', 'Value', 'Unit'],
      parameters.map((spec) => [
        spec.label,
        spec.key,
        displayValue(record.parameters[spec.key]),
        spec.unit || '—',
      ]),
    ));
  } else {
    lines.push(table(
      ['Parameter key', 'Value'],
      Object.entries(record.parameters).map(([key, value]) => [key, displayValue(value)]),
    ));
  }
  lines.push('');
  lines.push('### Initial conditions');
  lines.push('');
  const initialEntries = Object.entries(record.initialConditions);
  if (initialEntries.length > 0) {
    lines.push(table(['Condition', 'Value'], initialEntries.map(([key, value]) => [key, displayValue(value)])));
  } else {
    lines.push('No initial conditions were recorded for this model.');
  }
  lines.push('');
  lines.push('### Numerical settings and randomness');
  lines.push('');
  lines.push(table(
    ['Setting', 'Value'],
    [
      ['Timestep (dt)', `${displayValue(record.settings.dt)} ${record.settings.unit}`],
      ['Duration', `${displayValue(record.settings.duration)} ${record.settings.unit}`],
      ['Settings unit', record.settings.unit],
      ['Record interval', record.settings.recordInterval === undefined ? 'Default' : displayValue(record.settings.recordInterval)],
      ['Randomness', record.randomness],
      ['Seed stored', String(record.seed)],
      ['Seed parameter', modelAvailable ? adapter?.seed.parameterKey ?? 'None (model is deterministic or seed is not a parameter)' : 'Unavailable for archived model version'],
      ['Step count', record.execution.stepCount === null ? 'Not available' : String(record.execution.stepCount)],
      ['Compute time', record.execution.computeTimeMs === null ? 'Not available' : `${displayValue(record.execution.computeTimeMs)} ms`],
      ['Application version at execution', record.execution.appVersion ?? 'Not available'],
      ['Engine spec version at execution', record.execution.engineVersion ?? 'Not available'],
    ],
  ));
  lines.push('');
  lines.push(`**Numerical method.** ${modelAvailable && adapter ? `The experiment called the existing ${adapter.modelName} engine (model ${adapter.modelId} v${adapter.modelVersion}). ${record.settings.unit === 'steps' ? 'Simulation settings are counted in steps.' : `Settings are expressed in ${record.settings.unit}.`}` : 'The numerical method description is unavailable for this model version in this build, so the stored settings and summary are reported as preserved data.'}`);
  lines.push('');

  lines.push('## D. Results');
  lines.push('');
  if (metrics.length > 0) {
    lines.push('### Summary metrics');
    lines.push('');
    lines.push(table(['Metric', 'Value'], metrics.map((metric) => [metric.label, metric.value])));
    lines.push('');
  } else {
    lines.push('No summary metric formatter is available for this record in this build; the stored summary is included in the JSON experiment export.');
    lines.push('');
  }
  if (record.output === null) {
    lines.push('No compact output series were stored for this experiment.');
    lines.push('');
  } else if (charts.length > 0) {
    lines.push('### Stored output charts and data');
    lines.push('');
    lines.push('The interactive report view plots these actual stored series. The tables below list up to 10 sampled stored points per series; values are from the saved record and are not re-simulated.');
    lines.push('');
    for (const series of charts) {
      lines.push(`#### ${series.label}`);
      lines.push('');
      lines.push(`${series.yLabel} against ${series.xLabel}. Stored display points: ${series.points.length}.${series.note ? ` ${series.note}` : ''}`);
      lines.push('');
      if (series.points.length > 0) {
        lines.push(table(
          [series.xLabel, series.yLabel],
          samplePoints(series.points).map((point) => [formatDecimal(point.x, 4), formatDecimal(point.y, 6)]),
        ));
        lines.push('');
      }
    }
  } else {
    lines.push('Stored output is present, but no chart series formatter is available for this model in this build.');
    lines.push('');
  }
  lines.push('### Stored result summary (JSON)');
  lines.push('');
  lines.push('```json');
  lines.push(JSON.stringify(record.summary, null, 2));
  lines.push('```');
  lines.push('');

  lines.push('## E. Interpretation');
  lines.push('');
  lines.push('**Distinction between observation and interpretation.** Observations in Section D are stored numerical outputs or metrics. The statements below are model-grounded interpretations of those values; they explain the implemented model, not the biological system or any person.');
  lines.push('');
  for (const statement of interpretation) lines.push(`- ${statement}`);
  lines.push('');

  lines.push('## F. Limitations');
  lines.push('');
  lines.push(modelAvailable
    ? 'The limitations below are taken from the registered model metadata and the scientific scope of NEUROVERSE.'
    : 'The limitations below are preserved from the stored record and the scientific scope of NEUROVERSE; this build cannot confirm them against registered model metadata for this model version.');
  lines.push('');
  for (const limitation of record.limitations) lines.push(`- ${limitation}`);
  lines.push('- This report describes a simplified computational model run in a browser. It is not a peer-reviewed publication, does not establish scientific validity, and must not be used for medical, diagnostic, or treatment decisions.');
  if (record.execution.status === 'archived') lines.push('- This record is archived because its model version is unavailable; stored results cannot be recomputed in this build.');
  lines.push('- Seeded runs are designed to reproduce a configuration and repeat on the same runtime. Bit-identical output across platforms, engine versions, or browsers is not guaranteed.');
  lines.push('');

  lines.push('## G. References');
  lines.push('');
  if (references.length > 0) {
    for (const reference of references) lines.push(`- ${referenceLine(reference)}`);
  } else {
    lines.push('- No verified references are attached to this experiment record.');
  }
  if (missingReferences.length > 0) {
    lines.push('');
    lines.push(`Unresolved reference IDs (not displayed as verified sources): ${missingReferences.join(', ')}.`);
  }
  lines.push('');
  lines.push('Model documentation: see the repository `docs/science/` directory for the model note named in NEUROGUIDE.');
  lines.push('');
  lines.push(`Generated ${generatedAt} by NEUROVERSE (application ${record.execution.appVersion ?? 'unknown version'}).`);
  lines.push('');

  return {
    generatedAt,
    record,
    modelName,
    modelAvailable,
    metrics,
    interpretation,
    charts,
    references,
    missingReferences,
    markdown: lines.join('\n'),
  };
}

/** Safe filename for downloaded Markdown reports. */
export function reportFilename(record: Pick<ExperimentRecord, 'id' | 'title'>): string {
  const slug = record.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'neuroverse-experiment'}-${record.id}.md`;
}

export type { ExperimentOutput };
