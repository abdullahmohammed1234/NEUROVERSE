import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  DEFAULT_BASAL_GANGLIA_SETTINGS,
  DEFAULT_NEUROCHEM_PARAMETERS,
  DEFAULT_NEUROCHEM_SETTINGS,
  basalGangliaModel,
  createReproducibilityRecord,
  neurochemModel,
  runBasalGangliaSimulation,
  runNeurochemSimulation,
  summarizeBasalGangliaResult,
  summarizeNeurochemResult,
  type BasalGangliaParameters,
  type BasalGangliaRunSummary,
  type NeurochemParameters,
  type NeurochemRunSummary,
} from '@/engine';
import { summariesMatch } from '@/laboratories/neurosynth/format';
import {
  HISTORY_STORAGE_KEY,
  MAX_HISTORY_ENTRIES,
  isBasalGangliaHistoryEntry,
  isNeurochemHistoryEntry,
  sanitizeHistoryEntries,
  useExperimentHistoryStore,
  type BasalGangliaHistoryEntry,
  type HistoryExecution,
  type NeurochemHistoryEntry,
} from '@/stores/experimentHistoryStore';

function stamp(second: number): string {
  return new Date(Date.UTC(2026, 11, 28, 12, 0, second)).toISOString();
}

function basalParams(overrides: Partial<BasalGangliaParameters> = {}): BasalGangliaParameters {
  return {
    corticalInput: overrides.corticalInput ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.corticalInput,
    directPathwayGain: overrides.directPathwayGain ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.directPathwayGain,
    indirectPathwayGain: overrides.indirectPathwayGain ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.indirectPathwayGain,
    subthalamicDrive: overrides.subthalamicDrive ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.subthalamicDrive,
    dopamineModulation: overrides.dopamineModulation ?? DEFAULT_BASAL_GANGLIA_PARAMETERS.dopamineModulation,
  };
}

function neurochemParams(overrides: Partial<NeurochemParameters> = {}): NeurochemParameters {
  return {
    releaseMagnitude: overrides.releaseMagnitude ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseMagnitude,
    releaseStartMs: overrides.releaseStartMs ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseStartMs,
    releaseDurationMs: overrides.releaseDurationMs ?? DEFAULT_NEUROCHEM_PARAMETERS.releaseDurationMs,
    clearanceRatePerS: overrides.clearanceRatePerS ?? DEFAULT_NEUROCHEM_PARAMETERS.clearanceRatePerS,
    receptorKd: overrides.receptorKd ?? DEFAULT_NEUROCHEM_PARAMETERS.receptorKd,
  };
}

function makeBasalGangliaRun(overrides: Partial<BasalGangliaParameters> = {}, second = 0) {
  const parameters = basalParams(overrides);
  const settings = { ...DEFAULT_BASAL_GANGLIA_SETTINGS };
  const result = runBasalGangliaSimulation(parameters, settings);
  const summary: BasalGangliaRunSummary = summarizeBasalGangliaResult(result);
  const record = createReproducibilityRecord<BasalGangliaParameters>({
    experimentId: 'neuropath-n01-basal-ganglia',
    laboratoryId: 'neuropath',
    modelId: basalGangliaModel.id,
    modelVersion: basalGangliaModel.version,
    appVersion: '0.5.0',
    parameters,
    initialConditions: { restingActivity: 0 },
    seed: 0,
    randomness: 'deterministic',
    settings: { ...result.settings },
    results: { completed: result.completed, output: summary },
    references: [...basalGangliaModel.references],
    limitations: [...basalGangliaModel.limitations],
    recordedAt: stamp(second),
  });
  return {
    record,
    summary,
    execution: { computeTimeMs: 1.5, stepCount: result.data.stepCount } satisfies HistoryExecution,
  };
}

function makeNeurochemRun(overrides: Partial<NeurochemParameters> = {}, second = 0) {
  const parameters = neurochemParams(overrides);
  const settings = { ...DEFAULT_NEUROCHEM_SETTINGS };
  const result = runNeurochemSimulation(parameters, settings);
  const summary: NeurochemRunSummary = summarizeNeurochemResult(result);
  const record = createReproducibilityRecord<NeurochemParameters>({
    experimentId: 'neurochem-n01-release-occupancy',
    laboratoryId: 'neurochem',
    modelId: neurochemModel.id,
    modelVersion: neurochemModel.version,
    appVersion: '0.5.0',
    parameters,
    initialConditions: { initialConcentration: 0 },
    seed: 0,
    randomness: 'deterministic',
    settings: { ...result.settings },
    results: { completed: result.completed, output: summary },
    references: [...neurochemModel.references],
    limitations: [...neurochemModel.limitations],
    recordedAt: stamp(second),
  });
  return {
    record,
    summary,
    execution: { computeTimeMs: 0.8, stepCount: result.data.stepCount } satisfies HistoryExecution,
  };
}

/** Deep clone of a persisted history entry with an intentionally loose type for tamper tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function cloneEntry(value: unknown): any {
  return JSON.parse(JSON.stringify(value));
}

beforeEach(() => {
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('M4 experiment history codecs', () => {
  it('stores NEUROPATH and NEUROCHEM runs with discriminated records, summaries, and labels', () => {
    const store = useExperimentHistoryStore.getState();
    const basal = store.addRun(makeBasalGangliaRun({ dopamineModulation: 0.35 }, 1)) as BasalGangliaHistoryEntry;
    const chem = store.addRun(makeNeurochemRun({ clearanceRatePerS: 6 }, 2)) as NeurochemHistoryEntry;

    const entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.modelId)).toEqual([
      'neurochem-release-occupancy',
      'neuropath-basal-ganglia',
    ]);
    expect(entries.map((entry) => entry.laboratoryId)).toEqual(['neurochem', 'neuropath']);

    expect(isBasalGangliaHistoryEntry(basal)).toBe(true);
    expect(isNeurochemHistoryEntry(basal)).toBe(false);
    expect(isNeurochemHistoryEntry(chem)).toBe(true);
    expect(isBasalGangliaHistoryEntry(chem)).toBe(false);

    expect(basal.label).toContain('BG circuit');
    expect(basal.label).toContain('d 0.35');
    expect(basal.record.randomness).toBe('deterministic');
    expect(basal.record.seed).toBe(0);
    expect(basal.record.initialConditions).toEqual({ restingActivity: 0 });
    expect(basal.record.laboratoryId).toBe('neuropath');
    expect(basal.record.experimentId).toBe('neuropath-n01-basal-ganglia');
    expect(basal.record.appVersion).toBe('0.5.0');
    expect(basal.summary.finalActivities).toHaveLength(7);
    expect(basal.execution.stepCount).toBe(1000);

    expect(chem.label).toContain('Release 2 a.u./s');
    expect(chem.label).toContain('k 6/s');
    expect(chem.label).toContain('peak');
    expect(chem.record.randomness).toBe('deterministic');
    expect(chem.record.seed).toBe(0);
    expect(chem.record.initialConditions).toEqual({ initialConcentration: 0 });
    expect(chem.record.laboratoryId).toBe('neurochem');
    expect(chem.record.experimentId).toBe('neurochem-n01-release-occupancy');
    expect(chem.summary.halfRecoveryMs).toBe(266);
    expect(chem.execution.stepCount).toBe(2000);

    // Persisted JSON round-trip survives sanitisation unchanged.
    const persisted = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) ?? '{}') as { state?: { entries?: unknown } };
    const restored = sanitizeHistoryEntries(persisted.state?.entries ?? entries);
    expect(restored).toHaveLength(2);
    expect(restored.map((entry) => entry.id)).toEqual(entries.map((entry) => entry.id));
    expect(restored[0]).toEqual(entries[0]);
    expect(restored[1]).toEqual(entries[1]);
  });

  it('recomputes reopened M4 runs and matches the stored summaries', () => {
    const store = useExperimentHistoryStore.getState();
    const basalEntry = store.addRun(makeBasalGangliaRun({}, 1));
    const chemEntry = store.addRun(makeNeurochemRun({}, 2));
    if (!isBasalGangliaHistoryEntry(basalEntry) || !isNeurochemHistoryEntry(chemEntry)) {
      throw new Error('Expected typed M4 entries.');
    }

    const basalRecomputed = summarizeBasalGangliaResult(
      runBasalGangliaSimulation(basalParams(basalEntry.record.parameters), basalEntry.record.settings),
    );
    expect(summariesMatch(basalRecomputed, basalEntry.summary)).toBe(true);
    expect(summariesMatch(basalRecomputed, store.addRun(makeBasalGangliaRun({}, 3)).summary)).toBe(true);

    const chemRecomputed = summarizeNeurochemResult(
      runNeurochemSimulation(neurochemParams(chemEntry.record.parameters), chemEntry.record.settings),
    );
    expect(summariesMatch(chemRecomputed, chemEntry.summary)).toBe(true);
    expect(summariesMatch(chemRecomputed, store.addRun(makeNeurochemRun({}, 4)).summary)).toBe(true);

    // Different parameters produce different summaries, and the stored record is unchanged.
    const reduced = summarizeBasalGangliaResult(
      runBasalGangliaSimulation(basalParams({ ...basalEntry.record.parameters, dopamineModulation: 0.35 }), basalEntry.record.settings),
    );
    expect(summariesMatch(reduced, basalEntry.summary)).toBe(false);
    expect(basalEntry.record.parameters.dopamineModulation).toBe(1);
  });

  it('drops tampered, inconsistent, or wrong-model M4 records during sanitisation', () => {
    const store = useExperimentHistoryStore.getState();
    const basal = store.addRun(makeBasalGangliaRun({}, 1)) as BasalGangliaHistoryEntry;
    const chem = store.addRun(makeNeurochemRun({}, 2)) as NeurochemHistoryEntry;

    // Unmodified entries pass.
    expect(sanitizeHistoryEntries([basal, chem])).toHaveLength(2);

    // --- Basal ganglia tampering ---
    const seededBg = cloneEntry(basal);
    seededBg.record.randomness = 'seeded';
    expect(sanitizeHistoryEntries([seededBg])).toHaveLength(0);

    const seedBg = cloneEntry(basal);
    seedBg.record.seed = 7;
    expect(sanitizeHistoryEntries([seedBg])).toHaveLength(0);

    const initialBg = cloneEntry(basal);
    initialBg.record.initialConditions = { restingActivity: 0.2 };
    expect(sanitizeHistoryEntries([initialBg])).toHaveLength(0);

    const mismatchBg = cloneEntry(basal);
    mismatchBg.record.parameters.corticalInput = 0.5;
    expect(sanitizeHistoryEntries([mismatchBg])).toHaveLength(0);

    const outOfRangeBg = cloneEntry(basal);
    outOfRangeBg.record.parameters.dopamineModulation = 3;
    expect(sanitizeHistoryEntries([outOfRangeBg])).toHaveLength(0);

    const wrongLabBg = cloneEntry(basal);
    wrongLabBg.laboratoryId = 'neurochem';
    expect(sanitizeHistoryEntries([wrongLabBg])).toHaveLength(0);

    const entrySummaryBg = cloneEntry(basal);
    entrySummaryBg.summary.finalActivities[5] = 1.234;
    expect(sanitizeHistoryEntries([entrySummaryBg])).toHaveLength(0);

    // Internally invalid record output: negative activity.
    const negativeOutputBg = cloneEntry(basal);
    negativeOutputBg.record.results.output.finalActivities[0] = -0.5;
    negativeOutputBg.summary.finalActivities[0] = -0.5;
    expect(sanitizeHistoryEntries([negativeOutputBg])).toHaveLength(0);

    const arrayLengthBg = cloneEntry(basal);
    arrayLengthBg.record.results.output.finalActivities = [1, 2, 3];
    arrayLengthBg.summary.finalActivities = [1, 2, 3];
    expect(sanitizeHistoryEntries([arrayLengthBg])).toHaveLength(0);

    const stepMismatchBg = cloneEntry(basal);
    stepMismatchBg.record.results.output.stepCount = 999;
    stepMismatchBg.summary.stepCount = 999;
    expect(sanitizeHistoryEntries([stepMismatchBg])).toHaveLength(0);

    // --- Neurochem tampering ---
    const seededNc = cloneEntry(chem);
    seededNc.record.randomness = 'seeded';
    expect(sanitizeHistoryEntries([seededNc])).toHaveLength(0);

    const initialNc = cloneEntry(chem);
    initialNc.record.initialConditions = { initialConcentration: 0.1 };
    expect(sanitizeHistoryEntries([initialNc])).toHaveLength(0);

    const kdMismatchNc = cloneEntry(chem);
    kdMismatchNc.record.parameters.receptorKd = 2;
    expect(sanitizeHistoryEntries([kdMismatchNc])).toHaveLength(0);

    const windowNc = cloneEntry(chem);
    windowNc.record.parameters.releaseStartMs = 1990;
    expect(sanitizeHistoryEntries([windowNc])).toHaveLength(0);

    const halfRecoveryNc = cloneEntry(chem);
    halfRecoveryNc.record.results.output.halfRecoveryMs = 10;
    halfRecoveryNc.summary.halfRecoveryMs = 10;
    expect(sanitizeHistoryEntries([halfRecoveryNc])).toHaveLength(0);

    const occupancyNc = cloneEntry(chem);
    occupancyNc.record.results.output.peakOccupancy = 1.4;
    occupancyNc.summary.peakOccupancy = 1.4;
    expect(sanitizeHistoryEntries([occupancyNc])).toHaveLength(0);

    const releaseEndNc = cloneEntry(chem);
    releaseEndNc.record.results.output.releaseEndMs = 400;
    releaseEndNc.summary.releaseEndMs = 400;
    expect(sanitizeHistoryEntries([releaseEndNc])).toHaveLength(0);

    const entrySummaryNc = cloneEntry(chem);
    entrySummaryNc.summary.peakConcentration = 5;
    expect(sanitizeHistoryEntries([entrySummaryNc])).toHaveLength(0);

    const wrongLabNc = cloneEntry(chem);
    wrongLabNc.record.laboratoryId = 'neuropath';
    expect(sanitizeHistoryEntries([wrongLabNc])).toHaveLength(0);

    // Valid entries still survive alongside dropped ones.
    expect(sanitizeHistoryEntries([seededBg, basal, kdMismatchNc, chem])).toHaveLength(2);
  });

  it('applies the 12-per-model cap to both M4 models in the shared store', () => {
    const store = useExperimentHistoryStore.getState();
    for (let index = 0; index < 13; index += 1) store.addRun(makeBasalGangliaRun({}, index));
    for (let index = 0; index < 13; index += 1) store.addRun(makeNeurochemRun({}, 30 + index));

    const entries = useExperimentHistoryStore.getState().entries;
    const basalEntries = entries.filter(isBasalGangliaHistoryEntry);
    const chemEntries = entries.filter(isNeurochemHistoryEntry);
    expect(basalEntries).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(chemEntries).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(entries).toHaveLength(24);
    // Newest first: the oldest run of each model (second 0 and second 30) was dropped.
    expect(basalEntries.map((entry) => entry.recordedAt)).not.toContain(stamp(0));
    expect(basalEntries.map((entry) => entry.recordedAt)).toContain(stamp(12));
    expect(chemEntries.map((entry) => entry.recordedAt)).not.toContain(stamp(30));
    expect(chemEntries.map((entry) => entry.recordedAt)).toContain(stamp(42));
  });

  it('reports GPi history labels that match the computed run configuration', () => {
    const store = useExperimentHistoryStore.getState();
    const reduced = store.addRun(makeBasalGangliaRun({ dopamineModulation: 0.35 }, 1)) as BasalGangliaHistoryEntry;
    const combined = store.addRun(
      makeBasalGangliaRun({ dopamineModulation: 0.35, subthalamicDrive: 1.6 }, 2),
    ) as BasalGangliaHistoryEntry;

    // Reduced-dopamine preset alone: output ≈ 1.094, thalamus ≈ 0.125; the label rounds GPi/SNr to 1.09.
    expect(reduced.summary.finalActivities[5]).toBeCloseTo(1.094299, 5);
    expect(reduced.summary.finalActivities[6]).toBeCloseTo(0.12456, 4);
    expect(reduced.label).toContain('u 1 · d 0.35 · gD1 1× · gD2 1×');
    expect(reduced.label).toMatch(/GPi 1\.09$/);
    expect(reduced.label).not.toContain('1.47');

    // Combined with STN drive 1.6: a valid custom configuration with output ≈ 1.470 and thalamus ≈ 0; label 1.47.
    expect(combined.summary.finalActivities[5]).toBeCloseTo(1.469778, 5);
    expect(combined.summary.finalActivities[6]).toBeCloseTo(0, 12);
    expect(combined.summary.finalActivities[6]).toBeLessThan(1e-12);
    expect(combined.label).toContain('u 1 · d 0.35 · gD1 1× · gD2 1×');
    expect(combined.label).toMatch(/GPi 1\.47$/);

    // Persisted entries keep both labels and summaries unchanged through sanitisation.
    const restored = sanitizeHistoryEntries(JSON.parse(JSON.stringify(useExperimentHistoryStore.getState().entries)));
    expect(restored.map((entry) => entry.label)).toContain(reduced.label);
    expect(restored.map((entry) => entry.label)).toContain(combined.label);
  });
});
