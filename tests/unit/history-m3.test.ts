import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ARTIFICIAL_PARAMETERS,
  DEFAULT_DDM_PARAMETERS,
  DEFAULT_DDM_SETTINGS,
  DEFAULT_RATE_TIMING_PARAMETERS,
  DEFAULT_SPIKING_NETWORK_PARAMETERS,
  DEFAULT_SPIKING_NETWORK_SETTINGS,
  RATE_TIMING_DEFAULT_SETTINGS,
  artificialNetworkModel,
  artificialSettingsFor,
  createReproducibilityRecord,
  ddmModel,
  rateTimingModel,
  runArtificialSimulation,
  runDdmSimulation,
  runRateTimingSimulation,
  runSpikingNetworkSimulation,
  spikingNetworkModel,
  summarizeArtificialResult,
  summarizeDdmResult,
  summarizeRateTimingResult,
  summarizeSpikingNetworkResult,
  type ArtificialNetworkParameters,
  type DdmParameters,
  type RateTimingParameters,
  type SpikingNetworkParameters,
} from '@/engine';
import { summariesMatch } from '@/laboratories/neurosynth/format';
import {
  HISTORY_STORAGE_KEY,
  MAX_HISTORY_ENTRIES,
  MAX_TOTAL_HISTORY_ENTRIES,
  isArtificialHistoryEntry,
  isDdmHistoryEntry,
  isRateTimingHistoryEntry,
  isSpikingHistoryEntry,
  sanitizeHistoryEntries,
  useExperimentHistoryStore,
  type ExperimentHistoryEntry,
  type HistoryExecution,
} from '@/stores/experimentHistoryStore';

function stamp(second: number): string {
  return new Date(Date.UTC(2026, 11, 27, 12, 0, second)).toISOString();
}

function makeArtificialRun(overrides: Partial<ArtificialNetworkParameters> = {}, second = 0) {
  const parameters = { ...DEFAULT_ARTIFICIAL_PARAMETERS, ...overrides } as ArtificialNetworkParameters;
  const settings = artificialSettingsFor(parameters);
  const result = runArtificialSimulation(parameters, settings);
  const summary = summarizeArtificialResult(result);
  const record = createReproducibilityRecord<ArtificialNetworkParameters>({
    experimentId: 'neurosynth-n01-artificial-network',
    laboratoryId: 'neurosynth',
    modelId: 'neurosynth-artificial-network',
    modelVersion: '1.0.0',
    appVersion: '0.4.0',
    parameters,
    initialConditions: { initialization: 'xavier-uniform', initSeed: parameters.initSeed },
    seed: summary.seedUsed,
    randomness: 'seeded',
    settings: { ...result.settings },
    results: { completed: result.completed, output: summary },
    references: [...artificialNetworkModel.references],
    limitations: [...artificialNetworkModel.limitations],
    recordedAt: stamp(second),
  });
  return { record, summary, execution: { computeTimeMs: 1.2, stepCount: parameters.epochs } satisfies HistoryExecution };
}

function makeSpikingRun(overrides: Partial<SpikingNetworkParameters> = {}, second = 0) {
  const parameters = { ...DEFAULT_SPIKING_NETWORK_PARAMETERS, ...overrides } as SpikingNetworkParameters;
  const settings = { ...DEFAULT_SPIKING_NETWORK_SETTINGS };
  const result = runSpikingNetworkSimulation(parameters, settings);
  const summary = summarizeSpikingNetworkResult(result);
  const seeded = summary.randomness === 'seeded';
  const record = createReproducibilityRecord<SpikingNetworkParameters>({
    experimentId: 'neurosynth-n02-spiking-network',
    laboratoryId: 'neurosynth',
    modelId: 'neurosynth-spiking-network',
    modelVersion: '1.0.0',
    appVersion: '0.4.0',
    parameters,
    initialConditions: { inputMode: parameters.inputMode },
    seed: summary.seedUsed ?? 0,
    randomness: seeded ? 'seeded' : 'deterministic',
    settings: { ...result.settings },
    results: { completed: result.completed, output: summary },
    references: [...spikingNetworkModel.references],
    limitations: [...spikingNetworkModel.limitations],
    recordedAt: stamp(second),
  });
  return { record, summary, execution: { computeTimeMs: 0.4, stepCount: result.data.stepCount } satisfies HistoryExecution };
}

function makeRateTimingRun(overrides: Partial<RateTimingParameters> = {}, second = 0) {
  const parameters = { ...DEFAULT_RATE_TIMING_PARAMETERS, ...overrides } as RateTimingParameters;
  const result = runRateTimingSimulation(parameters, RATE_TIMING_DEFAULT_SETTINGS);
  const summary = summarizeRateTimingResult(result);
  const record = createReproducibilityRecord<RateTimingParameters>({
    experimentId: 'neurosynth-n03-rate-vs-timing',
    laboratoryId: 'neurosynth',
    modelId: 'neurosynth-rate-vs-timing',
    modelVersion: '1.0.0',
    appVersion: '0.4.0',
    parameters,
    initialConditions: { spikeSet: 'constructed-regular-bursty-8' },
    seed: 0,
    randomness: 'deterministic',
    settings: { ...result.settings },
    results: { completed: result.completed, output: summary },
    references: [...rateTimingModel.references],
    limitations: [...rateTimingModel.limitations],
    recordedAt: stamp(second),
  });
  return { record, summary, execution: { computeTimeMs: 0.1, stepCount: 0 } satisfies HistoryExecution };
}

function makeDdmRun(overrides: Partial<DdmParameters> = {}, second = 0) {
  const parameters = { ...DEFAULT_DDM_PARAMETERS, ...overrides } as DdmParameters;
  const settings = { ...DEFAULT_DDM_SETTINGS };
  const result = runDdmSimulation(parameters, settings);
  const summary = summarizeDdmResult(result);
  const seeded = summary.randomness === 'seeded';
  const record = createReproducibilityRecord<DdmParameters>({
    experimentId: 'cognition-c01-drift-diffusion',
    laboratoryId: 'cognition',
    modelId: 'cognition-ddm',
    modelVersion: '1.0.0',
    appVersion: '0.4.0',
    parameters,
    initialConditions: {
      startingEvidence: result.data.startingEvidence,
      startingPoint: parameters.startingPoint,
    },
    seed: summary.seedUsed ?? 0,
    randomness: seeded ? 'seeded' : 'deterministic',
    settings: { ...result.settings },
    results: { completed: result.completed, output: summary },
    references: [...ddmModel.references],
    limitations: [...ddmModel.limitations],
    recordedAt: stamp(second),
  });
  return {
    record,
    summary,
    execution: { computeTimeMs: 3.2, stepCount: result.data.trials.reduce((sum, trial) => sum + trial.steps, 0) } satisfies HistoryExecution,
  };
}

beforeEach(() => {
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('M3 experiment history codecs', () => {
  it('stores the four M3 models alongside M0–M2 entries with discriminated records', () => {
    const store = useExperimentHistoryStore.getState();
    const artificial = store.addRun(makeArtificialRun({}, 1));
    const spiking = store.addRun(makeSpikingRun({}, 2));
    const rateTiming = store.addRun(makeRateTimingRun({}, 3));
    const ddm = store.addRun(makeDdmRun({}, 4));

    const entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(4);
    expect(entries.map((entry) => entry.modelId)).toEqual([
      'cognition-ddm',
      'neurosynth-rate-vs-timing',
      'neurosynth-spiking-network',
      'neurosynth-artificial-network',
    ]);
    expect(entries.map((entry) => entry.laboratoryId)).toEqual([
      'cognition',
      'neurosynth',
      'neurosynth',
      'neurosynth',
    ]);

    expect(isArtificialHistoryEntry(artificial)).toBe(true);
    expect(isSpikingHistoryEntry(spiking)).toBe(true);
    expect(isRateTimingHistoryEntry(rateTiming)).toBe(true);
    expect(isDdmHistoryEntry(ddm)).toBe(true);
    expect(isArtificialHistoryEntry(spiking)).toBe(false);
    expect(isSpikingHistoryEntry(rateTiming)).toBe(false);
    expect(isRateTimingHistoryEntry(ddm)).toBe(false);
    expect(isDdmHistoryEntry(artificial)).toBe(false);
    for (const entry of entries) expect(entry.label.trim().length).toBeGreaterThan(10);

    if (!isArtificialHistoryEntry(artificial) || !isSpikingHistoryEntry(spiking) || !isRateTimingHistoryEntry(rateTiming) || !isDdmHistoryEntry(ddm)) {
      throw new Error('Expected M3 history entries');
    }

    // Artificial network: seeded initialisation only, seed recorded from the summary.
    expect(artificial.record.modelVersion).toBe('1.0.0');
    expect(artificial.record.parameters).toEqual(DEFAULT_ARTIFICIAL_PARAMETERS);
    expect(artificial.record.initialConditions).toEqual({ initialization: 'xavier-uniform', initSeed: 7 });
    expect(artificial.record.randomness).toBe('seeded');
    expect(artificial.record.seed).toBe(7);
    expect(artificial.record.settings).toEqual({ dt: 1, duration: 800, unit: 'steps' });
    expect(artificial.record.references).toEqual(artificialNetworkModel.references);
    expect(artificial.record.limitations).toEqual(artificialNetworkModel.limitations);
    expect(artificial.record.results?.output).toEqual(artificial.summary);

    // Spiking network: deterministic regular input records seed 0 and no seed use.
    expect(spiking.record.parameters).toEqual(DEFAULT_SPIKING_NETWORK_PARAMETERS);
    expect(spiking.record.initialConditions).toEqual({ inputMode: 'regular' });
    expect(spiking.summary.randomness).toBe('none');
    expect(spiking.summary.seedUsed).toBeNull();
    expect(spiking.record.randomness).toBe('deterministic');
    expect(spiking.record.seed).toBe(0);
    expect(spiking.record.settings).toEqual({ dt: 1, duration: 200, unit: 'ms' });
    expect(spiking.record.results?.output).toEqual(spiking.summary);

    const poisson = store.addRun(makeSpikingRun({ inputMode: 'poisson' }, 5));
    if (!isSpikingHistoryEntry(poisson)) throw new Error('Expected spiking entry');
    expect(poisson.summary.randomness).toBe('seeded');
    expect(poisson.summary.seedUsed).toBe(11);
    expect(poisson.record.randomness).toBe('seeded');
    expect(poisson.record.seed).toBe(11);
    expect(poisson.record.initialConditions).toEqual({ inputMode: 'poisson' });

    // Rate vs timing: deterministic analysis with seed field 0.
    expect(rateTiming.record.initialConditions).toEqual({ spikeSet: 'constructed-regular-bursty-8' });
    expect(rateTiming.record.randomness).toBe('deterministic');
    expect(rateTiming.record.seed).toBe(0);
    expect(rateTiming.summary.randomness).toBe('none');
    expect(rateTiming.record.settings).toEqual({ dt: 1, duration: 400, unit: 'ms' });

    // DDM: seeded by default; the starting evidence is stored as an initial condition.
    expect(ddm.record.parameters.trialCount).toBe(100);
    expect(ddm.record.initialConditions).toEqual({ startingEvidence: 0, startingPoint: 0.5 });
    expect(ddm.record.randomness).toBe('seeded');
    expect(ddm.record.seed).toBe(42);
    expect(ddm.summary.seedUsed).toBe(42);
    expect(ddm.summary.upperCount + ddm.summary.lowerCount + ddm.summary.timeoutCount).toBe(100);
    expect(ddm.record.settings).toEqual({ dt: 1, duration: 2000, unit: 'ms' });
    expect(ddm.record.results?.output).toEqual(ddm.summary);

    // DDM with σ = 0: deterministic, seed field 0, and the record seed is 0 rather than the unused control.
    const deterministic = store.addRun(makeDdmRun({ noiseSigma: 0, seed: 99 }, 6));
    if (!isDdmHistoryEntry(deterministic)) throw new Error('Expected DDM entry');
    expect(deterministic.summary.randomness).toBe('none');
    expect(deterministic.summary.seedUsed).toBeNull();
    expect(deterministic.record.randomness).toBe('deterministic');
    expect(deterministic.record.seed).toBe(0);
    expect(deterministic.summary.upperCount).toBe(100);
  });

  it('recomputes every M3 run to a matching summary and detects summary drift', () => {
    const artificialRun = makeArtificialRun();
    expect(summariesMatch(summarizeArtificialResult(runArtificialSimulation(artificialRun.record.parameters, artificialRun.record.settings)), artificialRun.summary)).toBe(true);
    expect(summariesMatch(artificialRun.summary, { ...artificialRun.summary, finalLoss: artificialRun.summary.finalLoss + 1e-6 })).toBe(false);

    const spikingRun = makeSpikingRun({ inputMode: 'poisson' });
    expect(summariesMatch(summarizeSpikingNetworkResult(runSpikingNetworkSimulation(spikingRun.record.parameters, spikingRun.record.settings)), spikingRun.summary)).toBe(true);

    const rateRun = makeRateTimingRun({ windowStartMs: 0, windowDurationMs: 100 });
    expect(rateRun.summary.regularRateHz).toBe(20);
    expect(rateRun.summary.burstyRateHz).toBe(40);
    expect(summariesMatch(summarizeRateTimingResult(runRateTimingSimulation(rateRun.record.parameters, rateRun.record.settings)), rateRun.summary)).toBe(true);
    expect(summariesMatch(rateRun.summary, { ...rateRun.summary, burstyRateHz: 20 })).toBe(false);

    const ddmRun = makeDdmRun();
    const recomputed = summarizeDdmResult(runDdmSimulation(ddmRun.record.parameters, ddmRun.record.settings));
    expect(summariesMatch(recomputed, ddmRun.summary)).toBe(true);
    expect(summariesMatch(ddmRun.summary, { ...ddmRun.summary, meanReactionTimeMs: (ddmRun.summary.meanReactionTimeMs ?? 0) + 1 })).toBe(false);
    // A different seed produces a different summary, so the seed is genuinely part of the record.
    const otherSeed = summarizeDdmResult(runDdmSimulation({ ...ddmRun.record.parameters, seed: 43 }, ddmRun.record.settings));
    expect(summariesMatch(otherSeed, ddmRun.summary)).toBe(false);
  });

  it('persists and rehydrates all M3 entry types without losing records', async () => {
    const store = useExperimentHistoryStore.getState();
    const artificial = store.addRun(makeArtificialRun({}, 1));
    const spiking = store.addRun(makeSpikingRun({ inputMode: 'poisson' }, 2));
    const rateTiming = store.addRun(makeRateTimingRun({}, 3));
    const ddm = store.addRun(makeDdmRun({ trialCount: 20 }, 4));
    const stored = localStorage.getItem(HISTORY_STORAGE_KEY) as string;
    expect(stored).not.toBeNull();

    useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
    localStorage.setItem(HISTORY_STORAGE_KEY, stored);
    await useExperimentHistoryStore.persist.rehydrate();

    const entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(4);
    expect(entries.map((entry) => entry.id)).toEqual([ddm.id, rateTiming.id, spiking.id, artificial.id]);
    expect(entries[0]?.summary).toEqual(ddm.summary);
    expect(entries[1]?.summary).toEqual(rateTiming.summary);
    expect(entries[2]?.summary).toEqual(spiking.summary);
    expect(entries[3]?.summary).toEqual(artificial.summary);
    expect(entries[3]?.record.parameters).toEqual(artificial.record.parameters);

    const snapshot = JSON.parse(stored) as { state: { entries: Record<string, unknown>[] } };
    const raw = (index: number) => JSON.parse(JSON.stringify(snapshot.state.entries[index])) as Record<string, unknown>;
    const rawDdm = raw(0);
    const rawRate = raw(1);
    const rawSpiking = raw(2);
    const rawArtificial = raw(3);

    const cleaned = sanitizeHistoryEntries([rawDdm, rawRate, rawSpiking, rawArtificial]);
    expect(cleaned.map((entry) => entry.modelId)).toEqual([
      'cognition-ddm',
      'neurosynth-rate-vs-timing',
      'neurosynth-spiking-network',
      'neurosynth-artificial-network',
    ]);

    // Entry-level summary tampering is rejected for each new model.
    const badDdmSummary = JSON.parse(JSON.stringify(rawDdm)) as Record<string, unknown>;
    (badDdmSummary.summary as Record<string, unknown>).meanReactionTimeMs = 1;
    expect(sanitizeHistoryEntries([badDdmSummary])).toEqual([]);

    const badSpikingSummary = JSON.parse(JSON.stringify(rawSpiking)) as Record<string, unknown>;
    (badSpikingSummary.summary as Record<string, unknown>).outputSpikeCounts = [999, 0];
    expect(sanitizeHistoryEntries([badSpikingSummary])).toEqual([]);

    const badRateSummary = JSON.parse(JSON.stringify(rawRate)) as Record<string, unknown>;
    (badRateSummary.summary as Record<string, unknown>).burstyRateHz = 21;
    expect(sanitizeHistoryEntries([badRateSummary])).toEqual([]);

    const badArtificialSummary = JSON.parse(JSON.stringify(rawArtificial)) as Record<string, unknown>;
    (badArtificialSummary.summary as Record<string, unknown>).accuracy = 0.25;
    expect(sanitizeHistoryEntries([badArtificialSummary])).toEqual([]);

    // Record-level tampering is also rejected: parameters out of range, wrong seeds, wrong initial conditions.
    const badSpikingWeight = JSON.parse(JSON.stringify(rawSpiking)) as Record<string, unknown>;
    ((badSpikingWeight.record as Record<string, unknown>).parameters as Record<string, unknown>).w11 = 11;
    expect(sanitizeHistoryEntries([badSpikingWeight])).toEqual([]);

    const wrongSpikingSeed = JSON.parse(JSON.stringify(rawSpiking)) as Record<string, unknown>;
    (wrongSpikingSeed.record as Record<string, unknown>).seed = 12;
    expect(sanitizeHistoryEntries([wrongSpikingSeed])).toEqual([]);

    const badRateWindow = JSON.parse(JSON.stringify(rawRate)) as Record<string, unknown>;
    ((badRateWindow.record as Record<string, unknown>).parameters as Record<string, unknown>).windowDurationMs = 200;
    expect(sanitizeHistoryEntries([badRateWindow])).toEqual([]);

    const wrongDdmSeed = JSON.parse(JSON.stringify(rawDdm)) as Record<string, unknown>;
    (wrongDdmSeed.record as Record<string, unknown>).seed = 43;
    expect(sanitizeHistoryEntries([wrongDdmSeed])).toEqual([]);

    const badDdmInitial = JSON.parse(JSON.stringify(rawDdm)) as Record<string, unknown>;
    ((badDdmInitial.record as Record<string, unknown>).initialConditions as Record<string, unknown>).startingEvidence = 0.25;
    expect(sanitizeHistoryEntries([badDdmInitial])).toEqual([]);

    const badArtificialInit = JSON.parse(JSON.stringify(rawArtificial)) as Record<string, unknown>;
    ((badArtificialInit.record as Record<string, unknown>).initialConditions as Record<string, unknown>).initSeed = 8;
    expect(sanitizeHistoryEntries([badArtificialInit])).toEqual([]);

    // Wrong laboratory/model pairing is dropped.
    const wrongLab = JSON.parse(JSON.stringify(rawDdm)) as Record<string, unknown>;
    wrongLab.laboratoryId = 'neurosynth';
    expect(sanitizeHistoryEntries([wrongLab])).toEqual([]);
    const foreign = JSON.parse(JSON.stringify(rawArtificial)) as Record<string, unknown>;
    foreign.modelId = 'cognition-ddm';
    expect(sanitizeHistoryEntries([foreign])).toEqual([]);

    // The mixed valid list still survives.
    expect(sanitizeHistoryEntries([rawRate, rawArtificial, rawDdm, rawSpiking])).toHaveLength(4);
  });

  it('keeps 12 entries per model and 36 overall across the five open laboratories', () => {
    const store = useExperimentHistoryStore.getState();
    expect(MAX_HISTORY_ENTRIES).toBe(12);
    expect(MAX_TOTAL_HISTORY_ENTRIES).toBe(36);

    for (let index = 0; index < 14; index += 1) {
      store.addRun(makeArtificialRun({ epochs: 100 + index }, index));
    }
    let entries: ExperimentHistoryEntry[] = useExperimentHistoryStore.getState().entries;
    expect(entries.filter(isArtificialHistoryEntry)).toHaveLength(12);
    expect(entries[0]?.modelId).toBe('neurosynth-artificial-network');

    for (let index = 0; index < 14; index += 1) {
      store.addRun(makeSpikingRun({ seed: 100 + index }, index));
    }
    entries = useExperimentHistoryStore.getState().entries;
    expect(entries.filter(isSpikingHistoryEntry)).toHaveLength(12);

    for (let index = 0; index < 14; index += 1) {
      store.addRun(makeRateTimingRun({ windowDurationMs: 100 + index * 10 }, index));
    }
    entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(36);
    expect(entries.filter(isArtificialHistoryEntry)).toHaveLength(12);
    expect(entries.filter(isSpikingHistoryEntry)).toHaveLength(12);
    expect(entries.filter(isRateTimingHistoryEntry)).toHaveLength(12);
    expect(entries.filter(isDdmHistoryEntry)).toHaveLength(0);

    // A fourth model pushes the oldest entries out while the total stays at 36.
    store.addRun(makeDdmRun({ trialCount: 10 }, 1));
    entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(36);
    expect(entries.filter(isDdmHistoryEntry)).toHaveLength(1);
    expect(entries.filter(isArtificialHistoryEntry)).toHaveLength(11);

    for (let index = 0; index < 12; index += 1) {
      store.addRun(makeDdmRun({ trialCount: 11 + index }, index));
    }
    entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(36);
    expect(entries.filter(isDdmHistoryEntry)).toHaveLength(12);
    expect(entries.filter(isRateTimingHistoryEntry)).toHaveLength(12);
    expect(entries.filter(isSpikingHistoryEntry)).toHaveLength(12);
    expect(entries.filter(isArtificialHistoryEntry)).toHaveLength(0);
    expect(entries[0]?.modelId).toBe('cognition-ddm');
  });
});
