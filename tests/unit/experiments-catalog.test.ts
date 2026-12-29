import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import { ENGINE_SPEC_VERSION } from '@/engine/core';
import type { SimulationParameters, SimulationSettings } from '@/engine/core';
import {
  clonedDefaultParameters,
  executeExperiment,
  getExperimentAdapter,
  listRunnableModels,
  recomputeExperiment,
  settingsForDraft,
  validateDraft,
  type ExperimentRecord,
} from '@/experiments';
import { compareExperiments } from '@/experiments/compare';

function stamp(second: number): string {
  return new Date(Date.UTC(2026, 11, 28, 12, 0, second)).toISOString();
}

function runDefault(modelId: string, overrides?: { parameters?: Record<string, unknown>; settings?: SimulationSettings; id?: string; second?: number }) {
  const adapter = getExperimentAdapter(modelId)!;
  const parameters = { ...clonedDefaultParameters(modelId), ...(overrides?.parameters ?? {}) } as SimulationParameters;
  const settings = overrides?.settings ?? adapter.defaultSettings(parameters);
  const initial = adapter.defaultInitialValue(parameters);
  return executeExperiment(
    {
      title: `Test ${adapter.modelName}`,
      researchQuestion: 'Does the default configuration execute through the existing engine?',
      description: 'Unit test experiment.',
      modelId,
      parameters,
      settings,
      initialCondition: initial,
    },
    {
      id: overrides?.id ?? `test-${modelId}`,
      createdAt: stamp(overrides?.second ?? 0),
      executedAt: stamp(overrides?.second ?? 0),
      computeTimeMs: 1,
      appVersion: APP_VERSION,
      origin: 'local',
    },
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function loose(record: ExperimentRecord): any {
  return JSON.parse(JSON.stringify(record));
}

describe('DISCOVERY experiment adapter catalog', () => {
  it('lists exactly the ten registered scientific models and excludes NEUROSCAPE', () => {
    const adapters = listRunnableModels();
    expect(adapters).toHaveLength(10);
    expect(new Set(adapters.map((adapter) => adapter.modelId)).size).toBe(10);
    expect(new Set(adapters.map((adapter) => adapter.modelVersion)).size).toBeGreaterThan(0);
    expect(adapters.some((adapter) => adapter.laboratoryId === 'neuroscape')).toBe(false);
    expect(adapters.map((adapter) => adapter.laboratoryId).sort()).toEqual(
      ['cognition', 'memora', 'memora', 'neurochem', 'neurogenesis', 'neuropath', 'neurosynth', 'neurosynth', 'neurosynth', 'waves'],
    );
    for (const adapter of adapters) {
      expect(adapter.parameters.length).toBeGreaterThan(0);
      expect(adapter.references.length).toBeGreaterThan(0);
      expect(adapter.limitations.length).toBeGreaterThan(0);
      expect(adapter.modelName.length).toBeGreaterThan(0);
      expect(adapter.description.length).toBeGreaterThan(20);
    }
  });

  it('validates and executes every default model through the existing engine APIs with actual outputs', () => {
    for (const adapter of listRunnableModels()) {
      const parameters = clonedDefaultParameters(adapter.modelId);
      const settings = settingsForDraft(adapter, parameters, adapter.defaultSettings(parameters));
      const initial = adapter.defaultInitialValue(parameters);
      const validation = validateDraft(adapter, parameters, settings, initial);
      expect(validation.valid, `${adapter.modelId} defaults should be valid`).toBe(true);

      const { record } = runDefault(adapter.modelId);
      expect(record.modelId).toBe(adapter.modelId);
      expect(record.modelVersion).toBe(adapter.modelVersion);
      expect(record.laboratoryId).toBe(adapter.laboratoryId);
      expect(record.schemaVersion).toBe(1);
      expect(record.execution.status).toBe('completed');
      expect(record.execution.engineVersion).toBe(ENGINE_SPEC_VERSION);
      expect(record.execution.appVersion).toBe(APP_VERSION);
      expect(record.execution.stepCount).not.toBeNull();
      expect(record.origin).toBe('local');
      expect(adapter.validateSummary(record.summary), `${adapter.modelId} summary schema`).toBe(true);
      expect(adapter.validateOutput(record.output, record.parameters, record.settings), `${adapter.modelId} output schema`).toBe(true);
      expect(record.summary).toBeTruthy();
      expect(adapter.metrics(record.summary, parameters, settings).length).toBeGreaterThan(0);
      expect(adapter.metrics(record.summary, parameters, settings).every((metric) => metric.value.length > 0)).toBe(true);
      const interpretation = adapter.interpret(record.summary, record.output, parameters, settings, record.initialConditions);
      expect(interpretation.length, `${adapter.modelId} interpretation`).toBeGreaterThan(0);
      expect(interpretation.every((line) => line.length > 10 && !/undefined|NaN/.test(line))).toBe(true);
      const charts = adapter.series(record.output, parameters);
      expect(charts.length, `${adapter.modelId} chart series`).toBeGreaterThan(0);
      for (const series of charts) {
        expect(series.points.length).toBeGreaterThan(0);
        expect(series.points.length).toBeLessThanOrEqual(240);
        expect(series.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
      }
      expect(record.limitations).toEqual([...adapter.limitations]);
      expect(record.references).toEqual([...adapter.references]);
    }
  });

  it('marks seeded models accurately and records deterministic seed 0', () => {
    const seedExpectations: Record<string, { seeded: boolean; key: string | null }> = {
      'neurogenesis-lif': { seeded: false, key: null },
      'memora-stdp': { seeded: false, key: null },
      'memora-hopfield': { seeded: false, key: 'seed' },
      'neurosynth-artificial-network': { seeded: true, key: 'initSeed' },
      'neurosynth-spiking-network': { seeded: true, key: 'seed' },
      'neurosynth-rate-vs-timing': { seeded: false, key: null },
      'cognition-ddm': { seeded: true, key: 'seed' },
      'waves-synthetic-spectrum': { seeded: false, key: 'seed' },
      'neuropath-basal-ganglia': { seeded: false, key: null },
      'neurochem-release-occupancy': { seeded: false, key: null },
    };
    for (const adapter of listRunnableModels()) {
      const expected = seedExpectations[adapter.modelId]!;
      const parameters = clonedDefaultParameters(adapter.modelId);
      const expectedSeeded = adapter.seed.mode === 'parameter' && adapter.seed.isSeeded(parameters);
      const { record } = runDefault(adapter.modelId);
      expect(record.randomness, adapter.modelId).toBe(expectedSeeded ? 'seeded' : 'deterministic');
      expect(adapter.seed.parameterKey, adapter.modelId).toBe(expected.key);
      if (!expectedSeeded) expect(record.seed, adapter.modelId).toBe(0);
      else {
        expect(Number.isInteger(record.seed) && record.seed >= 0).toBe(true);
        expect(record.seed, adapter.modelId).toBe(record.parameters[adapter.seed.parameterKey!]);
      }
    }

    // Optional seeded randomness switches to deterministic without consuming a seed.
    const hopfieldOff = runDefault('memora-hopfield', { parameters: { noiseProbability: 0 } }).record;
    expect(hopfieldOff.randomness).toBe('deterministic');
    expect(hopfieldOff.seed).toBe(0);
    const hopfieldOn = runDefault('memora-hopfield', { parameters: { noiseProbability: 0.2, seed: 7 } }).record;
    expect(hopfieldOn.randomness).toBe('seeded');
    expect(hopfieldOn.seed).toBe(7);

    const ddmOff = runDefault('cognition-ddm', { parameters: { noiseSigma: 0, trialCount: 10, seed: 99 } }).record;
    expect(ddmOff.randomness).toBe('deterministic');
    expect(ddmOff.seed).toBe(0);
    const ddmOn = runDefault('cognition-ddm', { parameters: { trialCount: 10, seed: 42 } }).record;
    expect(ddmOn.randomness).toBe('seeded');
    expect(ddmOn.seed).toBe(42);

    const spikingRegular = runDefault('neurosynth-spiking-network', { parameters: { inputMode: 'regular', seed: 55 } }).record;
    expect(spikingRegular.randomness).toBe('deterministic');
    expect(spikingRegular.seed).toBe(0);
    const spikingPoisson = runDefault('neurosynth-spiking-network', { parameters: { inputMode: 'poisson', seed: 42 } }).record;
    expect(spikingPoisson.randomness).toBe('seeded');
    expect(spikingPoisson.seed).toBe(42);
  });

  it('captures changed parameters and rejects invalid configurations before execution', () => {
    const adapter = getExperimentAdapter('neurogenesis-lif')!;
    const parameters = { ...clonedDefaultParameters(adapter.modelId), currentAmplitude: 4.5 };
    const settings = adapter.defaultSettings(parameters);
    const { record } = runDefault(adapter.modelId, { parameters: { currentAmplitude: 4.5 } });
    expect(record.parameters.currentAmplitude).toBe(4.5);
    expect(adapter.validateSummary(record.summary)).toBe(true);
    expect(() =>
      executeExperiment(
        {
          title: 'Invalid LIF',
          researchQuestion: 'Invalid configuration must not run.',
          description: '',
          modelId: adapter.modelId,
          parameters: { ...parameters, threshold: -100 },
          settings,
          initialCondition: -70,
        },
        {
          id: 'bad',
          createdAt: stamp(0),
          executedAt: stamp(0),
          computeTimeMs: 0,
          appVersion: APP_VERSION,
          origin: 'local',
        },
      ),
    ).toThrow(/Invalid experiment configuration/);
    const invalid = validateDraft(adapter, { ...parameters, threshold: -100 }, settings, -70);
    expect(invalid.valid).toBe(false);
  });

  it('recomputes a stored configuration and reports summary agreement', () => {
    const { record } = runDefault('cognition-ddm', { id: 'ddm-recompute', second: 10 });
    const { record: recomputed, matchesStoredSummary, warnings } = recomputeExperiment(record, stamp(20), 2.5, APP_VERSION);
    expect(matchesStoredSummary).toBe(true);
    expect(warnings).toEqual([]);
    expect(recomputed.origin).toBe('recomputed');
    expect(recomputed.execution.executedAt).toBe(stamp(20));
    expect(recomputed.summary).toEqual(record.summary);

    // Changed stored summary -> warning, not a silent overwrite.
    const tampered = loose(record);
    tampered.summary.upperCount += 1;
    const mismatch = recomputeExperiment(tampered as ExperimentRecord, stamp(21), 1, APP_VERSION);
    expect(mismatch.matchesStoredSummary).toBe(false);
    expect(mismatch.warnings.join(' ')).toMatch(/differs from the stored summary/i);

    // Older app/engine version metadata -> reproducibility warning.
    const oldVersion = loose(record);
    oldVersion.execution.appVersion = '0.4.0';
    oldVersion.execution.engineVersion = '0.1.0';
    const warned = recomputeExperiment(oldVersion as ExperimentRecord, stamp(22), 1, APP_VERSION);
    expect(warned.warnings.join(' ')).toMatch(/not guaranteed across versions or platforms/i);
    expect(warned.warnings.join(' ')).toMatch(/engine spec 0\.1\.0/i);
  });
});

describe('experiment comparison rules', () => {
  it('compares the same model and version with actual configuration, metric, and series differences', () => {
    const a = runDefault('neurogenesis-lif', { id: 'lif-a', parameters: { currentAmplitude: 4 }, second: 1 }).record;
    const b = runDefault('neurogenesis-lif', { id: 'lif-b', parameters: { currentAmplitude: 6 }, second: 2 }).record;
    const result = compareExperiments(a, b);
    expect(result.comparable).toBe(true);
    expect(result.reason).toBeNull();
    expect(result.badge).toMatch(/Same model and version/);
    expect(result.differingConfig.some((row) => row.label.startsWith('Current amplitude'))).toBe(true);
    expect(result.parameterRows.length).toBe(getExperimentAdapter(a.modelId)!.parameters.length);
    expect(result.metricRows.length).toBeGreaterThan(0);
    expect(result.metricDeltas.length).toBeGreaterThan(0);
    expect(result.seriesRows.length).toBeGreaterThan(0);
    expect(result.seriesRows[0]!.difference).toMatch(/Final y differs/);

    const identical = compareExperiments(a, JSON.parse(JSON.stringify(a)) as ExperimentRecord);
    expect(identical.comparable).toBe(true);
    expect(identical.differingConfig).toHaveLength(0);
    expect(identical.seriesRows[0]!.difference).toMatch(/Final y differs by 0/);
  });

  it('rejects different models without inventing a shared metric', () => {
    const lif = runDefault('neurogenesis-lif').record;
    const waves = runDefault('waves-synthetic-spectrum').record;
    const result = compareExperiments(lif, waves);
    expect(result.comparable).toBe(false);
    expect(result.reason).toMatch(/Different models have different parameters, units, and output definitions/);
    expect(result.reason).toMatch(/does not invent a shared metric/);
    expect(result.metricRows).toHaveLength(0);
    expect(result.configRows).toHaveLength(0);
  });

  it('rejects different model versions, archived records, and incompatible stored outputs', () => {
    const a = runDefault('neurogenesis-lif', { id: 'lif-a' }).record;
    const versionB = loose(a);
    versionB.modelVersion = '9.9.9';
    const versionResult = compareExperiments(a, versionB as ExperimentRecord);
    expect(versionResult.comparable).toBe(false);
    expect(versionResult.reason).toMatch(/different model versions/i);

    // Even two records that agree on an old version are rejected when that
    // version is not the one installed in this build.
    const oldA = loose(a);
    oldA.modelVersion = '0.9.0';
    const oldB = loose(a);
    oldB.id = 'lif-old-b';
    oldB.modelVersion = '0.9.0';
    const oldVersionResult = compareExperiments(oldA as ExperimentRecord, oldB as ExperimentRecord);
    expect(oldVersionResult.comparable).toBe(false);
    expect(oldVersionResult.reason).toMatch(/installed in this build/i);
    expect(oldVersionResult.badge).toMatch(/archived or unavailable model version/i);
    expect(oldVersionResult.metricRows).toHaveLength(0);

    const archived = loose(a);
    archived.execution.status = 'archived';
    const archivedResult = compareExperiments(a, archived as ExperimentRecord);
    expect(archivedResult.comparable).toBe(false);
    expect(archivedResult.reason).toMatch(/archived/i);

    const badOutput = loose(a);
    badOutput.output.timesMs = 'not-an-array';
    const outputResult = compareExperiments(a, badOutput as ExperimentRecord);
    expect(outputResult.comparable).toBe(false);
    expect(outputResult.reason).toMatch(/output schema/i);
  });
});
