import { beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import { ENGINE_SPEC_VERSION } from '@/engine/core';
import type { SimulationParameters } from '@/engine/core';
import {
  clonedDefaultParameters,
  createExperimentId,
  executeExperiment,
  exportExperimentJson,
  getExperimentAdapter,
  MAX_IMPORT_CHARS,
  MAX_SAVED_EXPERIMENTS,
  parseExperimentImport,
  sanitizeStoredExperiments,
  type ExperimentRecord,
} from '@/experiments';
import {
  EXPERIMENT_LIBRARY_STORAGE_KEY,
  EXPERIMENT_LIBRARY_SCHEMA_VERSION,
  migratePersistedLibrary,
  useExperimentLibraryStore,
} from '@/stores/experimentLibraryStore';
import { HISTORY_STORAGE_KEY } from '@/stores/experimentHistoryStore';

function stamp(second: number): string {
  return new Date(Date.UTC(2026, 11, 28, 12, 0, second)).toISOString();
}

function makeRecord(overrides?: { id?: string; second?: number; modelId?: string; params?: Record<string, unknown> }): ExperimentRecord {
  const modelId = overrides?.modelId ?? 'neurogenesis-lif';
  const adapter = getExperimentAdapter(modelId)!;
  const parameters = { ...clonedDefaultParameters(modelId), ...(overrides?.params ?? {}) } as SimulationParameters;
  const settings = adapter.defaultSettings(parameters);
  const { record } = executeExperiment(
    {
      title: 'LIF current amplitude check',
      researchQuestion: 'How does current amplitude change spike output?',
      description: 'Baseline configuration for export tests.',
      modelId,
      parameters,
      settings,
      initialCondition: adapter.defaultInitialValue(parameters),
    },
    {
      id: overrides?.id ?? 'exp-export-1',
      createdAt: stamp(overrides?.second ?? 0),
      executedAt: stamp(overrides?.second ?? 0),
      computeTimeMs: 1.25,
      appVersion: APP_VERSION,
      origin: 'local',
    },
  );
  return record;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function envelopeOf(record: ExperimentRecord): any {
  return JSON.parse(exportExperimentJson(record, stamp(99)));
}

beforeEach(() => {
  useExperimentLibraryStore.setState({ experiments: [] });
  localStorage.clear();
});

describe('experiment JSON export and import', () => {
  it('exports a self-describing versioned envelope and round-trips without executing', () => {
    const record = makeRecord();
    const text = exportExperimentJson(record, stamp(99));
    const envelope = JSON.parse(text);
    expect(envelope.format).toBe('neuroverse.experiment');
    expect(envelope.exportSchemaVersion).toBe(1);
    expect(envelope.exportedAt).toBe(stamp(99));
    expect(envelope.application).toEqual({ name: 'NEUROVERSE', version: APP_VERSION });
    expect(envelope.engineSpecVersion).toBe(ENGINE_SPEC_VERSION);
    expect(envelope.experiment.modelId).toBe(record.modelId);
    expect(envelope.experiment.modelVersion).toBe(record.modelVersion);
    expect(envelope.experiment.parameters).toEqual(record.parameters);
    expect(envelope.experiment.initialConditions).toEqual(record.initialConditions);
    expect(envelope.experiment.settings).toEqual(record.settings);
    expect(envelope.experiment.seed).toBe(record.seed);
    expect(envelope.experiment.randomness).toBe(record.randomness);
    expect(envelope.experiment.references).toEqual([...record.references]);
    expect(envelope.experiment.limitations).toEqual([...record.limitations]);
    expect(envelope.experiment.summary).toEqual(record.summary);
    expect(envelope.experiment.output).toEqual(record.output);

    // Storage and stores untouched: parsing must not import or run anything.
    localStorage.setItem('test-marker', 'unchanged');
    const result = parseExperimentImport(text, stamp(100));
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.record).toBeDefined();
    const imported = result.record!;
    expect(imported.id).toBe(record.id);
    expect(imported.origin).toBe('imported');
    expect(imported.importedAt).toBe(stamp(100));
    expect(imported.exportedAt).toBe(stamp(99));
    expect(imported.createdAt).toBe(record.createdAt);
    expect(imported.execution.executedAt).toBe(record.execution.executedAt);
    expect(imported.execution.computeTimeMs).toBe(record.execution.computeTimeMs);
    expect(imported.summary).toEqual(record.summary);
    expect(imported.output).toEqual(record.output);
    expect(imported.parameters).toEqual(record.parameters);
    expect(result.warnings.join(' ')).toMatch(/not recomputed on import/i);
    expect(localStorage.getItem('test-marker')).toBe('unchanged');
    expect(localStorage.getItem(EXPERIMENT_LIBRARY_STORAGE_KEY)).toBeNull();
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(0);
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
  });

  it('rejects a seed that disagrees with the seeded parameter and randomness that disagrees with the summary', () => {
    const ddm = makeRecord({ modelId: 'cognition-ddm', id: 'exp-ddm-seed', params: { trialCount: 20, seed: 42 } });
    expect(ddm.randomness).toBe('seeded');
    expect(ddm.seed).toBe(42);

    const seedEnvelope = envelopeOf(ddm);
    seedEnvelope.experiment.seed = 43;
    const seedResult = parseExperimentImport(JSON.stringify(seedEnvelope));
    expect(seedResult.ok).toBe(false);
    expect(seedResult.errors.join(' ')).toMatch(/Seed does not agree with the seeded parameter/i);

    const randomnessEnvelope = envelopeOf(ddm);
    randomnessEnvelope.experiment.randomness = 'deterministic';
    randomnessEnvelope.experiment.seed = 0;
    randomnessEnvelope.experiment.parameters.seed = 0;
    const randomnessResult = parseExperimentImport(JSON.stringify(randomnessEnvelope));
    expect(randomnessResult.ok).toBe(false);
    expect(randomnessResult.errors.join(' ')).toMatch(/Randomness metadata does not agree with the stored result summary/i);

    // A seeded record whose configuration would consume no randomness is internally inconsistent.
    const noiseEnvelope = envelopeOf(ddm);
    noiseEnvelope.experiment.parameters.noiseSigma = 0;
    const noiseResult = parseExperimentImport(JSON.stringify(noiseEnvelope));
    expect(noiseResult.ok).toBe(false);
    expect(noiseResult.errors.join(' ')).toMatch(/Randomness metadata does not agree with whether the configured seed is consumed/i);
  });

  it('round-trips a seeded model and preserves seeded metadata', () => {
    const record = makeRecord({ modelId: 'cognition-ddm', id: 'exp-ddm', params: { trialCount: 20 } });
    expect(record.randomness).toBe('seeded');
    const result = parseExperimentImport(exportExperimentJson(record));
    expect(result.ok).toBe(true);
    expect(result.record?.seed).toBe(record.seed);
    expect(result.record?.randomness).toBe('seeded');
    expect(result.record?.parameters.seed).toBe(record.seed);
    expect(result.record?.summary).toEqual(record.summary);
  });

  it('rejects malformed files and envelope errors with clear messages', () => {
    const record = makeRecord();
    const cases: { text: string; pattern: RegExp }[] = [];
    cases.push({ text: '', pattern: /empty/i });
    cases.push({ text: '{not json', pattern: /not valid JSON/i });
    cases.push({ text: '[]', pattern: /JSON object/i });
    cases.push({ text: JSON.stringify({ format: 'other', exportSchemaVersion: 1 }), pattern: /Not a NEUROVERSE experiment export/i });
    cases.push({ text: JSON.stringify({ ...envelopeOf(record), exportSchemaVersion: 2 }), pattern: /Unsupported export schema version/i });
    cases.push({ text: JSON.stringify({ ...envelopeOf(record), exportedAt: 'yesterday' }), pattern: /export timestamp/i });
    cases.push({ text: JSON.stringify({ ...envelopeOf(record), application: { name: 'OTHER', version: '1.0.0' } }), pattern: /Application compatibility metadata/i });
    cases.push({ text: JSON.stringify({ ...envelopeOf(record), engineSpecVersion: 'v2' }), pattern: /Engine specification version/i });
    cases.push({ text: 'x'.repeat(MAX_IMPORT_CHARS + 1), pattern: /import limit/i });
    for (const testCase of cases) {
      const result = parseExperimentImport(testCase.text);
      expect(result.ok, testCase.text.slice(0, 80)).toBe(false);
      expect(result.record).toBeUndefined();
      expect(result.errors.join(' ')).toMatch(testCase.pattern);
    }
  });

  it('rejects missing or tampered fields, invalid parameters, and mislabelled model data', () => {
    const record = makeRecord();
    const mutations: { name: string; mutate: (envelope: ReturnType<typeof envelopeOf>) => void; pattern: RegExp }[] = [
      { name: 'missing title', mutate: (e) => delete e.experiment.title, pattern: /Missing required field.*title/i },
      { name: 'unsupported experiment schema', mutate: (e) => { e.experiment.schemaVersion = 2; }, pattern: /Unsupported experiment schema version/i },
      { name: 'empty title', mutate: (e) => { e.experiment.title = '   '; }, pattern: /Title is required/i },
      { name: 'empty question', mutate: (e) => { e.experiment.researchQuestion = ''; }, pattern: /Research question or hypothesis is required/i },
      { name: 'bad timestamp', mutate: (e) => { e.experiment.createdAt = 'not-a-date'; }, pattern: /createdAt must be an ISO/i },
      { name: 'bad seed', mutate: (e) => { e.experiment.seed = -1; }, pattern: /Seed must be a non-negative integer/i },
      { name: 'bad randomness', mutate: (e) => { e.experiment.randomness = 'random'; }, pattern: /Randomness must be/i },
      { name: 'string parameter', mutate: (e) => { e.experiment.parameters.currentAmplitude = 'loud'; }, pattern: /must be a finite number/i },
      { name: 'out of range / crossing parameters', mutate: (e) => { e.experiment.parameters.threshold = -100; }, pattern: /Threshold must be greater/i },
      { name: 'invalid dt', mutate: (e) => { e.experiment.settings.dt = 0; }, pattern: /Timestep must be greater than zero/i },
      { name: 'wrong laboratory', mutate: (e) => { e.experiment.laboratoryId = 'memora'; }, pattern: /does not match model/i },
      { name: 'null output wrong type', mutate: (e) => { e.experiment.output = 'none'; }, pattern: /Result output must be null or a JSON-safe object/i },
      { name: 'tampered summary', mutate: (e) => { e.experiment.summary.sampleCount = 0; }, pattern: /summary does not match this model version/i },
      { name: 'tampered output', mutate: (e) => { e.experiment.output.timesMs = []; }, pattern: /output data does not match/i },
      { name: 'non-json summary value', mutate: (e) => { e.experiment.summary.spikeCount = 'many'; }, pattern: /summary does not match|Summary must/i },
      { name: 'known model marked archived', mutate: (e) => { e.experiment.execution.status = 'archived'; }, pattern: /Only imports of unavailable model versions may be archived/i },
    ];
    for (const testCase of mutations) {
      const envelope = envelopeOf(record);
      testCase.mutate(envelope);
      const result = parseExperimentImport(JSON.stringify(envelope));
      expect(result.ok, testCase.name).toBe(false);
      expect(result.record, testCase.name).toBeUndefined();
      expect(result.errors.join(' '), testCase.name).toMatch(testCase.pattern);
    }
  });

  it('preserves unavailable model versions as archived imports and warns without recomputing', () => {
    const record = makeRecord();
    const unknown = envelopeOf(record);
    unknown.experiment.modelId = 'legacy-neuron';
    unknown.experiment.modelVersion = '9.9.9';
    unknown.experiment.laboratoryId = 'legacy';
    const unknownResult = parseExperimentImport(JSON.stringify(unknown), stamp(101));
    expect(unknownResult.ok).toBe(true);
    expect(unknownResult.record?.execution.status).toBe('archived');
    expect(unknownResult.record?.origin).toBe('imported');
    expect(unknownResult.record?.archivedReason).toMatch(/legacy-neuron.*not available in this build/i);
    expect(unknownResult.record?.summary).toEqual(record.summary);
    expect(unknownResult.record?.output).toEqual(record.output);
    expect(unknownResult.warnings.join(' ')).toMatch(/archived and cannot be recomputed/i);

    const oldVersion = envelopeOf(record);
    oldVersion.experiment.modelVersion = '0.0.1';
    const versionResult = parseExperimentImport(JSON.stringify(oldVersion), stamp(102));
    expect(versionResult.ok).toBe(true);
    expect(versionResult.record?.execution.status).toBe('archived');
    expect(versionResult.record?.archivedReason).toMatch(/v0\.0\.1 is not installed in this build/i);
    expect(versionResult.record?.archivedReason).toMatch(new RegExp(`installed v${getExperimentAdapter(record.modelId)!.modelVersion.replace(/\./g, '\\.')}`));
    // The archived record is kept but comparison and recomputation are unavailable.
    expect(versionResult.record?.execution.executedAt).toBe(record.execution.executedAt);
    expect(versionResult.warnings.length).toBeGreaterThan(0);
  });

  it('warns on older application and engine metadata', () => {
    const envelope = envelopeOf(makeRecord());
    envelope.application.version = '0.4.0';
    envelope.engineSpecVersion = '0.1.0';
    envelope.experiment.execution.appVersion = '0.4.0';
    envelope.experiment.execution.engineVersion = '0.1.0';
    const result = parseExperimentImport(JSON.stringify(envelope));
    expect(result.ok).toBe(true);
    const warnings = result.warnings.join(' ');
    expect(warnings).toMatch(/application version 0\.4\.0/i);
    expect(warnings).toMatch(/engine spec 0\.1\.0/i);
    expect(warnings).toMatch(/bit-identical output is not guaranteed/i);
  });
});

describe('DISCOVERY experiment library store and retention policy', () => {
  it('stores separate versioned records, enforces 24, rejects duplicate IDs, replaces, removes, and clears', () => {
    const store = useExperimentLibraryStore.getState();
    const records = Array.from({ length: MAX_SAVED_EXPERIMENTS + 1 }, (_, index) =>
      makeRecord({ id: `exp-cap-${index}`, second: index }),
    );
    for (let index = 0; index < MAX_SAVED_EXPERIMENTS; index += 1) {
      expect(store.addExperiment(records[index]!).ok).toBe(true);
    }
    const experiments = useExperimentLibraryStore.getState().experiments;
    expect(experiments).toHaveLength(24);
    const full = store.addExperiment(records[MAX_SAVED_EXPERIMENTS]!);
    expect(full.ok).toBe(false);
    expect(full.message).toMatch(/library is full \(24 experiments\)/i);
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(24);

    // Duplicate IDs are rejected rather than overwriting provenance.
    const duplicate = store.addExperiment(records[0]!);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.message).toMatch(/already in the library/i);

    const replacement: ExperimentRecord = { ...records[0]!, title: 'Replaced title', updatedAt: stamp(50) };
    expect(store.replaceExperiment(replacement)).toBe(true);
    expect(useExperimentLibraryStore.getState().experiments.find((item) => item.id === replacement.id)?.title).toBe('Replaced title');
    expect(store.replaceExperiment({ ...replacement, id: 'does-not-exist' })).toBe(false);

    store.removeExperiment('exp-cap-0');
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(23);
    expect(store.addExperiment(records[MAX_SAVED_EXPERIMENTS]!).ok).toBe(true);
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(24);
    expect(store.addExperiment(records[MAX_SAVED_EXPERIMENTS]!).ok).toBe(false);

    // Persisted schema and key are separate from run history.
    const persisted = JSON.parse(localStorage.getItem(EXPERIMENT_LIBRARY_STORAGE_KEY) ?? '{}');
    expect(persisted.version).toBe(EXPERIMENT_LIBRARY_SCHEMA_VERSION);
    expect(persisted.state.experiments).toHaveLength(24);
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();

    store.clearLibrary();
    expect(useExperimentLibraryStore.getState().experiments).toHaveLength(0);
  });

  it('sanitises stored library data, drops tampered records, deduplicates IDs, and regenerates archived metadata for old versions', () => {
    const validA = makeRecord({ id: 'exp-a', second: 1 });
    const validB = makeRecord({ id: 'exp-b', second: 2 });
    const tampered = JSON.parse(JSON.stringify(validA)) as ExperimentRecord;
    (tampered.parameters as Record<string, unknown>).threshold = -100;
    const duplicateId = { ...validB, id: 'exp-a', title: 'Duplicate ID' };
    const sanitized = sanitizeStoredExperiments([validA, tampered, duplicateId, validB, 'nonsense', null]);
    expect(sanitized.map((item) => item.id)).toEqual(['exp-a', 'exp-b']);
    expect(sanitized[1]!.title).toBe(validB.title);

    const oldVersion = JSON.parse(JSON.stringify(validA)) as ExperimentRecord;
    (oldVersion as unknown as { modelVersion: string }).modelVersion = '0.0.1';
    const migrated = migratePersistedLibrary({ experiments: [oldVersion] });
    expect(migrated.experiments).toHaveLength(1);
    expect(migrated.experiments[0]!.execution.status).toBe('archived');
    expect(migrated.experiments[0]!.archivedReason).toMatch(/not installed in this build/i);

    expect(migratePersistedLibrary(null).experiments).toEqual([]);
    expect(migratePersistedLibrary({ experiments: 'bad' }).experiments).toEqual([]);

    // Overlong lists are capped at 24.
    const many = Array.from({ length: 30 }, (_, index) => makeRecord({ id: `exp-many-${index}`, second: index }));
    expect(sanitizeStoredExperiments(many)).toHaveLength(MAX_SAVED_EXPERIMENTS);
  });

  it('creates unique experiment IDs', () => {
    const existing = [makeRecord({ id: 'exp-abc' })];
    const fresh = createExperimentId(existing);
    expect(fresh).not.toBe('exp-abc');
    expect(fresh).toMatch(/^exp-/);
    expect(createExperimentId([{ ...existing[0]!, id: fresh }])).not.toBe(fresh);
  });
});
