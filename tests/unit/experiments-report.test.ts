import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import type { SimulationParameters } from '@/engine/core';
import {
  buildExperimentReport,
  clonedDefaultParameters,
  executeExperiment,
  getExperimentAdapter,
  reportFilename,
  type ExperimentRecord,
} from '@/experiments';
import { getReference } from '@/research/referenceRegistry';

function stamp(second: number): string {
  return new Date(Date.UTC(2026, 11, 28, 12, 0, second)).toISOString();
}

function makeRecord(modelId = 'neurogenesis-lif', params?: Record<string, unknown>): ExperimentRecord {
  const adapter = getExperimentAdapter(modelId)!;
  const parameters = { ...clonedDefaultParameters(modelId), ...(params ?? {}) } as SimulationParameters;
  const settings = adapter.defaultSettings(parameters);
  return executeExperiment(
    {
      title: 'LIF spike threshold exploration',
      researchQuestion: 'How many spikes occur under the baseline current?',
      description: 'A report-generation test experiment.',
      modelId,
      parameters,
      settings,
      initialCondition: adapter.defaultInitialValue(parameters),
    },
    {
      id: 'exp-report-1',
      createdAt: stamp(0),
      executedAt: stamp(1),
      computeTimeMs: 2.5,
      appVersion: APP_VERSION,
      origin: 'local',
    },
  ).record;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function loose(record: ExperimentRecord): any {
  return JSON.parse(JSON.stringify(record));
}

describe('reproducible experiment reports', () => {
  it('includes all required sections with actual stored values, metrics, charts, and verified references', () => {
    const record = makeRecord();
    const report = buildExperimentReport(record, stamp(5));
    const adapter = getExperimentAdapter(record.modelId)!;
    expect(report.modelAvailable).toBe(true);
    expect(report.charts.length).toBeGreaterThan(0);
    expect(report.references.length).toBe(record.references.length);
    expect(report.missingReferences).toEqual([]);

    for (const heading of [
      '## A. Experiment identity',
      '## B. Model information',
      '## C. Methods',
      '## D. Results',
      '## E. Interpretation',
      '## F. Limitations',
      '## G. References',
    ]) {
      expect(report.markdown).toContain(heading);
    }
    // Identity and exact model metadata.
    expect(report.markdown).toContain('# LIF spike threshold exploration');
    expect(report.markdown).toContain('exp-report-1');
    expect(report.markdown).toContain('How many spikes occur under the baseline current?');
    expect(report.markdown).toContain('A report-generation test experiment.');
    expect(report.markdown).toContain(record.modelId);
    expect(report.markdown).toContain(`v${record.modelVersion}`);
    expect(report.markdown).toContain(adapter.description);
    // Actual parameters, settings, metrics.
    expect(report.markdown).toContain('currentAmplitude');
    expect(report.markdown).toContain(String(record.parameters.currentAmplitude));
    expect(report.markdown).toContain('Randomness');
    expect(report.markdown).toContain(record.randomness);
    expect(report.markdown).toContain('Seed stored');
    expect(report.markdown).toContain('Step count');
    const metrics = adapter.metrics(record.summary, record.parameters as unknown as SimulationParameters, record.settings);
    expect(report.metrics).toEqual(metrics);
    for (const metric of metrics) {
      expect(report.markdown).toContain(metric.label);
      expect(report.markdown).toContain(metric.value);
    }
    expect(report.metrics.find((metric) => metric.label === 'Spike count')?.value).toBe(String(record.summary.spikeCount));
    // Actual chart data is present, not fabricated.
    for (const chart of report.charts) {
      expect(report.markdown).toContain(`#### ${chart.label}`);
      expect(report.markdown).toContain('Stored display points');
    }
    // Stored summary JSON is embedded.
    expect(report.markdown).toContain('```json');
    expect(report.markdown).toContain('"spikeCount"');
    // Interpretation and limitations come from actual model metadata/adapter.
    for (const statement of report.interpretation) {
      expect(report.markdown).toContain(`- ${statement}`);
      expect(statement).not.toMatch(/undefined|NaN/);
    }
    for (const limitation of record.limitations) {
      expect(report.markdown).toContain(`- ${limitation}`);
    }
    // Honest status, not a peer-reviewed paper.
    expect(report.markdown).toMatch(/not a peer-reviewed research paper/i);
    expect(report.markdown).toMatch(/Distinction between observation and interpretation/i);
    expect(report.markdown).toMatch(/must not be used for medical, diagnostic, or treatment decisions/i);
    // Every reference resolves exactly to the verified registry and carries its DOI/URL when present.
    for (const resolved of report.references) {
      const source = getReference(resolved.id);
      expect(source).toBeDefined();
      expect(resolved.authors).toBe(source!.authors.join(', '));
      expect(resolved.title).toBe(source!.title);
      expect(resolved.year).toBe(source!.year);
      expect(resolved.doi).toBe(source!.doi ?? null);
      expect(resolved.url).toBe(source!.url ?? null);
      expect(report.markdown).toContain(resolved.title);
      if (resolved.doi) expect(report.markdown).toContain(`https://doi.org/${resolved.doi}`);
    }
    expect(report.markdown).toContain(`Generated ${stamp(5)}`);
    expect(report.markdown).not.toMatch(/undefined|NaN|\[object Object\]/);
    expect(reportFilename(record)).toBe('lif-spike-threshold-exploration-exp-report-1.md');
  });

  it('handles missing optional values without inventing data', () => {
    const record = makeRecord();
    const sparse = loose(record);
    sparse.description = '';
    sparse.output = null;
    sparse.execution.executedAt = null;
    sparse.execution.computeTimeMs = null;
    sparse.execution.stepCount = null;
    const report = buildExperimentReport(sparse as ExperimentRecord, stamp(6));
    expect(report.charts).toEqual([]);
    expect(report.markdown).toContain('No description was provided.');
    expect(report.markdown).toContain('No compact output series were stored for this experiment.');
    expect(report.markdown).toContain('Not available');
    expect(report.markdown).not.toMatch(/undefined|NaN/);
  });

  it('reports archived or unavailable records as non-recomputable stored data with explicit caveats', () => {
    const record = makeRecord();
    const archived = loose(record);
    archived.execution.status = 'archived';
    archived.origin = 'imported';
    archived.archivedReason = 'Model version 0.0.1 is not installed in this build (installed v1.0.0).';
    const report = buildExperimentReport(archived as ExperimentRecord, stamp(7));
    expect(report.modelAvailable).toBe(false);
    expect(report.interpretation.join(' ')).toMatch(/cannot recompute|not available/i);
    expect(report.metrics).toEqual([]);
    expect(report.charts).toEqual([]);
    expect(report.markdown).toContain('preserved from the stored record');
    expect(report.markdown).not.toContain('### Summary metrics');
    expect(report.markdown).toMatch(/This record is archived because its model version is unavailable/i);
    expect(report.markdown).toContain(archived.archivedReason);
    expect(report.markdown).not.toMatch(/undefined|NaN/);
  });

  it('labels imported results as imported and unresolved reference IDs visibly', () => {
    const record = makeRecord();
    const imported = loose(record);
    imported.origin = 'imported';
    imported.references = [...record.references, 'missing-ref-id'];
    const report = buildExperimentReport(imported as ExperimentRecord, stamp(8));
    expect(report.missingReferences).toEqual(['missing-ref-id']);
    expect(report.interpretation[0]).toMatch(/imported stored values and have not been recomputed/i);
    expect(report.markdown).toMatch(/Unresolved reference IDs .*missing-ref-id/);
    expect(report.markdown).not.toContain('http://missing-ref-id');
  });

  it('builds reports for every registered model with grounded, non-empty interpretation', () => {
    const modelIds = [
      'neurogenesis-lif',
      'memora-stdp',
      'memora-hopfield',
      'neurosynth-artificial-network',
      'neurosynth-spiking-network',
      'neurosynth-rate-vs-timing',
      'cognition-ddm',
      'waves-synthetic-spectrum',
      'neuropath-basal-ganglia',
      'neurochem-release-occupancy',
    ];
    for (const modelId of modelIds) {
      const record = makeRecord(modelId);
      const report = buildExperimentReport(record, stamp(9));
      expect(report.metrics.length, modelId).toBeGreaterThan(0);
      expect(report.charts.length, modelId).toBeGreaterThan(0);
      expect(report.interpretation.length, modelId).toBeGreaterThan(0);
      expect(report.references.length, modelId).toBeGreaterThan(0);
      expect(report.missingReferences, modelId).toEqual([]);
      expect(report.markdown, modelId).not.toMatch(/undefined|NaN/);
    }
  });
});
