/**
 * M12 RESEARCH REPORT STUDIO — additive research-report layer.
 *
 * The M5 A–G experiment report remains the base document. This module appends
 * optional protocol and derived-comparison sections without changing the M5
 * record schema or the existing A–G builder. All values come from stored data;
 * nothing is re-executed.
 */
import { APP_VERSION } from '@/config/app';
import { ENGINE_SPEC_VERSION } from '@/engine/core';
import { getExperimentAdapter } from './catalog';
import { compareExperiments, type ComparisonResult } from './compare';
import { buildExperimentReport, originLabel, statusLabel, type ExperimentReport } from './report';
import { compareSweeps, type SweepComparisonResult } from './sweepCompare';
import type { ExperimentProtocol } from './protocol';
import type { SweepRecord } from './sweep';
import type { ExperimentRecord } from './types';

export const RESEARCH_REPORT_EXPORT_FORMAT = 'neuroverse.research-report';
export const RESEARCH_REPORT_SCHEMA_VERSION = 1;

export interface ResearchReportExtras {
  readonly protocol?: ExperimentProtocol | null;
  readonly comparisonExperiment?: ExperimentRecord | null;
  readonly sweeps?: readonly SweepRecord[];
  readonly analystNotes?: string;
}

export interface ResearchReport {
  readonly generatedAt: string;
  readonly base: ExperimentReport;
  readonly protocol: ExperimentProtocol | null;
  readonly comparison: ExperimentRecord | null;
  readonly comparisonResult: ComparisonResult | null;
  readonly sweeps: readonly SweepRecord[];
  readonly sweepComparison: SweepComparisonResult | null;
  readonly analystNotes: string;
  readonly markdown: string;
}

function appendProtocol(lines: string[], protocol: ExperimentProtocol): void {
  lines.push('## H. Research protocol');
  lines.push('');
  lines.push('The protocol below is a planning document stored separately from the experiment record. It states what was planned before or alongside execution; it is not evidence that the hypothesis is true.');
  lines.push('');
  lines.push(`- Protocol ID: ${protocol.id} (schema ${protocol.schemaVersion})`);
  lines.push(`- Title: ${protocol.title}`);
  lines.push(`- Model: ${protocol.modelId} v${protocol.modelVersion}`);
  lines.push(`- Research question: ${protocol.researchQuestion}`);
  lines.push(`- Hypothesis: ${protocol.hypothesis}`);
  lines.push(`- Scientific background: ${protocol.background || 'Not recorded.'}`);
  lines.push(`- Independent variable: ${protocol.independentVariable.label} (${protocol.independentVariable.key}), planned range ${protocol.independentVariable.min}–${protocol.independentVariable.max} ${protocol.independentVariable.unit}; planned studio value ${protocol.independentVariable.plannedValue}.`);
  lines.push(`- Dependent variable / planned metric: ${protocol.dependentVariable}`);
  lines.push('- Controlled variables:');
  for (const item of protocol.controlledVariables) lines.push(`  - ${item}`);
  if (protocol.controlledNotes) lines.push(`  - Additional controls: ${protocol.controlledNotes}`);
  lines.push(`- Seed policy: ${protocol.seedPolicy.description}`);
  lines.push(`- Planned analysis: ${protocol.plannedAnalysis}`);
  lines.push('- Expected limitations:');
  if (protocol.expectedLimitations.length > 0) for (const item of protocol.expectedLimitations) lines.push(`  - ${item}`);
  else lines.push('  - None recorded.');
  lines.push('');
}

function appendComparison(lines: string[], a: ExperimentRecord, b: ExperimentRecord, comparison: ComparisonResult): void {
  lines.push('## I. Comparison and derived statistics');
  lines.push('');
  lines.push('All values in this section are **derived statistics** computed from two stored records. They are not new model runs and do not constitute a significance test. Interpretations, hypotheses, and model outputs stay distinct.');
  lines.push('');
  lines.push(`- Record A: ${a.title} (${a.id})`);
  lines.push(`  - Origin: ${originLabel(a)}; status: ${statusLabel(a)}.`);
  lines.push(`- Record B: ${b.title} (${b.id})`);
  lines.push(`  - Origin: ${originLabel(b)}; status: ${statusLabel(b)}.`);
  lines.push(`- Compatibility verdict: ${comparison.badge}`);
  if (!comparison.comparable) {
    lines.push(`- Comparison refused: ${comparison.reason ?? 'The records are not compatible.'}`);
    lines.push('');
    return;
  }
  lines.push('');
  lines.push('### Differing configuration');
  lines.push('');
  if (comparison.differingConfig.length === 0) lines.push('No configuration differences were found.');
  else {
    lines.push('| Field | A | B |');
    lines.push('| --- | --- | --- |');
    for (const item of comparison.differingConfig) lines.push(`| ${item.label} | ${item.a} | ${item.b} |`);
  }
  lines.push('');
  lines.push('### Actual stored metrics (A and B)');
  lines.push('');
  lines.push('| Metric | A | B |');
  lines.push('| --- | --- | --- |');
  for (const item of comparison.metricRows) lines.push(`| ${item.label} | ${item.a} | ${item.b} |`);
  lines.push('');
  lines.push('### Derived numeric deltas (B − A)');
  lines.push('');
  if (comparison.metricDeltas.length === 0) lines.push('No shared finite numeric summary fields were available.');
  else {
    lines.push('| Summary field | B − A (derived) |');
    lines.push('| --- | --- |');
    for (const item of comparison.metricDeltas) lines.push(`| ${item.label} | ${item.delta} |`);
  }
  lines.push('');
  lines.push('### Stored series differences (derived from compact stored points)');
  lines.push('');
  if (comparison.seriesRows.length === 0) lines.push('No matching stored chart series were available for comparison.');
  else {
    lines.push('| Series | A | B | Difference |');
    lines.push('| --- | --- | --- | --- |');
    for (const item of comparison.seriesRows) lines.push(`| ${item.label} | ${item.aDescription} | ${item.bDescription} | ${item.difference} |`);
  }
  lines.push('');
}

function appendSweeps(lines: string[], record: ExperimentRecord, sweeps: readonly SweepRecord[]): void {
  lines.push('## J. Related parameter sweeps');
  lines.push('');
  lines.push('Sweeps are stored in a separate versioned sweep library (`neuroverse.sweeps`, schema 1). Only sweeps for the report model are attached.');
  lines.push('');
  for (const sweep of sweeps) {
    lines.push(`### ${sweep.title}`);
    lines.push('');
    lines.push(`- Sweep ID: ${sweep.id} (schema ${sweep.schemaVersion}), model ${sweep.modelId} v${sweep.modelVersion}, laboratory ${sweep.laboratoryId}`);
    lines.push(`- Swept parameter: ${sweep.sweepParameter.displayName} (${sweep.sweepParameter.key}), range ${sweep.range.min}–${sweep.range.max}, ${sweep.points.length} proposed points.`);
    lines.push(`- Seed policy: ${sweep.seedPolicy.mode}, base ${sweep.seedPolicy.baseSeed}.`);
    lines.push(`- Origin: ${sweep.origin}. Executed: ${sweep.execution.startedAt} to ${sweep.execution.completedAt} under app ${sweep.execution.appVersion} / engine spec ${sweep.execution.engineVersion}.`);
    lines.push(`- Completed points: ${sweep.points.filter((point) => point.status === 'completed').length}; failed points: ${sweep.points.filter((point) => point.status === 'failed').length}.`);
    lines.push('');
    lines.push('| Index | Parameter value | Seed applied | Seed used | Status | Metrics (derived JSON view) |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    for (const point of sweep.points) {
      lines.push(`| ${point.index + 1} | ${point.parameterValue} | ${point.seedApplied} | ${point.seedUsed ?? 'not used'} | ${point.status} | ${JSON.stringify(point.metrics)} |`);
    }
    lines.push('');
  }
  void record;
}

function appendSweepComparison(lines: string[], result: SweepComparisonResult): void {
  lines.push('### Parameter-sweep comparison (derived)');
  lines.push('');
  lines.push(`- Verdict: ${result.badge}`);
  if (result.warnings.length > 0) {
    lines.push('- Provenance and comparability warnings:');
    for (const warning of result.warnings) lines.push(`  - ${warning}`);
  }
  if (!result.comparable) {
    lines.push(`- Comparison refused: ${result.reason ?? 'The sweeps are not compatible.'}`);
    lines.push('');
    return;
  }
  lines.push('');
  lines.push('| Metric | A range | B range | Maximum |B − A| | Mean |B − A| |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const item of result.metricSummaries) {
    lines.push(`| ${item.label} (${item.unit}) | ${item.aRange} | ${item.bRange} | ${item.maxAbsoluteDelta} | ${item.meanAbsoluteDelta} |`);
  }
  lines.push('');
  lines.push(result.metricSummaries.map((item) => `- ${item.label}: ${item.note}`).join('\n'));
  lines.push('');
}

/**
 * Build a research report from stored values. Never runs a model. If a
 * protocol or comparison targets an unavailable/different model, the section
 * records that incompatibility instead of fabricating data.
 */
export function buildResearchReport(
  record: ExperimentRecord,
  extras: ResearchReportExtras = {},
  generatedAt = new Date().toISOString(),
): ResearchReport {
  const base = buildExperimentReport(record, generatedAt);
  let protocol: ExperimentProtocol | null = extras.protocol ?? null;
  if (protocol && (protocol.modelId !== record.modelId || protocol.modelVersion !== record.modelVersion)) {
    protocol = null;
  }
  const comparisonExperiment = extras.comparisonExperiment && extras.comparisonExperiment.id !== record.id
    ? extras.comparisonExperiment
    : null;
  const comparisonResult = comparisonExperiment ? compareExperiments(record, comparisonExperiment) : null;
  const sweeps = (extras.sweeps ?? []).filter(
    (sweep) => sweep.modelId === record.modelId && sweep.modelVersion === record.modelVersion,
  );
  const sweepComparison = sweeps.length >= 2 ? compareSweeps(sweeps[0]!, sweeps[1]!) : null;
  const analystNotes = (extras.analystNotes ?? '').trim();

  const lines = [base.markdown.trimEnd(), ''];
  if (protocol) appendProtocol(lines, protocol);
  if (comparisonExperiment && comparisonResult) appendComparison(lines, record, comparisonExperiment, comparisonResult);
  if (sweeps.length > 0) appendSweeps(lines, record, sweeps);
  if (sweepComparison) appendSweepComparison(lines, sweepComparison);
  if (analystNotes) {
    lines.push('## K. Analyst notes (interpretation, not observation)');
    lines.push('');
    lines.push('The following notes were entered by the user. They are interpretation, not computed model output, and must be checked against the stored observations.');
    lines.push('');
    lines.push(analystNotes);
    lines.push('');
  }
  lines.push('## Provenance statement');
  lines.push('');
  lines.push('This report was generated from saved NEUROVERSE records. Original computed results, imported stored results, and recomputed results are labelled where each record is introduced (Sections A and I). Comparison deltas, range summaries and paired differences are derived statistics. A protocol is a plan, not proof. This is not a peer-reviewed research article and makes no claim of scientific or clinical validation.');
  lines.push('');
  lines.push(`Generated ${generatedAt} by NEUROVERSE application ${APP_VERSION} (engine spec ${ENGINE_SPEC_VERSION}).`);

  return {
    generatedAt,
    base,
    protocol,
    comparison: comparisonExperiment,
    comparisonResult,
    sweeps,
    sweepComparison,
    analystNotes,
    markdown: lines.join('\n'),
  };
}

export function researchReportFilename(record: Pick<ExperimentRecord, 'title' | 'id'>): string {
  const slug = record.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return `${slug || 'neuroverse-research'}-${record.id}-research.md`;
}

export function exportResearchReportJson(report: ResearchReport): string {
  return JSON.stringify(
    {
      format: RESEARCH_REPORT_EXPORT_FORMAT,
      exportSchemaVersion: RESEARCH_REPORT_SCHEMA_VERSION,
      generatedAt: report.generatedAt,
      application: { name: 'NEUROVERSE', version: APP_VERSION },
      engineSpecVersion: ENGINE_SPEC_VERSION,
      experiment: report.base.record,
      protocol: report.protocol,
      comparisonExperiment: report.comparison,
      comparisonResult: report.comparisonResult,
      relatedSweeps: report.sweeps,
      sweepComparison: report.sweepComparison,
      analystNotes: report.analystNotes,
      markdown: report.markdown,
    },
    null,
    2,
  );
}

export function reportRecordModelAvailable(record: ExperimentRecord): boolean {
  const adapter = getExperimentAdapter(record.modelId);
  return Boolean(adapter && adapter.modelVersion === record.modelVersion && record.execution.status !== 'archived');
}
