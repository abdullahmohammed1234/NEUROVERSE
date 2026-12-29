import { beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import {
  buildParameterValues,
  createSweepId,
  executeSweep,
  getSweepMetadata,
  registerSweepIds,
  type SweepConfig,
  type SweepRecord,
} from '@/experiments/sweep';
import {
  createProtocolFromDraft,
  emptyProtocolDraft,
  exportProtocolJson,
  listProtocolModels,
  protocolToDraft,
  protocolToMarkdown,
  PROTOCOL_EXPORT_FORMAT,
  PROTOCOL_SCHEMA_VERSION,
  protocolToMarkdownFilename,
  validateProtocolDraft,
  type ProtocolDraft,
} from '@/experiments/protocol';
import { compareSweeps, formatSweepDelta } from '@/experiments/sweepCompare';
import {
  buildResearchReport,
  exportResearchReportJson,
  researchReportFilename,
  RESEARCH_REPORT_EXPORT_FORMAT,
  RESEARCH_REPORT_SCHEMA_VERSION,
} from '@/experiments/reportStudio';
import { executeExperiment, getExperimentAdapter, clonedDefaultParameters } from '@/experiments/catalog';
import type { ExperimentRecord } from '@/experiments/types';
import type { SimulationParameters } from '@/engine/core';
import { sanitizeStoredProtocols, useProtocolStore } from '@/stores/protocolStore';
import { PROTOCOL_STORAGE_KEY } from '@/experiments/protocol';

function validDraft(overrides: Partial<ProtocolDraft> = {}): ProtocolDraft {
  return {
    ...emptyProtocolDraft('neurogenesis-lif'),
    independentVariableKey: 'currentAmplitude',
    independentMin: 0,
    independentMax: 5,
    plannedValue: 2,
    title: 'LIF current amplitude protocol',
    researchQuestion: 'How does current amplitude change LIF spike count?',
    hypothesis: 'More injected current will increase spike count over the fixed duration.',
    dependentVariable: 'spikeCount',
    plannedAnalysis: 'Compare spike count across the planned range and report the direction of change.',
    ...overrides,
  };
}

function makeRecord(id: string, currentAmplitude: number, title = 'LIF record'): ExperimentRecord {
  const adapter = getExperimentAdapter('neurogenesis-lif')!;
  const parameters = { ...clonedDefaultParameters('neurogenesis-lif'), currentAmplitude } as SimulationParameters;
  return executeExperiment(
    {
      title,
      researchQuestion: 'How does current amplitude change spiking?',
      description: 'Unit-test record.',
      modelId: 'neurogenesis-lif',
      parameters,
      settings: adapter.defaultSettings(parameters),
      initialCondition: adapter.defaultInitialValue(parameters),
    },
    {
      id,
      createdAt: '2026-12-29T00:00:00.000Z',
      executedAt: '2026-12-29T00:00:00.000Z',
      computeTimeMs: 1,
      appVersion: APP_VERSION,
      origin: 'local',
    },
  ).record;
}

async function makeSweep(config: Partial<SweepConfig>, fixedId?: string): Promise<SweepRecord> {
  const base: SweepConfig = {
    title: 'Learning-rate sweep',
    researchQuestion: 'How does learning rate change final loss?',
    modelId: 'neurosynth-artificial-network',
    parameterKey: 'learningRate',
    min: 0.1,
    max: 0.5,
    pointCount: 2,
    seedPolicy: { mode: 'fixed', baseSeed: 0 },
    ...config,
  };
  registerSweepIds(fixedId ? [fixedId] : []);
  const record = await executeSweep(base);
  if (fixedId) return { ...record, id: fixedId };
  return record;
}

beforeEach(() => {
  useProtocolStore.setState({ protocols: [] });
  registerSweepIds([]);
  localStorage.clear();
});

describe('M10 experiment protocol', () => {
  it('validates required planning fields, numeric ranges, and allowlisted model variables', () => {
    const empty = validateProtocolDraft(emptyProtocolDraft('neurogenesis-lif'));
    expect(empty.valid).toBe(false);
    expect(empty.errors.join(' ')).toMatch(/title/i);
    expect(empty.errors.join(' ')).toMatch(/research question/i);
    expect(empty.errors.join(' ')).toMatch(/hypothesis/i);
    expect(empty.errors.join(' ')).toMatch(/dependent variable/i);
    expect(empty.errors.join(' ')).toMatch(/planned analysis/i);

    const badRange = validateProtocolDraft(validDraft({ independentMin: 5, independentMax: 1 }));
    expect(badRange.valid).toBe(false);
    expect(badRange.errors.join(' ')).toMatch(/minimum must be less than the maximum/i);

    const outOfRange = validateProtocolDraft(validDraft({ independentMin: -999, plannedValue: 999 }));
    expect(outOfRange.valid).toBe(false);
    expect(outOfRange.errors.join(' ')).toMatch(/at least|inside|at most/i);

    const seedVariable = validateProtocolDraft(validDraft({ independentVariableKey: 'seed' }));
    expect(seedVariable.valid).toBe(false);

    expect(validateProtocolDraft(validDraft()).valid).toBe(true);
    expect(listProtocolModels()).toHaveLength(10);
  });

  it('creates a versioned plan, round-trips to studio configuration, and never implies results or proof', () => {
    const draft = validDraft({ plannedValue: 3, seedMode: 'increment', baseSeed: 7, background: 'Background text.' });
    const protocol = createProtocolFromDraft(draft, [], '2026-12-29T01:00:00.000Z');
    expect(protocol.schemaVersion).toBe(PROTOCOL_SCHEMA_VERSION);
    expect(protocol.modelVersion).toBe('1.0.0');
    expect(protocol.independentVariable.key).toBe('currentAmplitude');
    expect(protocol.seedPolicy.mode).toBe('deterministic');
    expect(protocol.seedPolicy.description).toMatch(/deterministic/i);
    expect(protocol.controlledVariables.some((item) => item.includes('currentAmplitude'))).toBe(false);
    expect(protocol.expectedLimitations.length).toBeGreaterThan(0);

    const studioDraft = protocolToDraft(protocol);
    expect(studioDraft.modelId).toBe('neurogenesis-lif');
    expect(studioDraft.parameters.currentAmplitude).toBe(3);
    expect(studioDraft.researchQuestion).toContain(protocol.hypothesis);
    expect(studioDraft.description).toMatch(/no result or hypothesis confirmation is implied/i);

    const seeded = createProtocolFromDraft(
      { ...emptyProtocolDraft('neurosynth-artificial-network'), title: 'Network plan', researchQuestion: 'Q?', hypothesis: 'H.', dependentVariable: 'finalLoss', plannedAnalysis: 'Inspect final loss.' },
      [],
      '2026-12-29T01:00:00.000Z',
    );
    expect(seeded.seedPolicy.mode).toBe('fixed');
    expect(Number.isInteger(seeded.seedPolicy.baseSeed)).toBe(true);
    expect(seeded.seedPolicy.seedParameterKey).toBe('initSeed');

    const markdown = protocolToMarkdown(protocol);
    expect(markdown).toContain('planning document');
    expect(markdown).toContain('does not show that a hypothesis is proven');
    expect(markdown).toContain('Protocol ID');
    expect(protocolToMarkdownFilename(protocol)).toMatch(/\.md$/);
    const exported = JSON.parse(exportProtocolJson(protocol));
    expect(exported.format).toBe(PROTOCOL_EXPORT_FORMAT);
    expect(exported.exportSchemaVersion).toBe(1);
    expect(exported.application.version).toBe(APP_VERSION);
    expect(exported.protocol.id).toBe(protocol.id);
  });

  it('keeps protocols in their own validated store with a cap and sanitizes corrupted storage', () => {
    const protocol = createProtocolFromDraft(validDraft());
    const first = useProtocolStore.getState().addProtocol(protocol);
    expect(first.ok).toBe(true);
    expect(useProtocolStore.getState().protocols).toHaveLength(1);
    const duplicate = useProtocolStore.getState().addProtocol(protocol);
    expect(duplicate.ok).toBe(false);
    expect(JSON.parse(localStorage.getItem(PROTOCOL_STORAGE_KEY)!).state.protocols).toHaveLength(1);

    const incompleteProtocol = {
      schemaVersion: 1,
      id: 'protocol-incomplete',
      title: 'Missing nested fields',
      modelId: protocol.modelId,
      modelVersion: protocol.modelVersion,
      independentVariable: { key: 'currentAmplitude' },
    };
    const tamperedProtocol = {
      ...protocol,
      id: 'protocol-tampered',
      seedPolicy: undefined,
      expectedLimitations: 'not-an-array',
    };
    const bad = sanitizeStoredProtocols([
      { schemaVersion: 2, id: 'x', title: 'old' },
      null,
      { schemaVersion: 1, id: '', title: 'bad' },
      incompleteProtocol,
      tamperedProtocol,
      { ...protocol, id: 'protocol-bad-range', parameterRanges: [{ key: 'x', label: 'x', unit: '', min: 1, max: Number.NaN }] },
      protocol,
    ]);
    expect(bad.map((item) => item.id)).toEqual([protocol.id]);
    const tooMany = Array.from({ length: 30 }, (_, index) => ({ ...protocol, id: `p-${index}` }));
    expect(sanitizeStoredProtocols(tooMany)).toHaveLength(24);
    useProtocolStore.getState().removeProtocol(protocol.id);
    expect(useProtocolStore.getState().protocols).toHaveLength(0);
  });
});

describe('M11 sweep comparison', () => {
  it('compares compatible sweeps with exact grid, paired deltas, and seed/provenance warnings', async () => {
    const a = await makeSweep({}, 'sweep-a');
    const b0 = await makeSweep({ seedPolicy: { mode: 'fixed', baseSeed: 42 } }, 'sweep-b');
    const b: SweepRecord = {
      ...b0,
      execution: { ...b0.execution, appVersion: '0.9.0', engineVersion: '0.1.0' },
    };
    const result = compareSweeps(a, b);
    expect(result.comparable).toBe(true);
    const created = result.provenanceRows.find((row) => row.label === 'Created')!;
    expect(created.a).toBe(a.createdAt);
    expect(created.b).toBe(b.createdAt);
    const titleRow = result.provenanceRows.find((row) => row.label === 'Title / ID')!;
    expect(titleRow.a).toContain(a.title);
    expect(titleRow.b).toContain(b.title);
    expect(result.warnings.join(' ')).toMatch(/Seed policy differs/i);
    expect(result.warnings.join(' ')).toMatch(/different application versions/i);
    expect(result.warnings.join(' ')).toMatch(/different engine specifications/i);
    expect(result.metricRows.length).toBe(2 * a.metrics.length);
    for (const point of result.metricRows) {
      if (point.a !== null && point.b !== null) expect(point.delta).toBeCloseTo(point.b - point.a, 12);
    }
    expect(result.metricSummaries.length).toBe(a.metrics.length);
    expect(result.metricSummaries.every((item) => item.note.includes('Derived statistic'))).toBe(true);
    expect(formatSweepDelta(null)).toBe('— (not available)');
  });

  it('refuses mismatched models, versions, parameters, grids, and metric schemas with explicit reasons', async () => {
    const a = await makeSweep({}, 'ref-a');
    const differentParameter = await makeSweep({ parameterKey: 'epochs', min: 10, max: 20, pointCount: 2 }, 'ref-b');
    expect(compareSweeps(a, differentParameter)).toMatchObject({ comparable: false });
    expect(compareSweeps(a, differentParameter).badge).toMatch(/different swept parameters/i);

    const differentModel = await makeSweep({ modelId: 'cognition-ddm', parameterKey: 'driftRate', min: -1, max: 1, pointCount: 2 }, 'ref-c');
    expect(compareSweeps(a, differentModel).badge).toMatch(/different models/i);

    expect(compareSweeps(a, { ...a, modelVersion: '2.0.0' }).badge).toMatch(/different model versions/i);

    const differentGrid = await makeSweep({ min: 0.1, max: 0.4, pointCount: 2 }, 'ref-d');
    expect(compareSweeps(a, differentGrid).badge).toMatch(/different sweep grids/i);

    const differentMetrics: SweepRecord = { ...a, metrics: a.metrics.slice(1) };
    expect(compareSweeps(a, differentMetrics).badge).toMatch(/incompatible metric schema/i);

    const failedPoint: SweepRecord = {
      ...a,
      points: a.points.map((point, index) => (index === 0 ? { ...point, status: 'failed', metrics: {}, summary: null, execution: null, error: 'Simulated failure' } : point)),
    };
    const result = compareSweeps(a, failedPoint);
    expect(result.comparable).toBe(true);
    expect(result.metricRows[0]!.delta).toBeNull();
    expect(result.metricSummaries[0]!.note).toMatch(/paired completed points/i);
  });
});

describe('M12 research report studio', () => {
  it('extends the A–G report with H–K sections, derived labels, and provenance without re-execution', async () => {
    const record = makeRecord('exp-a', 2, 'Amplitude two');
    const comparison = makeRecord('exp-b', 4, 'Amplitude four');
    const protocol = createProtocolFromDraft(validDraft(), [], '2026-12-29T02:00:00.000Z');
    const lifSweep = { modelId: 'neurogenesis-lif', parameterKey: 'currentAmplitude', min: 1, max: 4, pointCount: 2 };
    const sweepA = await makeSweep(lifSweep, 'report-sweep-a');
    const sweepB = await makeSweep(lifSweep, 'report-sweep-b');
    const report = buildResearchReport(
      record,
      { protocol, comparisonExperiment: comparison, sweeps: [sweepA, sweepB], analystNotes: 'Higher current increased spiking in this model.' },
      '2026-12-29T03:00:00.000Z',
    );
    expect(report.base.record.id).toBe(record.id);
    for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
      expect(report.base.markdown).toContain(`## ${letter}.`);
    }
    expect(report.protocol?.id).toBe(protocol.id);
    expect(report.comparison?.id).toBe(comparison.id);
    expect(report.comparisonResult?.comparable).toBe(true);
    expect(report.sweeps).toHaveLength(2);
    expect(report.sweepComparison?.comparable).toBe(true);
    expect(report.markdown).toContain('## A.');
    expect(report.markdown).toContain('## G.');
    expect(report.markdown).toContain('## H. Research protocol');
    expect(report.markdown).toContain('## I. Comparison and derived statistics');
    expect(report.markdown).toContain('## J. Related parameter sweeps');
    expect(report.markdown).toContain('## K. Analyst notes (interpretation, not observation)');
    expect(report.markdown).toContain('derived statistics');
    expect(report.markdown).toContain('not proof');
    expect(report.markdown).toContain('not a peer-reviewed research article');
    expect(report.markdown).toContain('Higher current increased spiking');
    expect(researchReportFilename(record)).toMatch(/-research\.md$/);

    const parsed = JSON.parse(exportResearchReportJson(report));
    expect(parsed.format).toBe(RESEARCH_REPORT_EXPORT_FORMAT);
    expect(parsed.exportSchemaVersion).toBe(RESEARCH_REPORT_SCHEMA_VERSION);
    expect(parsed.experiment.id).toBe(record.id);
    expect(parsed.protocol.id).toBe(protocol.id);
    expect(parsed.comparisonExperiment.id).toBe(comparison.id);
    expect(parsed.relatedSweeps).toHaveLength(2);
    expect(parsed.analystNotes).toBe(report.analystNotes);
    expect(parsed.application.version).toBe(APP_VERSION);
  });

  it('records incompatibility instead of fabricating sections and ignores wrong-model attachments', () => {
    const record = makeRecord('exp-a', 2, 'Amplitude two');
    const otherModel = (() => {
      const adapter = getExperimentAdapter('cognition-ddm')!;
      const parameters = { ...clonedDefaultParameters('cognition-ddm') } as SimulationParameters;
      return executeExperiment(
        { title: 'DDM record', researchQuestion: 'Q?', description: 'Other model.', modelId: 'cognition-ddm', parameters, settings: adapter.defaultSettings(parameters), initialCondition: adapter.defaultInitialValue(parameters) },
        { id: 'exp-ddm', createdAt: '2026-12-29T00:00:00.000Z', executedAt: '2026-12-29T00:00:00.000Z', computeTimeMs: 1, appVersion: APP_VERSION, origin: 'local' },
      ).record;
    })();
    const wrongProtocol = createProtocolFromDraft({
      ...emptyProtocolDraft('cognition-ddm'),
      title: 'DDM plan',
      researchQuestion: 'How does drift rate change choice?',
      hypothesis: 'Higher drift rate favours the upper boundary in this model.',
      dependentVariable: 'accuracy',
      plannedAnalysis: 'Inspect choice summaries across the planned range.',
    });
    const report = buildResearchReport(record, { protocol: wrongProtocol, comparisonExperiment: otherModel, analystNotes: '   ' });
    expect(report.protocol).toBeNull();
    expect(report.comparisonResult?.comparable).toBe(false);
    expect(report.markdown).toContain('## I. Comparison and derived statistics');
    expect(report.markdown).toContain('Comparison refused');
    expect(report.markdown).not.toContain('## H. Research protocol');
    expect(report.markdown).not.toContain('## K. Analyst notes');
    expect(report.analystNotes).toBe('');
  });

  it('labels imported comparison-record provenance and includes sweep comparison warnings', async () => {
    const record = makeRecord('exp-provenance-a', 2, 'Amplitude two');
    const comparisonBase = makeRecord('exp-provenance-b', 4, 'Amplitude four');
    const comparison: ExperimentRecord = {
      ...comparisonBase,
      origin: 'imported',
      importedAt: '2026-12-29T00:30:00.000Z',
    };
    const lifSweep = { modelId: 'neurogenesis-lif', parameterKey: 'currentAmplitude', min: 1, max: 4, pointCount: 2 };
    const sweepA = await makeSweep(lifSweep, 'report-sweep-w1');
    const sweepBBase = await makeSweep(lifSweep, 'report-sweep-w2');
    const sweepB: SweepRecord = {
      ...sweepBBase,
      origin: 'imported',
      execution: { ...sweepBBase.execution, appVersion: '0.9.0' },
    };
    const report = buildResearchReport(
      record,
      { comparisonExperiment: comparison, sweeps: [sweepA, sweepB] },
      '2026-12-29T03:30:00.000Z',
    );
    expect(report.markdown).toContain('Record B: Amplitude four (exp-provenance-b)');
    expect(report.markdown).toContain(
      'Origin: Imported from a portable NEUROVERSE experiment file; status: Imported stored results (not recomputed in this build).',
    );
    expect(report.markdown).toMatch(/At least one sweep is an imported record/);
    expect(report.markdown).toMatch(/different application versions \(1\.0\.0 vs 0\.9\.0\)/);
  });

  it('uses allowlisted metadata and tested grid generation for comparison fixtures', () => {
    const metadata = getSweepMetadata('neurosynth-artificial-network', 'learningRate')!;
    expect(buildParameterValues(metadata, 0.1, 0.5, 2)).toEqual([0.1, 0.5]);
    expect(createSweepId([])).toMatch(/^sweep-/);
  });
});
