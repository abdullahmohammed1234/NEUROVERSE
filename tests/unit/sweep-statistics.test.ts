import { describe, expect, it } from 'vitest';
import { getExperimentAdapter } from '@/experiments/catalog';
import {
  MAX_SWEEP_REPLICATES,
  computeMetricSummary,
  computeSweepSensitivity,
  defaultSweepConfig,
  effectiveReplicateCount,
  executeSweep,
  exportSweepJson,
  firstValidationError,
  parseSweepImport,
  rankSweepSensitivity,
  replicateSeedForPoint,
  sweepInterpretation,
  validateSweepConfig,
  type SweepConfig,
  type SweepSeedPolicy,
} from '@/experiments/sweep';

const STOCHASTIC_MODEL = 'neurosynth-artificial-network';

function stochasticConfig(overrides: Partial<SweepConfig> = {}): SweepConfig {
  return {
    title: 'Learning-rate multi-seed sweep',
    researchQuestion: 'How does learning rate change the implemented model outputs across three seeds?',
    modelId: STOCHASTIC_MODEL,
    parameterKey: 'learningRate',
    min: 0.2,
    max: 0.6,
    pointCount: 2,
    seedPolicy: { mode: 'fixed', baseSeed: 5, replicateCount: 3 },
    ...overrides,
  };
}

describe('Parameter Lab multi-seed statistics', () => {
  it('derives replicate seeds deterministically and preserves single-seed behaviour', () => {
    const adapter = getExperimentAdapter(STOCHASTIC_MODEL)!;
    const fixed: SweepSeedPolicy = { mode: 'fixed', baseSeed: 10, replicateCount: 3 };
    expect(replicateSeedForPoint(fixed, 0, 0, adapter)).toBe(10);
    expect(replicateSeedForPoint(fixed, 0, 2, adapter)).toBe(12);
    expect(replicateSeedForPoint(fixed, 4, 1, adapter)).toBe(11);
    const increment: SweepSeedPolicy = { mode: 'increment', baseSeed: 10, replicateCount: 3 };
    expect(replicateSeedForPoint(increment, 0, 0, adapter)).toBe(10);
    expect(replicateSeedForPoint(increment, 0, 2, adapter)).toBe(12);
    expect(replicateSeedForPoint(increment, 1, 0, adapter)).toBe(13);
    expect(replicateSeedForPoint(increment, 2, 2, adapter)).toBe(18);
    // Single-seed behaviour is unchanged.
    expect(replicateSeedForPoint({ mode: 'increment', baseSeed: 10 }, 2, 0, adapter)).toBe(12);
    expect(replicateSeedForPoint({ mode: 'fixed', baseSeed: 10 }, 2, 0, adapter)).toBe(10);
    expect(effectiveReplicateCount({ replicateCount: 4 }, adapter)).toBe(4);
    expect(effectiveReplicateCount(undefined, adapter)).toBe(1);

    const deterministic = getExperimentAdapter('neuropath-basal-ganglia')!;
    expect(replicateSeedForPoint(increment, 3, 2, deterministic)).toBe(0);
    expect(effectiveReplicateCount({ replicateCount: 5 }, deterministic)).toBe(1);
  });

  it('computes mean, sample SD, median, min, max, count and a labelled 95% t-interval', () => {
    const summary = computeMetricSummary('m', [1, 2, 3]);
    expect(summary.n).toBe(3);
    expect(summary.mean).toBeCloseTo(2, 12);
    expect(summary.sampleStandardDeviation).toBeCloseTo(1, 12);
    expect(summary.standardError).toBeCloseTo(1 / Math.sqrt(3), 12);
    expect(summary.median).toBe(2);
    expect(summary.min).toBe(1);
    expect(summary.max).toBe(3);
    expect(summary.interval?.method).toBe('t-interval');
    expect(summary.interval?.confidenceLevel).toBe(0.95);
    expect(summary.interval?.df).toBe(2);
    expect(summary.interval?.lower).toBeCloseTo(2 - 4.303 / Math.sqrt(3), 10);
    expect(summary.interval?.upper).toBeCloseTo(2 + 4.303 / Math.sqrt(3), 10);
    expect(summary.interval?.note).toMatch(/not a biological/i);

    // Even count median averages the middle two values; missing values are excluded.
    const even = computeMetricSummary('m', [4, null, 1, 3, Number.NaN, 2]);
    expect(even.n).toBe(4);
    expect(even.median).toBeCloseTo(2.5, 12);
    expect(even.mean).toBeCloseTo(2.5, 12);

    // n = 1 and n = 0.
    const single = computeMetricSummary('m', [7]);
    expect(single.n).toBe(1);
    expect(single.mean).toBe(7);
    expect(single.sampleStandardDeviation).toBeNull();
    expect(single.standardError).toBeNull();
    expect(single.interval).toBeNull();
    const none = computeMetricSummary('m', [null, Number.NaN]);
    expect(none.n).toBe(0);
    expect(none.mean).toBeNull();
    expect(none.interval).toBeNull();

    // Zero variance collapses the interval to the mean without division by zero.
    const zero = computeMetricSummary('m', [2, 2, 2]);
    expect(zero.sampleStandardDeviation).toBe(0);
    expect(zero.standardError).toBe(0);
    expect(zero.interval?.lower).toBe(2);
    expect(zero.interval?.upper).toBe(2);
    expect(zero.note).toMatch(/zero observed variance/i);
  });

  it('validates replicate counts, deterministic-model policy, replicate limits and seed overflow', () => {
    expect(validateSweepConfig(stochasticConfig()).valid).toBe(true);
    expect(validateSweepConfig(stochasticConfig({ seedPolicy: { mode: 'fixed', baseSeed: 5, replicateCount: 0 } })).valid).toBe(false);
    expect(
      validateSweepConfig(stochasticConfig({ seedPolicy: { mode: 'fixed', baseSeed: 5, replicateCount: MAX_SWEEP_REPLICATES + 1 } })).valid,
    ).toBe(false);
    expect(
      validateSweepConfig(stochasticConfig({ seedPolicy: { mode: 'fixed', baseSeed: 5, replicateCount: 2.5 } })).valid,
    ).toBe(false);
    // Seed overflow across points and replicates.
    const overflow = validateSweepConfig(
      stochasticConfig({
        pointCount: 3,
        seedPolicy: { mode: 'increment', baseSeed: 4294967294, replicateCount: 2 },
      }),
    );
    expect(overflow.valid).toBe(false);

    // Deterministic model: replicateCount > 1 must be rejected.
    const deterministicConfig = defaultSweepConfig('neuropath-basal-ganglia', 'corticalInput');
    expect(validateSweepConfig(deterministicConfig).valid).toBe(true);
    const repeatedDeterministic: SweepConfig = {
      ...deterministicConfig,
      seedPolicy: { mode: 'fixed', baseSeed: 0, replicateCount: 2 },
    };
    const check = validateSweepConfig(repeatedDeterministic);
    expect(check.valid).toBe(false);
    expect(firstValidationError(check)).toMatch(/deterministic/i);
  });

  it('executes multi-seed points with deterministic seeds, aggregates, and strict import validation', async () => {
    const config = stochasticConfig();
    const record = await executeSweep(config);
    expect(record.points).toHaveLength(2);
    expect(record.seedPolicy.replicateCount).toBe(3);
    expect(record.seedParameterKey).toBe('initSeed');

    record.points.forEach((point, index) => {
      expect(point.status).toBe('completed');
      expect(point.replicates).toHaveLength(3);
      expect(point.replicates!.map((rep) => rep.seedApplied)).toEqual([5, 6, 7]);
      expect(point.replicates!.every((rep) => rep.seedUsed === rep.seedApplied)).toBe(true);
      expect(point.seedApplied).toBe(5);
      expect(point.seedUsed).toBe(5);
      expect(point.parameters.initSeed).toBe(5);
      expect(point.error).toBeNull();
      const stats = point.statistics!;
      for (const metric of record.metrics) {
        const entry = stats[metric.id]!;
        expect(entry.n).toBe(3);
        const replicateValues = point.replicates!.map((rep) => rep.metrics[metric.id] as number);
        const expectedMean = replicateValues.reduce((sum, value) => sum + value, 0) / 3;
        expect(entry.mean).toBeCloseTo(expectedMean, 10);
        expect(point.metrics[metric.id]).toBeCloseTo(expectedMean, 10);
        expect(entry.interval?.df).toBe(2);
      }
      // Point summary and execution come from the replicates.
      expect(point.summary).toEqual(point.replicates![0]!.summary);
      expect(point.execution?.stepCount).toBe(
        point.replicates!.reduce((sum, rep) => sum + (rep.execution?.stepCount ?? 0), 0),
      );
      expect(index).toBeLessThan(2);
    });

    // Deterministic repeats of the same sweep yield identical numeric results.
    const repeated = await executeSweep(config);
    expect(repeated.points.map((point) => point.metrics)).toEqual(record.points.map((point) => point.metrics));

    // Export/import round-trip keeps replicates and statistics.
    const json = exportSweepJson(record, '2026-01-01T00:00:00.000Z');
    const imported = parseSweepImport(json, '2026-01-01T01:00:00.000Z');
    expect(imported.ok).toBe(true);
    expect(imported.record?.seedPolicy.replicateCount).toBe(3);
    expect(imported.record?.points[0]!.replicates).toHaveLength(3);
    expect(imported.record?.points[0]!.statistics).toEqual(record.points[0]!.statistics);

    // Tampering with statistics, replicate seed or dropping replicates is rejected.
    const tamperedStats = JSON.parse(json) as { sweep: { points: { statistics: Record<string, { mean: number }> }[] } };
    tamperedStats.sweep.points[0]!.statistics[record.metrics[0]!.id]!.mean += 100;
    expect(parseSweepImport(JSON.stringify(tamperedStats)).ok).toBe(false);

    const tamperedSeed = JSON.parse(json) as { sweep: { points: { replicates: { seedApplied: number }[] }[] } };
    tamperedSeed.sweep.points[0]!.replicates[1]!.seedApplied = 999;
    expect(parseSweepImport(JSON.stringify(tamperedSeed)).ok).toBe(false);

    const missingReplicates = JSON.parse(json) as { sweep: { points: { replicates?: unknown }[] } };
    delete missingReplicates.sweep.points[0]!.replicates;
    expect(parseSweepImport(JSON.stringify(missingReplicates)).ok).toBe(false);

    // Replicates injected into a single-seed sweep are rejected.
    const single = await executeSweep({
      ...config,
      seedPolicy: { mode: 'fixed', baseSeed: 5 },
    });
    expect(single.points[0]!.replicates).toBeUndefined();
    const singleJson = exportSweepJson(single);
    const injected = JSON.parse(singleJson) as { sweep: { points: Record<string, unknown>[] } };
    injected.sweep.points[0]!.replicates = record.points[0]!.replicates;
    expect(parseSweepImport(JSON.stringify(injected)).ok).toBe(false);
  });

  it('ranks normalized sensitivity and gives cautious interpretation notes', async () => {
    const record = await executeSweep({
      title: 'Narrow stochastic sweep',
      researchQuestion: 'Narrow-range check.',
      modelId: STOCHASTIC_MODEL,
      parameterKey: 'learningRate',
      min: 0.24,
      max: 0.28,
      pointCount: 2,
      seedPolicy: { mode: 'fixed', baseSeed: 3, replicateCount: 2 },
    });
    const ranking = rankSweepSensitivity(record.sensitivity);
    expect(ranking).toHaveLength(record.metrics.length);
    expect(ranking.map((entry) => entry.rank)).toEqual(ranking.map((_, index) => index + 1));
    const withNorm = ranking.filter((entry) => entry.meanAbsoluteNormalizedSensitivity !== null);
    for (let index = 0; index < withNorm.length - 1; index += 1) {
      expect(withNorm[index]!.meanAbsoluteNormalizedSensitivity!).toBeGreaterThanOrEqual(
        withNorm[index + 1]!.meanAbsoluteNormalizedSensitivity!,
      );
    }
    // Missing-data ranking: a metric with only undefined normalized sensitivity goes last with a note.
    const sensitivity = computeSweepSensitivity(
      [
        {
          index: 0,
          parameterValue: 0,
          seedApplied: 0,
          seedUsed: null,
          randomness: null,
          status: 'failed',
          error: 'failed',
          parameters: {},
          settings: { dt: 1, duration: 100, unit: 'ms' },
          initialCondition: null,
          metrics: { a: null },
          summary: null,
          execution: null,
        },
        {
          index: 1,
          parameterValue: 1,
          seedApplied: 0,
          seedUsed: null,
          randomness: null,
          status: 'failed',
          error: 'failed',
          parameters: {},
          settings: { dt: 1, duration: 100, unit: 'ms' },
          initialCondition: null,
          metrics: { a: null },
          summary: null,
          execution: null,
        },
      ],
      [{ id: 'a', label: 'Metric A', unit: 'a.u.', description: '', summaryKey: 'a' }],
    );
    const missingRanking = rankSweepSensitivity(sensitivity);
    expect(missingRanking[0]!.meanAbsoluteNormalizedSensitivity).toBeNull();
    expect(missingRanking[0]!.note).toMatch(/ranked last/i);

    const interpretation = sweepInterpretation(record).join('\n');
    expect(interpretation).toMatch(/three|3/);
    expect(interpretation).toMatch(/2 seed replicates per point|very few runs/i);
    expect(interpretation).toMatch(/narrow range/i);
    expect(interpretation).toMatch(/Only 2 parameter values/i);
    expect(interpretation).toMatch(/one-parameter sweep cannot estimate interactions/i);
    expect(interpretation).toMatch(/not causal biological/i);

    // Deterministic sweeps state that repeats are not independent samples.
    const deterministicConfig = defaultSweepConfig('neuropath-basal-ganglia', 'corticalInput');
    const deterministic = await executeSweep(deterministicConfig);
    const deterministicText = sweepInterpretation(deterministic).join('\n');
    expect(deterministicText).toMatch(/deterministic/i);
    expect(deterministicText).toMatch(/not treated as independent samples/i);
  });
});
