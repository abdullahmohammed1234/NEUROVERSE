import { beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import { ENGINE_SPEC_VERSION } from '@/engine/core';
import {
  getExperimentAdapter,
  listRunnableModels,
} from '@/experiments/catalog';
import {
  buildParameterValues,
  computeSweepSensitivity,
  defaultSweepConfig,
  executeSweep,
  exportSweepJson,
  extractSweepMetric,
  fixedParametersForConfig,
  getSweepMetadata,
  listSweepMetadataForModel,
  MAX_SAVED_SWEEPS,
  MAX_SWEEP_POINTS,
  parseSweepImport,
  registerSweepIds,
  sanitizeStoredSweeps,
  seedForPoint,
  SWEEP_EXPORT_FORMAT,
  SWEEP_PARAMETER_METADATA,
  validateSweepConfig,
  validateSweepRecord,
  type SweepConfig,
  type SweepRecord,
} from '@/experiments/sweep';
import {
  SWEEP_LIBRARY_SCHEMA_VERSION,
  SWEEP_LIBRARY_STORAGE_KEY,
  useSweepLibraryStore,
} from '@/stores/sweepLibraryStore';
import { HISTORY_STORAGE_KEY } from '@/stores/experimentHistoryStore';
import { EXPERIMENT_LIBRARY_STORAGE_KEY } from '@/stores/experimentLibraryStore';

function fixedNow(): () => Date {
  const start = Date.UTC(2026, 11, 29, 12, 0, 0);
  let tick = 0;
  return () => new Date(start + tick++ * 1000);
}

const lifConfig = (overrides: Partial<SweepConfig> = {}): SweepConfig => ({
  title: 'LIF current sweep',
  researchQuestion: 'How does current amplitude affect spiking?',
  modelId: 'neurogenesis-lif',
  parameterKey: 'currentAmplitude',
  min: 1,
  max: 5,
  pointCount: 3,
  seedPolicy: { mode: 'fixed', baseSeed: 0 },
  ...overrides,
});

beforeEach(() => {
  useSweepLibraryStore.setState({ sweeps: [] });
  registerSweepIds([]);
  localStorage.clear();
});

describe('PARAMETER LAB metadata allowlist', () => {
  it('covers all ten registered models with 1–3 approved numeric parameters aligned to the actual schemas', () => {
    const adapters = listRunnableModels();
    expect(adapters).toHaveLength(10);
    for (const adapter of adapters) {
      const metadata = listSweepMetadataForModel(adapter.modelId);
      expect(metadata.length, adapter.modelId).toBeGreaterThanOrEqual(1);
      expect(metadata.length, adapter.modelId).toBeLessThanOrEqual(3);
    }
    for (const item of SWEEP_PARAMETER_METADATA) {
      const adapter = getExperimentAdapter(item.modelId);
      expect(adapter, item.modelId).toBeDefined();
      expect(item.modelVersion).toBe(adapter!.modelVersion);
      const spec = adapter!.parameters.find((candidate) => candidate.key === item.parameterKey);
      expect(spec, `${item.modelId}.${item.parameterKey}`).toBeDefined();
      expect(typeof spec!.defaultValue).toBe('number');
      expect(spec!.options).toBeUndefined();
      expect(item.defaultValue).toBe(spec!.defaultValue);
      expect(item.min).toBe(spec!.min);
      expect(item.max).toBe(spec!.max);
      expect(item.step).toBe(spec!.step);
      expect(item.min).toBeLessThan(item.max);
      expect(item.defaultValue).toBeGreaterThanOrEqual(item.min);
      expect(item.defaultValue).toBeLessThanOrEqual(item.max);
      expect(item.displayName.length).toBeGreaterThan(0);
      expect(item.description.length).toBeGreaterThan(0);
      expect(item.unit.length).toBeGreaterThan(0);
      expect(item.precision).toBeGreaterThanOrEqual(0);
      expect(item.constraints.length).toBeGreaterThan(0);
      expect(item.interpretationNotes.length).toBeGreaterThan(0);
      expect(item.metrics.length).toBeGreaterThan(0);
      expect(item.parameterKey).not.toBe('seed');
      expect(item.parameterKey).not.toBe('initSeed');
      expect(item.parameterKey).not.toMatch(/count|index|time$|encoded/i);
      for (const metric of item.metrics) {
        expect(metric.summaryKey.length).toBeGreaterThan(0);
        expect(metric.label.length).toBeGreaterThan(0);
        expect(metric.unit.length).toBeGreaterThan(0);
      }
    }
    // Explicitly excluded identifiers and arrays.
    expect(getSweepMetadata('memora-stdp', 'preTrainMs')).toBeUndefined();
    expect(getSweepMetadata('cognition-ddm', 'seed')).toBeUndefined();
    expect(getSweepMetadata('neurogenesis-lif', 'inputProtocol')).toBeUndefined();
    expect(getSweepMetadata('waves-synthetic-spectrum', 'frequenciesHz')).toBeUndefined();
  });
});

describe('sweep point generation and validation', () => {
  it('generates evenly spaced points including endpoints, with precision and integer rules', () => {
    const lif = getSweepMetadata('neurogenesis-lif', 'currentAmplitude')!;
    expect(buildParameterValues(lif, 1, 5, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildParameterValues(lif, 0, 1, 3)).toEqual([0, 0.5, 1]);
    expect(buildParameterValues(lif, 1, 5, 1)).toEqual([]);
    expect(buildParameterValues(lif, 5, 1, 3)).toEqual([]);
    const epochs = getSweepMetadata('neurosynth-artificial-network', 'epochs')!;
    expect(epochs.integer).toBe(true);
    expect(buildParameterValues(epochs, 1, 10, 4)).toEqual([1, 4, 7, 10]);
    expect(buildParameterValues(epochs, 1, 10, 4).every(Number.isInteger)).toBe(true);
  });

  it('validates bounds, ranges, point counts, allowlist membership, and seed policies', () => {
    expect(validateSweepConfig(lifConfig()).valid).toBe(true);

    expect(validateSweepConfig(lifConfig({ pointCount: 1 })).issues.map((issue) => issue.message).join(' ')).toMatch(/Number of sweep points/);
    expect(validateSweepConfig(lifConfig({ pointCount: MAX_SWEEP_POINTS + 1 })).valid).toBe(false);
    expect(validateSweepConfig(lifConfig({ min: 5, max: 5 })).valid).toBe(false);
    expect(validateSweepConfig(lifConfig({ min: -6, max: 2 })).issues.map((issue) => issue.message).join(' ')).toMatch(/Minimum must be at least/);
    expect(validateSweepConfig(lifConfig({ min: 1, max: 11 })).issues.map((issue) => issue.message).join(' ')).toMatch(/Maximum must be at most/);
    expect(validateSweepConfig(lifConfig({ min: Number.NaN })).valid).toBe(false);
    expect(validateSweepConfig(lifConfig({ parameterKey: 'restingPotential' })).issues.map((issue) => issue.message).join(' ')).toMatch(/approved numeric sweep parameter/i);
    expect(validateSweepConfig(lifConfig({ modelId: 'unknown-model' })).valid).toBe(false);
    expect(validateSweepConfig(lifConfig({ title: '   ' })).valid).toBe(false);
    // Deterministic models consume no seed.
    expect(validateSweepConfig(lifConfig({ seedPolicy: { mode: 'fixed', baseSeed: 3 } })).valid).toBe(false);
    expect(validateSweepConfig(lifConfig({ seedPolicy: { mode: 'increment', baseSeed: 0 } })).valid).toBe(false);
    // Seeded models validate seed range under increment policy.
    const ddmSeedOverflow: SweepConfig = {
      title: 'DDM seed overflow',
      researchQuestion: '',
      modelId: 'cognition-ddm',
      parameterKey: 'driftRate',
      min: 0.5,
      max: 1.5,
      pointCount: 3,
      seedPolicy: { mode: 'increment', baseSeed: 4294967295 },
    };
    expect(validateSweepConfig(ddmSeedOverflow).issues.map((issue) => issue.message).join(' ')).toMatch(/Seed must stay/);
    // Integer duplicate detection.
    const duplicateEpochs: SweepConfig = {
      title: 'Epochs duplicate',
      researchQuestion: '',
      modelId: 'neurosynth-artificial-network',
      parameterKey: 'epochs',
      min: 1,
      max: 3,
      pointCount: 5,
      seedPolicy: { mode: 'fixed', baseSeed: 7 },
    };
    expect(validateSweepConfig(duplicateEpochs).issues.map((issue) => issue.message).join(' ')).toMatch(/duplicate values/i);
  });

  it('validates fixed overrides against the effective configuration and rejects invalid overrides', () => {
    const overrides = (value: unknown) => value as NonNullable<SweepConfig['fixedParameterOverrides']>;
    const unknown = validateSweepConfig(
      lifConfig({ fixedParameterOverrides: overrides({ notAParameter: 1 }) }),
    );
    expect(unknown.valid).toBe(false);
    expect(unknown.issues.map((issue) => issue.message).join(' ')).toMatch(
      /Unknown fixed parameter override "notAParameter"/,
    );

    const swept = validateSweepConfig(
      lifConfig({ fixedParameterOverrides: overrides({ currentAmplitude: 3 }) }),
    );
    expect(swept.valid).toBe(false);
    expect(swept.issues.map((issue) => issue.message).join(' ')).toMatch(/swept parameter/i);

    const nonFinite = validateSweepConfig(
      lifConfig({ fixedParameterOverrides: overrides({ threshold: Number.NaN }) }),
    );
    expect(nonFinite.valid).toBe(false);
    expect(nonFinite.issues.map((issue) => issue.message).join(' ')).toMatch(/finite number/);

    const wrongType = validateSweepConfig(
      lifConfig({ fixedParameterOverrides: overrides({ threshold: '-50' }) }),
    );
    expect(wrongType.valid).toBe(false);
    expect(wrongType.issues.map((issue) => issue.message).join(' ')).toMatch(/must be a number/i);

    const outOfRange = validateSweepConfig(
      lifConfig({ fixedParameterOverrides: overrides({ threshold: -10 }) }),
    );
    expect(outOfRange.valid).toBe(false);
    expect(outOfRange.issues.map((issue) => issue.message).join(' ')).toMatch(/at most -20/);

    // Cross-parameter and initial-condition validation uses the effective override.
    const crossConstraint = validateSweepConfig(
      lifConfig({ fixedParameterOverrides: overrides({ resetPotential: -50 }) }),
    );
    expect(crossConstraint.valid).toBe(false);
    expect(crossConstraint.issues.map((issue) => issue.message).join(' ')).toMatch(
      /Point 1.*Threshold must be greater than the reset potential/,
    );

    const seeded: SweepConfig = {
      title: 'Hopfield noise sweep',
      researchQuestion: '',
      modelId: 'memora-hopfield',
      parameterKey: 'noiseProbability',
      min: 0,
      max: 0.4,
      pointCount: 2,
      seedPolicy: { mode: 'fixed', baseSeed: 3 },
      fixedParameterOverrides: overrides({ seed: 4 }),
    };
    const seedOverride = validateSweepConfig(seeded);
    expect(seedOverride.valid).toBe(false);
    expect(seedOverride.issues.map((issue) => issue.message).join(' ')).toMatch(
      /seed parameter.*seed policy/i,
    );
  });

  it('validates and applies valid fixed overrides to every sweep point', async () => {
    const config = lifConfig({ fixedParameterOverrides: { threshold: -50, membraneResistance: 20 } });
    expect(validateSweepConfig(config).valid).toBe(true);
    const fixed = fixedParametersForConfig(config);
    expect(fixed.threshold).toBe(-50);
    expect(fixed.membraneResistance).toBe(20);

    const record = await executeSweep(config, { now: fixedNow() });
    expect(record.fixedParameters.threshold).toBe(-50);
    expect(record.fixedParameters.membraneResistance).toBe(20);
    for (const point of record.points) {
      expect(point.status).toBe('completed');
      expect(point.parameters.currentAmplitude).toBe(point.parameterValue);
      expect(point.parameters.threshold).toBe(-50);
      expect(point.parameters.membraneResistance).toBe(20);
    }

    let clockCalled = false;
    await expect(
      executeSweep(lifConfig({ fixedParameterOverrides: { notAParameter: 1 } as never }), {
        now: fixedNow(),
        clock: () => {
          clockCalled = true;
          return 0;
        },
      }),
    ).rejects.toThrow(/Unknown fixed parameter override/);
    expect(clockCalled).toBe(false);
  });

  it('keeps every non-swept parameter fixed and applies the explicit seed policy', () => {
    const config = defaultSweepConfig('neurogenesis-lif', 'currentAmplitude');
    const fixed = fixedParametersForConfig(config);
    expect(fixed.threshold).toBe(-55);
    expect(fixed.membraneResistance).toBe(10);
    expect(fixed.currentAmplitude).toBe(2);

    const hopfield = getExperimentAdapter('memora-hopfield')!;
    const fixedPolicy = { mode: 'fixed' as const, baseSeed: 5 };
    const incrementPolicy = { mode: 'increment' as const, baseSeed: 5 };
    expect(seedForPoint(fixedPolicy, 0, hopfield)).toBe(5);
    expect(seedForPoint(fixedPolicy, 2, hopfield)).toBe(5);
    expect(seedForPoint(incrementPolicy, 0, hopfield)).toBe(5);
    expect(seedForPoint(incrementPolicy, 2, hopfield)).toBe(7);
    const lif = getExperimentAdapter('neurogenesis-lif')!;
    expect(seedForPoint({ mode: 'fixed', baseSeed: 0 }, 3, lif)).toBe(0);
  });
});

describe('actual sweep execution and sensitivity', () => {
  it('executes every point through the real LIF engine and matches direct engine output', async () => {
    const config = lifConfig();
    const record = await executeSweep(config, { now: fixedNow() });
    expect(record.schemaVersion).toBe(1);
    expect(record.modelId).toBe('neurogenesis-lif');
    expect(record.modelVersion).toBe('1.0.0');
    expect(record.origin).toBe('local');
    expect(record.execution.appVersion).toBe(APP_VERSION);
    expect(record.execution.engineVersion).toBe(ENGINE_SPEC_VERSION);
    expect(record.parameterValues).toEqual([1, 3, 5]);
    expect(record.points).toHaveLength(3);
    expect(record.points.every((point) => point.status === 'completed')).toBe(true);
    expect(record.points.every((point) => point.summary !== null)).toBe(true);
    expect(record.points.every((point) => point.seedUsed === null && point.randomness === 'deterministic')).toBe(true);
    // Non-swept parameters stay fixed across every point.
    for (const point of record.points) {
      expect(point.parameters.currentAmplitude).toBe(point.parameterValue);
      for (const key of ['threshold', 'membraneResistance', 'membraneTimeConstant', 'stepStart', 'stepDuration']) {
        expect(point.parameters[key]).toBe(fixedParametersForConfig(config)[key]);
      }
    }
    // Compare with direct existing engine results for the same values.
    const { runLifSimulation, summarizeLifResult, DEFAULT_LIF_PARAMETERS, DEFAULT_LIF_SETTINGS } = await import('@/engine/neurons/lif');
    for (const point of record.points) {
      const direct = summarizeLifResult(
        runLifSimulation(
          { ...DEFAULT_LIF_PARAMETERS, currentAmplitude: point.parameterValue },
          DEFAULT_LIF_SETTINGS,
          { seed: 0 },
        ),
      );
      expect(point.metrics.spikeCount).toBe(direct.spikeCount);
      expect(point.metrics.firingRateHz).toBe(direct.firingRateHz);
      expect(point.metrics.meanInterspikeIntervalMs).toBe(direct.meanInterspikeIntervalMs);
      expect(point.metrics.finalVoltageMv).toBe(direct.finalVoltageMv);
      expect(point.summary?.spikeCount).toBe(direct.spikeCount);
    }
    // Sensitivity intervals and method fields.
    const rate = record.sensitivity.find((item) => item.metricId === 'firingRateHz')!;
    expect(rate.segments).toHaveLength(2);
    expect(rate.segments[0]!.deltaParameter).toBe(2);
    expect(rate.segments[0]!.absoluteSensitivity).toBe(
      (record.points[1]!.metrics.firingRateHz! - record.points[0]!.metrics.firingRateHz!) / 2,
    );
    expect(rate.segments[0]!.direction).not.toBe('not available');
    for (const segment of rate.segments) {
      if (segment.metricFrom !== 0 && segment.parameterFrom !== 0) {
        expect(segment.normalizedSensitivity).toBeCloseTo(
          segment.absoluteSensitivity! * (segment.parameterFrom / segment.metricFrom!),
          10,
        );
      } else {
        expect(segment.normalizedSensitivity).toBeNull();
      }
    }
    expect(rate.note).toMatch(/not causal/i);
    // LIF sweep deterministic and repeatable on the same runtime.
    const repeat = await executeSweep(config, { now: fixedNow() });
    expect(repeat.points.map((point) => point.summary)).toEqual(record.points.map((point) => point.summary));
  });

  it('records real per-point compute time measured after executeExperiment completes', async () => {
    const ticks = [1000, 1000, 1007.25, 1010, 1014.5, 1030];
    let cursor = 0;
    const clock = () => {
      const value = ticks[cursor];
      cursor += 1;
      if (value === undefined) throw new Error('Unexpected clock call');
      return value;
    };
    const record = await executeSweep(lifConfig({ min: 1, max: 5, pointCount: 2 }), {
      now: fixedNow(),
      clock,
    });
    expect(record.points.map((point) => point.execution?.computeTimeMs)).toEqual([7.25, 4.5]);
    expect(record.execution.computeTimeMs).toBe(30);
    expect(cursor).toBe(ticks.length);
    expect(record.points.every((point) => point.status === 'completed')).toBe(true);
  });

  it('supports seeded sweeps, explicit fixed/increment seed policies, and null normalization at zero reference', async () => {
    const hopfield: SweepConfig = {
      title: 'Hopfield noise sweep',
      researchQuestion: 'How does cue noise affect retrieval?',
      modelId: 'memora-hopfield',
      parameterKey: 'noiseProbability',
      min: 0,
      max: 0.4,
      pointCount: 3,
      seedPolicy: { mode: 'fixed', baseSeed: 3 },
    };
    const fixedA = await executeSweep(hopfield, { now: fixedNow() });
    const fixedB = await executeSweep(hopfield, { now: fixedNow() });
    expect(fixedA.points.map((point) => point.summary)).toEqual(fixedB.points.map((point) => point.summary));
    expect(fixedA.points.map((point) => point.seedApplied)).toEqual([3, 3, 3]);
    // At the first point noiseProbability = 0, so no randomness is consumed and no seed is reported as used.
    expect(fixedA.points[0]!.randomness).toBe('deterministic');
    expect(fixedA.points[0]!.seedUsed).toBeNull();
    expect(fixedA.points[1]!.randomness).toBe('seeded');
    expect(fixedA.points[1]!.seedUsed).toBe(3);
    expect(fixedA.seedParameterKey).toBe('seed');

    const increment = await executeSweep(
      { ...hopfield, seedPolicy: { mode: 'increment', baseSeed: 3 } },
      { now: fixedNow() },
    );
    expect(increment.points.map((point) => point.seedApplied)).toEqual([3, 4, 5]);
    expect(increment.points.map((point) => point.seedUsed)).toEqual([null, 4, 5]);

    // Normalized sensitivity is null where the left parameter or metric reference is zero.
    const sensitivity = fixedA.sensitivity.find((item) => item.metricId === 'retrievalAccuracy')!;
    expect(sensitivity.segments[0]!.parameterFrom).toBe(0);
    expect(sensitivity.segments[0]!.normalizedSensitivity).toBeNull();
    expect(sensitivity.segments[0]!.note).toMatch(/zero/i);

    // Failed/missing points break sensitivity intervals instead of being imputed.
    const withFailed = fixedA.points.map((point, index) =>
      index === 1
        ? {
            ...point,
            status: 'failed' as const,
            summary: null,
            execution: null,
            error: 'synthetic test failure',
            randomness: null,
            seedUsed: null,
            metrics: Object.fromEntries(Object.keys(point.metrics).map((key) => [key, null])),
          }
        : point,
    );
    const failedSensitivity = computeSweepSensitivity(withFailed, fixedA.metrics);
    for (const item of failedSensitivity) {
      expect(item.segments.every((segment) => segment.absoluteSensitivity === null)).toBe(true);
      expect(item.failedPointCount).toBe(1);
    }
  });

  it('executes a real two-point sweep for all ten models and extracts finite or explicit-null metrics', async () => {
    for (const adapter of listRunnableModels()) {
      const metadata = listSweepMetadataForModel(adapter.modelId)[0]!;
      const seed = adapter.seed.mode === 'parameter';
      const baseSeed = seed ? (adapter.defaults[adapter.seed.parameterKey as string] as number) : 0;
      const config: SweepConfig = {
        title: `${adapter.modelId} probe`,
        researchQuestion: '',
        modelId: adapter.modelId,
        parameterKey: metadata.parameterKey,
        min: metadata.min,
        max: metadata.max,
        pointCount: 2,
        seedPolicy: { mode: 'fixed', baseSeed },
      };
      const record = await executeSweep(config, { now: fixedNow() });
      expect(record.points, adapter.modelId).toHaveLength(2);
      expect(record.points.every((point) => point.status === 'completed'), adapter.modelId).toBe(true);
      for (const point of record.points) {
        expect(point.summary, `${adapter.modelId} point ${point.index}`).not.toBeNull();
        expect(adapter.validateSummary(point.summary), `${adapter.modelId} summary`).toBe(true);
        for (const definition of metadata.metrics) {
          const value = point.metrics[definition.id];
          expect(value === null || (typeof value === 'number' && Number.isFinite(value))).toBe(true);
          expect(value).toBe(extractSweepMetric(definition, point.summary));
        }
      }
      expect(validateSweepRecord(record).record, adapter.modelId).not.toBeNull();
    }
  }, 30000);
});

describe('sweep JSON export/import and storage integrity', () => {
  it('round-trips a versioned export without executing and rejects tampered data', async () => {
    const record = await executeSweep(lifConfig(), { now: fixedNow() });
    const exported = exportSweepJson(record, '2026-12-29T13:00:00.000Z');
    const envelope = JSON.parse(exported);
    expect(envelope.format).toBe(SWEEP_EXPORT_FORMAT);
    expect(envelope.exportSchemaVersion).toBe(1);
    expect(envelope.exportedAt).toBe('2026-12-29T13:00:00.000Z');
    expect(envelope.application).toEqual({ name: 'NEUROVERSE', version: APP_VERSION });
    expect(envelope.engineSpecVersion).toBe(ENGINE_SPEC_VERSION);
    expect(envelope.sweep.modelId).toBe('neurogenesis-lif');
    expect(envelope.sweep.points).toHaveLength(3);

    const imported = parseSweepImport(exported, '2026-12-29T14:00:00.000Z');
    expect(imported.ok).toBe(true);
    expect(imported.errors).toEqual([]);
    expect(imported.record?.origin).toBe('imported');
    expect(imported.record?.importedAt).toBe('2026-12-29T14:00:00.000Z');
    expect(imported.record?.points.map((point) => point.summary)).toEqual(record.points.map((point) => point.summary));
    expect(imported.record?.sensitivity).toEqual(record.sensitivity);
    expect(imported.warnings.join(' ')).toMatch(/executed automatically/i);
    expect(localStorage.getItem(SWEEP_LIBRARY_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(EXPERIMENT_LIBRARY_STORAGE_KEY)).toBeNull();

    const mutate = (fn: (draft: any) => void): string => {
      const draft = JSON.parse(exported);
      fn(draft);
      return JSON.stringify(draft);
    };
    const cases: { name: string; text: string; pattern: RegExp }[] = [
      { name: 'empty', text: '', pattern: /empty/i },
      { name: 'bad JSON', text: '{bad', pattern: /not valid JSON/i },
      { name: 'wrong format', text: mutate((draft) => { draft.format = 'other'; }), pattern: /Not a NEUROVERSE sweep export/i },
      { name: 'wrong export schema', text: mutate((draft) => { draft.exportSchemaVersion = 2; }), pattern: /Unsupported sweep export schema version/i },
      { name: 'missing title', text: mutate((draft) => { delete draft.sweep.title; }), pattern: /Missing required field.*title/i },
      { name: 'bad parameter key', text: mutate((draft) => { draft.sweep.sweepParameter.key = 'seed'; }), pattern: /not in the approved sweep allowlist/i },
      { name: 'unsupported version', text: mutate((draft) => { draft.sweep.modelVersion = '9.9.9'; }), pattern: /installs v1\.0\.0/i },
      { name: 'changed point value', text: mutate((draft) => { draft.sweep.points[1].parameterValue = 9; }), pattern: /does not match parameterValues/i },
      { name: 'changed non-swept param', text: mutate((draft) => { draft.sweep.points[0].parameters.threshold = -30; }), pattern: /changes non-swept parameter "threshold"/i },
      { name: 'tampered summary', text: mutate((draft) => { draft.sweep.points[0].summary.spikeCount = 999; }), pattern: /does not match the current model schema|disagrees with the actual stored summary/i },
      { name: 'tampered metric', text: mutate((draft) => { draft.sweep.points[0].metrics.spikeCount = 999; }), pattern: /disagrees with the actual stored summary/i },
      { name: 'bad fixed config', text: mutate((draft) => { draft.sweep.fixedParameters.threshold = -100; }), pattern: /Stored fixed configuration is invalid/i },
      { name: 'missing points', text: mutate((draft) => { draft.sweep.points = []; }), pattern: /points must be a non-empty list/i },
      { name: 'deterministic seed applied', text: mutate((draft) => { draft.sweep.points[0].seedApplied = 7; }), pattern: /seedApplied must be 0/i },
      { name: 'fake seeded point', text: mutate((draft) => { draft.sweep.points[0].randomness = 'seeded'; draft.sweep.points[0].seedUsed = 0; }), pattern: /randomness disagrees with the stored summary/i },
      { name: 'deterministic point with seed used', text: mutate((draft) => { draft.sweep.points[0].seedUsed = 3; }), pattern: /deterministic point must have seedUsed = null/i },
      { name: 'tampered initial condition', text: mutate((draft) => { draft.sweep.points[0].initialCondition = 9999; }), pattern: /initialCondition does not match/i },
      { name: 'invalid point configuration', text: mutate((draft) => { draft.sweep.points[0].parameters.threshold = -500; draft.sweep.points[0].initialCondition = 0; }), pattern: /configuration is invalid|initialCondition does not match/i },
    ];
    for (const testCase of cases) {
      const result = parseSweepImport(testCase.text);
      expect(result.ok, testCase.name).toBe(false);
      expect(result.record, testCase.name).toBeUndefined();
      expect(result.errors.join(' '), testCase.name).toMatch(testCase.pattern);
    }
  });

  it('rejects imported sweeps whose seeds or point configurations do not follow the declared policy', async () => {
    const record = await executeSweep(
      {
        title: 'Hopfield noise sweep',
        researchQuestion: 'How does cue noise affect retrieval?',
        modelId: 'memora-hopfield',
        parameterKey: 'noiseProbability',
        min: 0,
        max: 0.4,
        pointCount: 3,
        seedPolicy: { mode: 'fixed', baseSeed: 3 },
      },
      { now: fixedNow() },
    );
    const exported = exportSweepJson(record, '2026-12-29T13:00:00.000Z');
    expect(parseSweepImport(exported).ok).toBe(true);
    const mutate = (fn: (draft: any) => void): string => {
      const draft = JSON.parse(exported);
      fn(draft);
      return JSON.stringify(draft);
    };

    const wrongPolicy = mutate((draft) => {
      draft.sweep.seedPolicy.baseSeed = 4;
    });
    const wrongPolicyResult = parseSweepImport(wrongPolicy);
    expect(wrongPolicyResult.ok).toBe(false);
    expect(wrongPolicyResult.errors.join(' ')).toMatch(/seedApplied does not follow the declared seed policy/i);

    const wrongPointSeed = mutate((draft) => {
      const point = draft.sweep.points[1];
      point.seedApplied = 9;
      point.seedUsed = 9;
      point.parameters.seed = 9;
    });
    const wrongPointSeedResult = parseSweepImport(wrongPointSeed);
    expect(wrongPointSeedResult.ok).toBe(false);
    expect(wrongPointSeedResult.errors.join(' ')).toMatch(/seedApplied does not follow the declared seed policy/i);

    const wrongSeedUsed = mutate((draft) => {
      draft.sweep.points[1].seedUsed = 8;
    });
    const wrongSeedUsedResult = parseSweepImport(wrongSeedUsed);
    expect(wrongSeedUsedResult.ok).toBe(false);
    expect(wrongSeedUsedResult.errors.join(' ')).toMatch(/seedUsed must equal seedApplied/i);

    const failedWithSeededPoint = mutate((draft) => {
      draft.sweep.points[1].status = 'failed';
      draft.sweep.points[1].summary = null;
      draft.sweep.points[1].execution = null;
      draft.sweep.points[1].metrics = { cueBitErrors: null, bitErrorsAfter: null, retrievalAccuracy: null, energyFinal: null };
    });
    const failedWithSeededPointResult = parseSweepImport(failedWithSeededPoint);
    expect(failedWithSeededPointResult.ok).toBe(false);
    expect(failedWithSeededPointResult.errors.join(' ')).toMatch(/failed point must have randomness = null/i);
    expect(failedWithSeededPointResult.errors.join(' ')).toMatch(/failed point must have seedUsed = null/i);
  });

  it('sanitizes stored sweeps, caps at 24, deduplicates IDs, and uses a separate versioned store', async () => {
    const first = await executeSweep(lifConfig({ title: 'First sweep' }), { now: fixedNow() });
    const records: SweepRecord[] = Array.from({ length: MAX_SAVED_SWEEPS + 1 }, (_, index) => ({
      ...first,
      id: `sweep-cap-${index}`,
      title: `Sweep ${index}`,
    }));
    const sanitized = sanitizeStoredSweeps([records[0], { ...records[0], title: 'Duplicate ID' }, 'bad', null, ...records.slice(1)]);
    expect(sanitized).toHaveLength(MAX_SAVED_SWEEPS);
    expect(sanitized[0]!.id).toBe('sweep-cap-0');
    expect(sanitized[0]!.title).toBe('Sweep 0');

    const store = useSweepLibraryStore.getState();
    for (let index = 0; index < MAX_SAVED_SWEEPS; index += 1) {
      expect(store.addSweep(records[index]!).ok).toBe(true);
    }
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(24);
    const full = store.addSweep(records[MAX_SAVED_SWEEPS]!);
    expect(full.ok).toBe(false);
    expect(full.message).toMatch(/sweep library is full \(24 sweeps\)/i);
    expect(store.addSweep(records[0]!).message).toMatch(/already in the sweep library/i);
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(EXPERIMENT_LIBRARY_STORAGE_KEY)).toBeNull();
    const persisted = JSON.parse(localStorage.getItem(SWEEP_LIBRARY_STORAGE_KEY) ?? '{}');
    expect(persisted.version).toBe(SWEEP_LIBRARY_SCHEMA_VERSION);
    expect(persisted.state.sweeps).toHaveLength(24);

    useSweepLibraryStore.getState().removeSweep('sweep-cap-0');
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(23);
    useSweepLibraryStore.getState().addSweep(records[MAX_SAVED_SWEEPS]!);
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(24);
    useSweepLibraryStore.getState().clearSweeps();
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(0);
    // Tampered records are dropped from stored data.
    expect(sanitizeStoredSweeps([{ ...first, title: '' }, first]).map((item) => item.id)).toEqual([first.id]);
  });
});
