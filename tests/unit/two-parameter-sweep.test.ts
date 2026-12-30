import { describe, expect, it } from 'vitest';
import {
  TWO_PARAMETER_SWEEP_EXPORT_FORMAT,
  computeTwoParameterSensitivity,
  defaultTwoParameterSweepConfig,
  executeTwoParameterSweep,
  exportTwoParameterSweepJson,
  parseTwoParameterSweepImport,
  twoParameterSweepInterpretation,
  validateTwoParameterSweepConfig,
  type TwoParameterCell,
  type TwoParameterSweepConfig,
} from '@/experiments/twoParameterSweep';
import { getSweepMetadata } from '@/experiments/sweep';

function deterministicGrid(overrides: Partial<TwoParameterSweepConfig> = {}): TwoParameterSweepConfig {
  return {
    title: 'Basal ganglia 2-D grid',
    researchQuestion: 'How do cortical input and dopamine modulation jointly shape the implemented outputs?',
    modelId: 'neuropath-basal-ganglia',
    parameterKeyX: 'corticalInput',
    parameterKeyY: 'dopamineModulation',
    minX: 0.5,
    maxX: 1.5,
    pointCountX: 3,
    minY: 0.5,
    maxY: 1.5,
    pointCountY: 3,
    seedPolicy: { mode: 'fixed', baseSeed: 0 },
    ...overrides,
  };
}

describe('Parameter Lab two-parameter grid sweeps', () => {
  it('builds a valid default grid and rejects invalid axis, size, range and replicate settings', () => {
    const defaults = defaultTwoParameterSweepConfig('neuropath-basal-ganglia');
    expect(defaults.pointCountX * defaults.pointCountY).toBeLessThanOrEqual(25);
    expect(validateTwoParameterSweepConfig(defaults).valid).toBe(true);

    expect(
      validateTwoParameterSweepConfig(deterministicGrid({ parameterKeyY: 'corticalInput' })).valid,
    ).toBe(false);
    expect(
      validateTwoParameterSweepConfig(deterministicGrid({ pointCountX: 6, pointCountY: 5 })).valid,
    ).toBe(false);
    expect(
      validateTwoParameterSweepConfig(deterministicGrid({ pointCountX: 1 })).valid,
    ).toBe(false);
    expect(
      validateTwoParameterSweepConfig(deterministicGrid({ minX: 2.5, maxX: 3 })).valid,
    ).toBe(false);
    expect(
      validateTwoParameterSweepConfig(deterministicGrid({ minY: 1, maxY: 0.5 })).valid,
    ).toBe(false);
    // Deterministic model: replicateCount > 1 is rejected.
    expect(
      validateTwoParameterSweepConfig(
        deterministicGrid({ seedPolicy: { mode: 'fixed', baseSeed: 0, replicateCount: 2 } }),
      ).valid,
    ).toBe(false);
    // Seed overflow.
    const seeded = defaultTwoParameterSweepConfig('neurosynth-artificial-network', 'learningRate', 'epochs');
    expect(validateTwoParameterSweepConfig(seeded).valid).toBe(true);
    expect(
      validateTwoParameterSweepConfig({
        ...seeded,
        seedPolicy: { mode: 'increment', baseSeed: 4294967290, replicateCount: 2 },
      }).valid,
    ).toBe(false);
  });

  it('executes a deterministic grid, computes marginals and additive residuals, and round-trips', async () => {
    const record = await executeTwoParameterSweep({
      ...deterministicGrid({ pointCountX: 3, pointCountY: 2, minY: 0.5, maxY: 1.5 }),
    });
    expect(record.cells).toHaveLength(6);
    expect(record.xValues).toEqual([0.5, 1, 1.5]);
    expect(record.yValues).toEqual([0.5, 1.5]);
    expect(record.cells.every((cell) => cell.status === 'completed')).toBe(true);
    expect(record.cells.every((cell) => cell.randomness === 'deterministic' && cell.seedUsed === null)).toBe(true);
    expect(record.cells[0]!.parameters.corticalInput).toBe(0.5);
    expect(record.cells[0]!.parameters.dopamineModulation).toBe(0.5);
    expect(record.cells[3]!.xIndex).toBe(1);
    expect(record.cells[3]!.yIndex).toBe(1);
    expect(record.cells[3]!.xValue).toBe(1);
    expect(record.cells[3]!.yValue).toBe(1.5);
    expect(record.sensitivity).toHaveLength(record.metrics.length);
    for (const entry of record.sensitivity) {
      expect(entry.xMarginal).toHaveLength(3);
      expect(entry.yMarginal).toHaveLength(2);
      expect(entry.completeGrid).toBe(true);
      expect(entry.maxAbsInteractionResidual).not.toBeNull();
      expect(entry.maxAbsInteractionResidual!).toBeGreaterThanOrEqual(0);
      expect(entry.dominantParameter).not.toBe('not available');
    }

    const json = exportTwoParameterSweepJson(record, '2026-01-01T00:00:00.000Z');
    const parsedEnvelope = JSON.parse(json) as Record<string, unknown>;
    expect(parsedEnvelope.format).toBe(TWO_PARAMETER_SWEEP_EXPORT_FORMAT);
    const imported = parseTwoParameterSweepImport(json, '2026-01-01T01:00:00.000Z');
    expect(imported.ok).toBe(true);
    expect(imported.record?.origin).toBe('imported');
    expect(imported.record?.cells).toHaveLength(6);
    expect(imported.record?.xValues).toEqual(record.xValues);
    expect(imported.record?.sensitivity).toEqual(record.sensitivity);
    expect(imported.warnings.length).toBeGreaterThan(0);

    // Tampering: cell value, missing cell, wrong format, bad metadata.
    expect(parseTwoParameterSweepImport('{oops').ok).toBe(false);
    expect(parseTwoParameterSweepImport(JSON.stringify({ ...parsedEnvelope, format: 'other' })).ok).toBe(false);
    const wrongVersion = { ...parsedEnvelope, exportSchemaVersion: 2 };
    expect(parseTwoParameterSweepImport(JSON.stringify(wrongVersion)).ok).toBe(false);
    const tampered = JSON.parse(json) as { twoParameterSweep: { cells: { xValue: number }[] } };
    tampered.twoParameterSweep.cells[0]!.xValue = 99;
    expect(parseTwoParameterSweepImport(JSON.stringify(tampered)).ok).toBe(false);
    const dropped = JSON.parse(json) as { twoParameterSweep: { cells: unknown[] } };
    dropped.twoParameterSweep.cells.pop();
    expect(parseTwoParameterSweepImport(JSON.stringify(dropped)).ok).toBe(false);
    const tamperedSensitivity = JSON.parse(json) as { twoParameterSweep: { sensitivity: unknown } };
    tamperedSensitivity.twoParameterSweep.sensitivity = 'broken';
    expect(parseTwoParameterSweepImport(JSON.stringify(tamperedSensitivity)).ok).toBe(false);
  });

  it('supports multi-seed cells and validates replicate statistics on import', async () => {
    const base = defaultTwoParameterSweepConfig('neurosynth-artificial-network', 'learningRate', 'epochs');
    const config: TwoParameterSweepConfig = {
      ...base,
      minX: 0.2,
      maxX: 0.4,
      pointCountX: 2,
      minY: 100,
      maxY: 200,
      pointCountY: 2,
      seedPolicy: { mode: 'fixed', baseSeed: 5, replicateCount: 2 },
    };
    expect(validateTwoParameterSweepConfig(config).valid).toBe(true);
    const record = await executeTwoParameterSweep(config);
    expect(record.cells).toHaveLength(4);
    expect(record.seedParameterKey).toBe('initSeed');
    for (const cell of record.cells) {
      expect(cell.status).toBe('completed');
      expect(cell.replicates).toHaveLength(2);
      expect(cell.replicates!.map((rep) => rep.seedApplied)).toEqual([5, 6]);
      for (const metric of record.metrics) {
        const stats = cell.statistics![metric.id]!;
        expect(stats.n).toBe(2);
        expect(stats.interval?.df).toBe(1);
        expect(stats.interval?.method).toBe('t-interval');
      }
    }
    const json = exportTwoParameterSweepJson(record);
    const imported = parseTwoParameterSweepImport(json);
    expect(imported.ok).toBe(true);
    expect(imported.record?.cells[0]!.replicates).toHaveLength(2);
    expect(imported.record?.cells[0]!.statistics).toEqual(record.cells[0]!.statistics);

    const tamperedStats = JSON.parse(json) as {
      twoParameterSweep: { cells: { statistics: Record<string, { mean: number }> }[] };
    };
    tamperedStats.twoParameterSweep.cells[0]!.statistics[record.metrics[0]!.id]!.mean += 50;
    expect(parseTwoParameterSweepImport(JSON.stringify(tamperedStats)).ok).toBe(false);
    const tamperedSeed = JSON.parse(json) as {
      twoParameterSweep: { cells: { replicates: { seedApplied: number }[] }[] };
    };
    tamperedSeed.twoParameterSweep.cells[0]!.replicates[1]!.seedApplied = 99;
    expect(parseTwoParameterSweepImport(JSON.stringify(tamperedSeed)).ok).toBe(false);

    const text = twoParameterSweepInterpretation(record).join('\n');
    expect(text).toMatch(/2 seed replicates per point|Each cell ran 2 independent seeds/i);
    expect(text).toMatch(/not causal, biological, or statistical interaction tests/i);
    expect(text).toMatch(/At least three points per axis/i);
  });

  it('handles missing cells without imputing values or estimating interactions', () => {
    const metadataX = getSweepMetadata('neuropath-basal-ganglia', 'corticalInput')!;
    const metadata = { id: 'outputFinal', label: 'Output', unit: 'a.u.', description: '', summaryKey: 'finalActivities', arrayIndex: 5 };
    const metrics = [metadata];
    const makeCell = (xIndex: number, yIndex: number, value: number | null, status: 'completed' | 'failed' = 'completed'): TwoParameterCell => ({
      cellIndex: xIndex * 2 + yIndex,
      xIndex,
      yIndex,
      xValue: xIndex,
      yValue: yIndex,
      seedApplied: 0,
      seedUsed: null,
      randomness: status === 'completed' ? 'deterministic' : null,
      status,
      error: status === 'failed' ? 'failed' : null,
      parameters: {},
      settings: { dt: 1, duration: 1000, unit: 'ms' },
      initialCondition: 0,
      metrics: { outputFinal: value },
      summary: null,
      execution: null,
    });
    const cells: TwoParameterCell[] = [
      makeCell(0, 0, 1),
      makeCell(0, 1, 3),
      makeCell(1, 0, 5),
      makeCell(1, 1, null, 'failed'),
    ];
    const sensitivity = computeTwoParameterSensitivity(cells, metrics, [0, 1], [0, 1]);
    const entry = sensitivity[0]!;
    expect(entry.completeGrid).toBe(false);
    expect(entry.missingCellCount).toBe(1);
    expect(entry.finiteCellCount).toBe(3);
    expect(entry.maxAbsInteractionResidual).toBeNull();
    // X=0 marginal mean of (1, 3) = 2; X=1 marginal mean of (5) = 5 (no imputation for the failed cell).
    expect(entry.xMarginal[0]!.n).toBe(2);
    expect(entry.xMarginal[0]!.mean).toBe(2);
    expect(entry.xMarginal[1]!.n).toBe(1);
    expect(entry.xMarginal[1]!.mean).toBe(5);
    expect(entry.xMainEffectRange).toBe(3);
    // Y=1 marginal has one finite value.
    expect(entry.yMarginal[1]!.n).toBe(1);
    expect(entry.yMarginal[1]!.mean).toBe(3);
    expect(entry.note).toMatch(/failed or missing/i);
    expect(metadataX.metrics.length).toBeGreaterThan(0);

    // All failed → no means, dominant parameter not available.
    const allFailed = computeTwoParameterSensitivity(
      [makeCell(0, 0, null, 'failed'), makeCell(0, 1, null, 'failed'), makeCell(1, 0, null, 'failed'), makeCell(1, 1, null, 'failed')],
      metrics,
      [0, 1],
      [0, 1],
    );
    expect(allFailed[0]!.xMainEffectRange).toBeNull();
    expect(allFailed[0]!.dominantParameter).toBe('not available');
  });
});
