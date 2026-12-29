import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_HOPFIELD_PARAMETERS,
  DEFAULT_HOPFIELD_SETTINGS,
  DEFAULT_LIF_PARAMETERS,
  DEFAULT_LIF_SETTINGS,
  DEFAULT_STDP_PARAMETERS,
  DEFAULT_STDP_SETTINGS,
  DEFAULT_WAVES_PARAMETERS,
  createReproducibilityRecord,
  defaultHopfieldPatterns,
  encodeHopfieldPatterns,
  runHopfieldSimulation,
  runLifSimulation,
  runStdpSimulation,
  runWavesSimulation,
  summarizeHopfieldResult,
  summarizeLifResult,
  summarizeStdpResult,
  summarizeWavesResult,
  type HopfieldParameters,
  type LifParameters,
  type StdpParameters,
  type WavesParameters,
} from '@/engine';
import {
  HISTORY_SCHEMA_VERSION,
  HISTORY_STORAGE_KEY,
  MAX_HISTORY_ENTRIES,
  MAX_TOTAL_HISTORY_ENTRIES,
  buildRunLabel,
  isHopfieldHistoryEntry,
  isLifHistoryEntry,
  isStdpHistoryEntry,
  isWavesHistoryEntry,
  migratePersistedHistory,
  sanitizeHistoryEntries,
  useExperimentHistoryStore,
  type ExperimentHistoryEntry,
  type HistoryExecution,
  type LifHistoryEntry,
} from '@/stores/experimentHistoryStore';

function asLif(entry: ExperimentHistoryEntry | undefined): LifHistoryEntry {
  if (!entry || !isLifHistoryEntry(entry)) throw new Error('Expected a LIF history entry');
  return entry;
}

function makeRun(
  overrides: Partial<LifParameters> = {},
  duration = 100,
  second = 0,
): {
  record: ReturnType<typeof createReproducibilityRecord<LifParameters>>;
  summary: ReturnType<typeof summarizeLifResult>;
  execution: HistoryExecution;
} {
  const parameters = { ...DEFAULT_LIF_PARAMETERS, ...overrides } as LifParameters;
  const settings = { ...DEFAULT_LIF_SETTINGS, duration };
  const result = runLifSimulation(parameters, settings);
  const summary = summarizeLifResult(result);
  const record = createReproducibilityRecord<LifParameters>({
    experimentId: 'neurogenesis-n01-lif',
    laboratoryId: 'neurogenesis',
    modelId: 'neurogenesis-lif',
    modelVersion: '1.0.0',
    appVersion: '0.2.0',
    parameters,
    initialConditions: { voltage: parameters.restingPotential },
    seed: 0,
    randomness: 'deterministic',
    settings,
    results: { completed: true, output: summary },
    references: ['gerstner-2014', 'abbott-1999'],
    limitations: ['Point neuron without action-potential dynamics.'],
    recordedAt: new Date(Date.UTC(2026, 11, 27, 12, 0, second)).toISOString(),
  });
  return {
    record,
    summary,
    execution: { computeTimeMs: 1.5, stepCount: result.data.times.length - 1 },
  };
}

beforeEach(() => {
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('experiment history store', () => {
  it('records a completed run with its reproducibility metadata', () => {
    const run = makeRun();
    const entry = asLif(useExperimentHistoryStore.getState().addRun(run));

    const state = useExperimentHistoryStore.getState();
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0]).toEqual(entry);
    expect(entry.label).toBe('Step · 2 nA · 100 ms');
    expect(entry.recordedAt).toBe('2026-12-27T12:00:00.000Z');
    expect(entry.record.modelId).toBe('neurogenesis-lif');
    expect(entry.record.modelVersion).toBe('1.0.0');
    expect(entry.record.parameters.threshold).toBe(-55);
    expect(entry.record.initialConditions).toEqual({ voltage: -70 });
    expect(entry.record.randomness).toBe('deterministic');
    expect(entry.record.settings).toEqual({ dt: 0.1, duration: 100, unit: 'ms' });
    expect(entry.record.results?.completed).toBe(true);
    expect(entry.summary.spikeCount).toBe(run.summary.spikeCount);
    expect(entry.execution).toEqual({ computeTimeMs: 1.5, stepCount: 1000 });
    expect(Object.isFrozen(entry.record)).toBe(true);
  });

  it('labels runs by protocol, current amplitude, and duration', () => {
    expect(
      buildRunLabel({
        record: {
          parameters: { ...DEFAULT_LIF_PARAMETERS, inputProtocol: 'pulse', currentAmplitude: 1.5 },
          settings: { dt: 0.1, duration: 250, unit: 'ms' },
        },
      }),
    ).toBe('Pulse · 1.5 nA · 250 ms');
    expect(
      buildRunLabel({
        record: {
          parameters: { ...DEFAULT_LIF_PARAMETERS, inputProtocol: 'constant', currentAmplitude: 0 },
          settings: { dt: 0.1, duration: 500, unit: 'ms' },
        },
      }),
    ).toBe('Constant · 0 nA · 500 ms');
  });

  it('keeps newest runs first and caps the number of stored entries', () => {
    for (let index = 0; index < MAX_HISTORY_ENTRIES + 2; index += 1) {
      useExperimentHistoryStore.getState().addRun(makeRun({ currentAmplitude: 0.5 + index * 0.1 }, 50, index));
    }
    const entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(MAX_HISTORY_ENTRIES);
    // The two oldest entries were dropped.
    expect(entries[0]?.recordedAt).toBe('2026-12-27T12:00:13.000Z');
    expect(entries[entries.length - 1]?.recordedAt).toBe('2026-12-27T12:00:02.000Z');
  });

  it('selects at most two runs for comparison and drops removed selections', () => {
    const store = useExperimentHistoryStore.getState();
    const a = store.addRun(makeRun({}, 50, 1));
    const b = store.addRun(makeRun({ currentAmplitude: 1 }, 50, 2));
    const c = store.addRun(makeRun({ currentAmplitude: 3 }, 50, 3));

    store.toggleCompare(a.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([a.id]);
    store.toggleCompare(b.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([a.id, b.id]);
    // Selecting a third replaces the oldest selection.
    store.toggleCompare(c.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([b.id, c.id]);
    // Toggling removes a selection.
    store.toggleCompare(b.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([c.id]);
    store.toggleCompare('missing-id');
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([c.id]);

    store.toggleCompare(b.id);
    store.removeEntry(c.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([b.id]);

    store.clearCompare();
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([]);
    store.clearHistory();
    expect(useExperimentHistoryStore.getState().entries).toEqual([]);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([]);
  });

  it('persists entries locally and rehydrates them with the same content', async () => {
    const entry = useExperimentHistoryStore.getState().addRun(makeRun());
    const stored = localStorage.getItem(HISTORY_STORAGE_KEY);
    expect(stored).not.toBeNull();
    const parsed = JSON.parse(stored as string) as { state: { entries: unknown[] }; version: number };
    expect(parsed.version).toBe(HISTORY_SCHEMA_VERSION);
    expect(parsed.state.entries).toHaveLength(1);

    // Simulate a fresh page load: clear memory and storage, restore the serialized value, rehydrate.
    useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
    localStorage.setItem(HISTORY_STORAGE_KEY, stored as string);
    await useExperimentHistoryStore.persist.rehydrate();

    const entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(1);
    expect(entries[0]?.id).toBe(entry.id);
    expect(entries[0]?.summary).toEqual(entry.summary);
    expect(entries[0]?.record.parameters).toEqual(entry.record.parameters);
    expect(entries[0]?.record.randomness).toBe('deterministic');
    // Rehydration keeps compare selection empty (not persisted).
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([]);
  });

  it('drops corrupted, foreign, or inconsistent persisted entries safely', async () => {
    const valid = asLif(useExperimentHistoryStore.getState().addRun(makeRun()));
    const snapshot = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) as string) as {
      state: { entries: Record<string, unknown>[] };
      version: number;
    };
    const original = snapshot.state.entries[0] as Record<string, unknown>;
    const withBadModel = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    (withBadModel.record as Record<string, unknown>).modelId = 'some-other-model';
    const withBadSpikes = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    (withBadSpikes.summary as Record<string, unknown>).spikeCount = 999;
    const withNonFinite = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    ((withNonFinite.record as Record<string, unknown>).parameters as Record<string, unknown>).threshold = null;
    const withFutureVersion = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    (withFutureVersion.record as Record<string, unknown>).modelVersion = '9.9.9';
    const duplicate = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    const sanitized = sanitizeHistoryEntries([withBadModel, withBadSpikes, withNonFinite, withFutureVersion, 'junk', null]);
    expect(sanitized).toEqual([]);

    // A missing entry-level summary is reconstructed from the record output.
    const noSummary = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    delete noSummary.summary;
    const repaired = sanitizeHistoryEntries([noSummary]);
    expect(repaired).toHaveLength(1);
    expect(asLif(repaired[0]).summary.spikeCount).toBe(valid.summary.spikeCount);

    const cleanedDuplicate = sanitizeHistoryEntries([original, duplicate]);
    expect(cleanedDuplicate).toHaveLength(1);
    expect(cleanedDuplicate[0]?.id).toBe(valid.id);

    localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify({
        state: { entries: [withBadModel, original] },
        version: 0,
      }),
    );
    await useExperimentHistoryStore.persist.rehydrate();
    expect(useExperimentHistoryStore.getState().entries.map((entry) => entry.id)).toEqual([valid.id]);

    // Corrupt JSON leaves an empty history instead of throwing.
    localStorage.setItem(HISTORY_STORAGE_KEY, '{not json');
    await useExperimentHistoryStore.persist.rehydrate();
    expect(useExperimentHistoryStore.getState().entries).toEqual([]);

    // Migration from an unknown older shape yields a safe empty list.
    expect(migratePersistedHistory(undefined)).toEqual({ entries: [] });
    expect(migratePersistedHistory({ entries: 'nope' })).toEqual({ entries: [] });
    expect(migratePersistedHistory({ runs: [] })).toEqual({ entries: [] });
  });

  it('keeps a legacy record without an explicit randomness field as deterministic', () => {
    const run = makeRun();
    const entry = useExperimentHistoryStore.getState().addRun({
      ...run,
      record: createReproducibilityRecord<LifParameters>({
        experimentId: 'neurogenesis-n01-lif',
        laboratoryId: 'neurogenesis',
        modelId: 'neurogenesis-lif',
        modelVersion: '1.0.0',
        appVersion: '0.2.0',
        parameters: run.record.parameters,
        initialConditions: { voltage: -70 },
        seed: 0,
        settings: run.record.settings,
        results: { completed: true, output: run.summary },
        references: ['gerstner-2014'],
        limitations: ['Point neuron.'],
        recordedAt: '2026-12-27T12:00:00.000Z',
      }),
    });
    expect(entry.record.randomness).toBe('deterministic');
    const sanitized = sanitizeHistoryEntries(JSON.parse(JSON.stringify([entry])));
    expect(sanitized).toHaveLength(1);
    expect(sanitized[0]?.record.randomness).toBe('deterministic');
  });
});

/* ------------------------------------------------ multi-laboratory history */

function makeStdpRun(overrides: Partial<StdpParameters> = {}, second = 0) {
  const parameters: StdpParameters = {
    ...DEFAULT_STDP_PARAMETERS,
    preTrainMs: [...DEFAULT_STDP_PARAMETERS.preTrainMs],
    postTrainMs: [...DEFAULT_STDP_PARAMETERS.postTrainMs],
    ...overrides,
  };
  const settings = { ...DEFAULT_STDP_SETTINGS };
  const result = runStdpSimulation(parameters, settings, { seed: 0 });
  const summary = summarizeStdpResult(result);
  const record = createReproducibilityRecord<StdpParameters>({
    experimentId: 'memora-stdp-pair-protocol',
    laboratoryId: 'memora',
    modelId: 'memora-stdp',
    modelVersion: '1.0.0',
    appVersion: '0.3.0',
    parameters,
    initialConditions: { initialWeight: parameters.initialWeight },
    seed: 0,
    randomness: 'deterministic',
    settings,
    results: { completed: result.completed, output: summary },
    references: ['markram-1997', 'gerstner-2014'],
    limitations: ['Phenomenological pair-based rule only.'],
    recordedAt: new Date(Date.UTC(2026, 11, 27, 12, 0, second)).toISOString(),
  });
  return { record, summary, execution: { computeTimeMs: 0.4, stepCount: 100 } };
}

function makeHopfieldRun(overrides: Partial<HopfieldParameters> = {}, second = 0) {
  const parameters: HopfieldParameters = {
    ...DEFAULT_HOPFIELD_PARAMETERS,
    patternsEncoded: encodeHopfieldPatterns(
      defaultHopfieldPatterns(DEFAULT_HOPFIELD_PARAMETERS.gridSize),
    ),
    ...overrides,
  };
  const settings = { ...DEFAULT_HOPFIELD_SETTINGS };
  const result = runHopfieldSimulation(parameters, settings, { seed: 0 });
  const summary = summarizeHopfieldResult(result);
  const record = createReproducibilityRecord<HopfieldParameters>({
    experimentId: 'memora-hopfield-recall',
    laboratoryId: 'memora',
    modelId: 'memora-hopfield',
    modelVersion: '1.0.0',
    appVersion: '0.3.0',
    parameters,
    initialConditions: { initPattern: parameters.initMode },
    seed: summary.seedUsed ?? 0,
    randomness: summary.randomness === 'seeded' ? 'seeded' : 'deterministic',
    settings,
    results: { completed: result.completed, output: summary },
    references: ['hopfield-1982', 'hertz-krogh-palmer-1991'],
    limitations: ['Simplified binary associative memory, not human memory.'],
    recordedAt: new Date(Date.UTC(2026, 11, 27, 12, 0, second)).toISOString(),
  });
  return { record, summary, execution: { computeTimeMs: 0.8, stepCount: result.data.iterations } };
}

function makeWavesRun(overrides: Partial<WavesParameters> = {}, second = 0) {
  const parameters: WavesParameters = {
    ...DEFAULT_WAVES_PARAMETERS,
    frequenciesHz: [...DEFAULT_WAVES_PARAMETERS.frequenciesHz],
    amplitudesMv: [...DEFAULT_WAVES_PARAMETERS.amplitudesMv],
    phasesRad: [...DEFAULT_WAVES_PARAMETERS.phasesRad],
    ...overrides,
  };
  const result = runWavesSimulation(parameters);
  const summary = summarizeWavesResult(result);
  const record = createReproducibilityRecord<WavesParameters>({
    experimentId: 'waves-n01-synthetic-spectrum',
    laboratoryId: 'waves',
    modelId: 'waves-synthetic-spectrum',
    modelVersion: '1.0.0',
    appVersion: '0.3.0',
    parameters,
    initialConditions: { startTimeS: 0 },
    seed: summary.seedUsed ?? 0,
    randomness: summary.randomness === 'seeded' ? 'seeded' : 'deterministic',
    settings: { ...result.settings },
    results: { completed: result.completed, output: summary },
    references: ['cooley-tukey-1965', 'oppenheim-schafer-2010'],
    limitations: ['Synthetic signals only; not clinical EEG.'],
    recordedAt: new Date(Date.UTC(2026, 11, 27, 12, 0, second)).toISOString(),
  });
  return { record, summary, execution: { computeTimeMs: 2.1, stepCount: 0 } };
}

describe('multi-laboratory experiment history', () => {
  it('stores STDP, Hopfield, and WAVES entries alongside LIF, discriminated by model and laboratory', () => {
    const store = useExperimentHistoryStore.getState();
    const lif = store.addRun(makeRun());
    const stdp = store.addRun(makeStdpRun());
    const hopfield = store.addRun(makeHopfieldRun());
    const waves = store.addRun(makeWavesRun());

    const state = useExperimentHistoryStore.getState();
    expect(state.entries).toHaveLength(4);
    expect(state.entries.map((entry) => entry.modelId)).toEqual([
      'waves-synthetic-spectrum',
      'memora-hopfield',
      'memora-stdp',
      'neurogenesis-lif',
    ]);
    expect(state.entries.map((entry) => entry.laboratoryId)).toEqual([
      'waves',
      'memora',
      'memora',
      'neurogenesis',
    ]);

    expect(isLifHistoryEntry(lif)).toBe(true);
    expect(isStdpHistoryEntry(stdp)).toBe(true);
    expect(isHopfieldHistoryEntry(hopfield)).toBe(true);
    expect(isWavesHistoryEntry(waves)).toBe(true);
    expect(isLifHistoryEntry(stdp)).toBe(false);
    expect(isStdpHistoryEntry(hopfield)).toBe(false);
    expect(isHopfieldHistoryEntry(waves)).toBe(false);
    expect(isWavesHistoryEntry(lif)).toBe(false);

    expect(stdp.label).toBe('Single pair Δt +10 ms · w 0.5 → 0.53');
    expect(hopfield.label).toBe('10×10 grid · 3 patterns · 20% flips');
    expect(waves.label).toBe('512 Hz · 2 s · Hann window');
    expect(lif.label).toBe('Step · 2 nA · 100 ms');

    expect(stdp.record.initialConditions).toEqual({ initialWeight: 0.5 });
    expect(stdp.record.randomness).toBe('deterministic');
    expect(stdp.record.seed).toBe(0);
    expect(hopfield.record.initialConditions).toEqual({ initPattern: 'cue' });
    expect(hopfield.record.randomness).toBe('seeded');
    expect(hopfield.record.seed).toBe(DEFAULT_HOPFIELD_PARAMETERS.seed);
    expect(hopfield.record.seed).toBe(1);
    expect(waves.record.initialConditions).toEqual({ startTimeS: 0 });
    expect(waves.record.randomness).toBe('seeded');
    expect(waves.record.seed).toBe(7);
    expect(waves.record.settings).toEqual({ dt: 1 / 512, duration: 2, unit: 's' });

    // Deterministic variants record no meaningful seed and declare deterministic execution.
    const deterministicHopfield = store.addRun(
      makeHopfieldRun({ noiseProbability: 0 }, 5),
    );
    const deterministicWaves = store.addRun(makeWavesRun({ noiseLevelMv: 0 }, 6));
    if (!isHopfieldHistoryEntry(deterministicHopfield) || !isWavesHistoryEntry(deterministicWaves)) {
      throw new Error('Expected seeded-capable entries');
    }
    expect(deterministicHopfield.summary.randomness).toBe('none');
    expect(deterministicHopfield.summary.seedUsed).toBeNull();
    expect(deterministicHopfield.record.randomness).toBe('deterministic');
    expect(deterministicHopfield.record.seed).toBe(0);
    expect(deterministicWaves.summary.randomness).toBe('none');
    expect(deterministicWaves.summary.seedUsed).toBeNull();
    expect(deterministicWaves.record.randomness).toBe('deterministic');
    expect(deterministicWaves.record.seed).toBe(0);
    expect(deterministicWaves.label).toContain('512 Hz · 2 s · Hann window');
  });

  it('caps each model at 12 entries and the whole history at 36', () => {
    const store = useExperimentHistoryStore.getState();
    expect(MAX_HISTORY_ENTRIES).toBe(12);
    expect(MAX_TOTAL_HISTORY_ENTRIES).toBe(36);

    for (let index = 0; index < 14; index += 1) {
      store.addRun(makeStdpRun({ preSpikeMs: 10 + index * 0.5 }, index));
    }
    let entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(12);
    expect(entries.every(isStdpHistoryEntry)).toBe(true);

    for (let index = 0; index < 14; index += 1) {
      store.addRun(makeHopfieldRun({ seed: 100 + index }, index));
    }
    for (let index = 0; index < 14; index += 1) {
      store.addRun(makeWavesRun({ seed: 200 + index }, index));
    }
    entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(36);
    const counts = new Map<string, number>();
    for (const entry of entries) counts.set(entry.modelId, (counts.get(entry.modelId) ?? 0) + 1);
    expect(counts.get('memora-stdp')).toBe(12);
    expect(counts.get('memora-hopfield')).toBe(12);
    expect(counts.get('waves-synthetic-spectrum')).toBe(12);
    expect(counts.size).toBe(3);
    expect(entries[0]?.modelId).toBe('waves-synthetic-spectrum');
    expect(entries[entries.length - 1]?.modelId).toBe('memora-stdp');

    // Adding entries of a fourth model keeps the total at 36 and drops the oldest.
    store.addRun(makeRun());
    entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(36);
    expect(entries[0]?.modelId).toBe('neurogenesis-lif');
    expect(entries.filter(isLifHistoryEntry)).toHaveLength(1);
  });

  it('persists, rehydrates, and sanitizes mixed entries without losing legacy LIF entries', async () => {
    const store = useExperimentHistoryStore.getState();
    const lif = store.addRun(makeRun());
    const stdp = store.addRun(makeStdpRun());
    const hopfield = store.addRun(makeHopfieldRun());
    const waves = store.addRun(makeWavesRun());
    const stored = localStorage.getItem(HISTORY_STORAGE_KEY) as string;
    expect(stored).not.toBeNull();

    // Fresh load: restore serialized storage and rehydrate.
    useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
    localStorage.setItem(HISTORY_STORAGE_KEY, stored);
    await useExperimentHistoryStore.persist.rehydrate();
    let entries = useExperimentHistoryStore.getState().entries;
    expect(entries).toHaveLength(4);
    expect(entries.map((entry) => entry.id)).toEqual([waves.id, hopfield.id, stdp.id, lif.id]);
    expect(entries.map((entry) => entry.modelId)).toEqual([
      'waves-synthetic-spectrum',
      'memora-hopfield',
      'memora-stdp',
      'neurogenesis-lif',
    ]);
    expect(entries[0]?.summary).toEqual(waves.summary);
    expect(entries[1]?.summary).toEqual(hopfield.summary);
    expect(entries[2]?.summary).toEqual(stdp.summary);
    expect(entries[3]?.summary).toEqual(lif.summary);

    const snapshot = JSON.parse(stored) as { state: { entries: Record<string, unknown>[] } };
    const raw = (index: number) => JSON.parse(JSON.stringify(snapshot.state.entries[index])) as Record<string, unknown>;
    const rawLif = raw(3);
    const rawStdp = raw(2);
    const rawHopfield = raw(1);
    const rawWaves = raw(0);

    // Legacy M1 LIF entries lack top-level discriminants; they are recovered from the record.
    const legacy = JSON.parse(JSON.stringify(rawLif)) as Record<string, unknown>;
    delete legacy.modelId;
    delete legacy.laboratoryId;
    const recovered = sanitizeHistoryEntries([legacy]);
    expect(recovered).toHaveLength(1);
    const recoveredEntry = recovered[0] as ExperimentHistoryEntry;
    expect(isLifHistoryEntry(recoveredEntry)).toBe(true);
    expect(recoveredEntry.modelId).toBe('neurogenesis-lif');
    expect(recoveredEntry.laboratoryId).toBe('neurogenesis');
    expect(recoveredEntry.label).toBe('Step · 2 nA · 100 ms');

    // Legacy entries without an entry-level summary are rebuilt from the record output.
    const legacyNoSummary = JSON.parse(JSON.stringify(rawLif)) as Record<string, unknown>;
    delete legacyNoSummary.modelId;
    delete legacyNoSummary.laboratoryId;
    delete legacyNoSummary.summary;
    expect(sanitizeHistoryEntries([legacyNoSummary])).toHaveLength(1);

    // Tampered STDP record: pair count disagrees with the spike-train lengths.
    const badStdp = JSON.parse(JSON.stringify(rawStdp)) as Record<string, unknown>;
    const stdpRecord = badStdp.record as Record<string, unknown>;
    const stdpOutput = (stdpRecord.results as Record<string, unknown>).output as Record<string, unknown>;
    stdpOutput.pairCount = 1;
    expect(sanitizeHistoryEntries([badStdp])).toEqual([]);

    // Tampered STDP randomness: summary says deterministic while the record claims seeded.
    const seededStdp = JSON.parse(JSON.stringify(rawStdp)) as Record<string, unknown>;
    (seededStdp.record as Record<string, unknown>).randomness = 'seeded';
    expect(sanitizeHistoryEntries([seededStdp])).toEqual([]);

    // Tampered Hopfield record: invalid noise probability.
    const badHopfield = JSON.parse(JSON.stringify(rawHopfield)) as Record<string, unknown>;
    ((badHopfield.record as Record<string, unknown>).parameters as Record<string, unknown>).noiseProbability = 0.9;
    expect(sanitizeHistoryEntries([badHopfield])).toEqual([]);

    // Tampered WAVES entry: entry-level summary no longer matches the record output.
    const badWaves = JSON.parse(JSON.stringify(rawWaves)) as Record<string, unknown>;
    (badWaves.summary as Record<string, unknown>).peakFrequencyHz = 42;
    expect(sanitizeHistoryEntries([badWaves])).toEqual([]);

    // Foreign model / laboratory mismatch entries are dropped.
    const foreign = JSON.parse(JSON.stringify(rawWaves)) as Record<string, unknown>;
    foreign.modelId = 'memora-stdp';
    expect(sanitizeHistoryEntries([foreign])).toEqual([]);
    const wrongLab = JSON.parse(JSON.stringify(rawStdp)) as Record<string, unknown>;
    wrongLab.laboratoryId = 'waves';
    expect(sanitizeHistoryEntries([wrongLab])).toEqual([]);

    // A valid mixed list survives sanitization in stored order.
    const cleaned = sanitizeHistoryEntries([rawWaves, rawHopfield, rawStdp, rawLif]);
    expect(cleaned.map((entry) => entry.modelId)).toEqual([
      'waves-synthetic-spectrum',
      'memora-hopfield',
      'memora-stdp',
      'neurogenesis-lif',
    ]);

    localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify({ state: { entries: [foreign, badWaves, rawHopfield, legacy] }, version: 0 }),
    );
    await useExperimentHistoryStore.persist.rehydrate();
    entries = useExperimentHistoryStore.getState().entries;
    expect(entries.map((entry) => entry.modelId)).toEqual(['memora-hopfield', 'neurogenesis-lif']);
  });

  it('only compares entries of the same model and resets selection across models', () => {
    const store = useExperimentHistoryStore.getState();
    const lifA = store.addRun(makeRun({}, 50, 1));
    const lifB = store.addRun(makeRun({ currentAmplitude: 1 }, 50, 2));
    const stdpA = store.addRun(makeStdpRun({}, 3));
    const stdpB = store.addRun(makeStdpRun({ preSpikeMs: 25 }, 4));
    const hopfield = store.addRun(makeHopfieldRun({}, 5));

    store.toggleCompare(lifA.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([lifA.id]);
    store.toggleCompare(lifB.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([lifA.id, lifB.id]);

    // Picking an entry of another model resets the selection to that entry.
    store.toggleCompare(stdpA.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([stdpA.id]);
    store.toggleCompare(stdpB.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([stdpA.id, stdpB.id]);
    store.toggleCompare(hopfield.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([hopfield.id]);
    // Two selections of the same model, then selecting one removes it; a different model resets again.
    store.toggleCompare(stdpA.id);
    store.toggleCompare(stdpB.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([stdpA.id, stdpB.id]);
    store.toggleCompare(stdpA.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([stdpB.id]);
    store.toggleCompare(lifA.id);
    expect(useExperimentHistoryStore.getState().comparedIds).toEqual([lifA.id]);
  });
});
