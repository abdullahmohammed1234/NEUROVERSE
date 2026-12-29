import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHALLENGES,
  CHALLENGE_IDS,
  CHALLENGE_SCHEMA_VERSION,
  CHALLENGE_STORAGE_KEY,
  attemptFromOutcome,
  challengeCatalogueIssues,
  getChallenge,
  getChallengeStatus,
  listChallenges,
  migratePersistedChallenges,
  runChallenge,
  sanitizeChallengeAttempt,
  sanitizeChallengeProgress,
  useChallengeStore,
  type ChallengeConfig,
  type ChallengeId,
} from '@/challenges';
import { getReference } from '@/research/referenceRegistry';

const SOLUTIONS: Record<ChallengeId, ChallengeConfig> = {
  'make-neuron-fire': { currentAmplitude: 2.5, membraneResistance: 10, membraneTimeConstant: 20 },
  'discover-stdp-window': { preSpikeMs: 20, postSpikeMs: 30, aPlus: 0.05, aMinus: 0.05 },
  'recover-memory': { noiseProbability: 0.1, seed: 1, iterationLimit: 30, updateMode: 'asynchronous' },
  'decode-decision': { driftRate: 2, boundarySeparation: 1.2, noiseSigma: 1 },
  'restore-circuit-balance': {
    dopamineModulation: 0.35,
    directPathwayGain: 1,
    indirectPathwayGain: 1,
    subthalamicDrive: 1,
  },
  'recover-signal': { noiseLevelMv: 0.5, filterMode: 'bandpass', filterLowHz: 8, filterHighHz: 13 },
  'explore-clearance': {
    releaseMagnitude: 8,
    releaseDurationMs: 50,
    clearanceRatePerS: 3,
    receptorKd: 0.4,
  },
  'train-network': { learningRate: 0.5, epochs: 800, activation: 'tanh', initSeed: 7 },
};

beforeEach(() => {
  useChallengeStore.setState({ progress: {} });
  localStorage.clear();
});

describe('NEUROCHALLENGES catalogue', () => {
  it('defines all eight challenges with complete metadata and verified references', () => {
    const challenges = listChallenges();
    expect(challenges).toHaveLength(8);
    expect(challenges.map((challenge) => challenge.id)).toEqual([...CHALLENGE_IDS]);
    expect(challengeCatalogueIssues()).toEqual([]);

    for (const challenge of challenges) {
      expect(getChallenge(challenge.id)).toBe(challenge);
      expect(challenge.title.length).toBeGreaterThan(5);
      expect(challenge.difficulty).toMatch(/Introductory|Intermediate/);
      expect(challenge.topic.length).toBeGreaterThan(5);
      expect(challenge.researchQuestion.length).toBeGreaterThan(15);
      expect(challenge.background.length).toBeGreaterThan(30);
      expect(challenge.instructions.length).toBeGreaterThanOrEqual(3);
      expect(challenge.constraints.length).toBeGreaterThanOrEqual(2);
      expect(challenge.objective.length).toBeGreaterThan(20);
      expect(challenge.solutionExplanation.length).toBeGreaterThan(30);
      expect(challenge.fields.length, challenge.id).toBeGreaterThanOrEqual(3);
      expect(challenge.limitations.length, challenge.id).toBeGreaterThanOrEqual(2);
      expect(challenge.references.length, challenge.id).toBeGreaterThanOrEqual(2);
      for (const referenceId of challenge.references) {
        expect(getReference(referenceId), `${challenge.id} reference ${referenceId}`).toBeDefined();
      }
      expect(challenge.modelId).toMatch(/^[a-z0-9-]+$/);
      expect(challenge.modelVersion).toMatch(/^\d+\.\d+\.\d+$/);
      expect(challenge.laboratoryId.length).toBeGreaterThan(2);
      for (const field of challenge.fields) {
        if (field.kind === 'number') {
          expect(typeof field.min, `${challenge.id}.${field.key} min`).toBe('number');
          expect(typeof field.max, `${challenge.id}.${field.key} max`).toBe('number');
          expect(field.max as number).toBeGreaterThan(field.min as number);
          expect(typeof field.defaultValue).toBe('number');
        } else {
          expect(field.options?.length, `${challenge.id}.${field.key} options`).toBeGreaterThanOrEqual(2);
          expect(field.options?.some((option) => option.value === field.defaultValue)).toBe(true);
        }
      }
    }
  });
});

describe('NEUROCHALLENGES validators — actual engine outputs, pass and fail', () => {
  it('starting configurations fail and produce real metrics, criteria, explanations, and charts', () => {
    for (const challenge of CHALLENGES) {
      const outcome = runChallenge(challenge.id);
      expect(outcome.challengeId).toBe(challenge.id);
      expect(outcome.modelId).toBe(challenge.modelId);
      expect(outcome.modelVersion).toBe(challenge.modelVersion);
      expect(outcome.config).toEqual(challenge.startingConfiguration);
      expect(outcome.evaluation.passed, `${challenge.id} starting config should fail`).toBe(false);
      expect(outcome.evaluation.criteria.length, challenge.id).toBeGreaterThanOrEqual(1);
      expect(outcome.evaluation.criteria.some((item) => !item.met), challenge.id).toBe(true);
      expect(outcome.evaluation.explanation.length, challenge.id).toBeGreaterThan(40);
      expect(outcome.evaluation.explanation, challenge.id).not.toMatch(/undefined|NaN/);
      expect(outcome.evaluation.guidance.length, challenge.id).toBeGreaterThanOrEqual(2);
      expect(outcome.metrics.length, challenge.id).toBeGreaterThanOrEqual(4);
      expect(outcome.metrics.every((metric) => metric.value.length > 0 && !/undefined|NaN/.test(metric.value)), challenge.id).toBe(true);
      expect(outcome.series.length, challenge.id).toBeGreaterThanOrEqual(1);
      for (const series of outcome.series) {
        expect(series.points.length, `${challenge.id} ${series.label}`).toBeGreaterThan(0);
        expect(series.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
        expect(series.points.length).toBeLessThanOrEqual(240);
      }
      expect(Number.isFinite(outcome.computationMs)).toBe(true);
      expect(Number.isNaN(Date.parse(outcome.ranAt))).toBe(false);
    }
  });

  it('known solution configurations pass every explicit objective function with actual values', () => {
    for (const challenge of CHALLENGES) {
      const solution = SOLUTIONS[challenge.id];
      expect(challenge.validateConfig(solution).valid, `${challenge.id} solution validates`).toBe(true);
      const outcome = runChallenge(challenge.id, solution);
      expect(outcome.evaluation.passed, `${challenge.id} solution should pass: ${outcome.evaluation.explanation}`).toBe(true);
      expect(outcome.evaluation.headline.length).toBeGreaterThan(5);
      expect(outcome.evaluation.criteria.every((item) => item.met), challenge.id).toBe(true);
      expect(outcome.evaluation.explanation, challenge.id).not.toMatch(/undefined|NaN/);
      expect(outcome.evaluation.guidance.length, challenge.id).toBeGreaterThanOrEqual(2);
      expect(outcome.metrics.some((metric) => /%|\d/.test(metric.value)), challenge.id).toBe(true);
    }
  });

  it('validates challenge-specific evidence in the evaluation and rejects invalid configurations before execution', () => {
    const lif = runChallenge('make-neuron-fire', SOLUTIONS['make-neuron-fire']);
    expect(lif.evaluation.explanation).toMatch(/recorded \d+ spikes/i);
    expect(lif.metrics.find((metric) => metric.label === 'Spike count')?.value).toMatch(/^\d+$/);

    const stdp = runChallenge('discover-stdp-window', SOLUTIONS['discover-stdp-window']);
    expect(stdp.metrics.find((metric) => metric.label === 'Single-pair classification')?.value).toBe('potentiation');
    expect(stdp.metrics.find((metric) => metric.label === 'Single-pair Δt')?.value).toBe('+10 ms');

    const hopfield = runChallenge('recover-memory', SOLUTIONS['recover-memory']);
    expect(hopfield.metrics.find((metric) => metric.label === 'Exact recall')?.value).toBe('Yes');
    expect(Number(hopfield.metrics.find((metric) => metric.label === 'Cue bit errors')?.value)).toBeGreaterThan(0);

    const ddm = runChallenge('decode-decision', SOLUTIONS['decode-decision']);
    expect(ddm.evaluation.explanation).toMatch(/timeouts are counted as timeouts/i);

    const bg = runChallenge('restore-circuit-balance', SOLUTIONS['restore-circuit-balance']);
    expect(bg.evaluation.explanation).toMatch(/not a clinical target/i);

    const waves = runChallenge('recover-signal', SOLUTIONS['recover-signal']);
    expect(waves.evaluation.explanation).toMatch(/not EEG|synthetic/i);
    expect(waves.metrics.find((metric) => metric.label === 'Dominant peak')?.value).toBe('10 Hz');

    const neurochem = runChallenge('explore-clearance', SOLUTIONS['explore-clearance']);
    expect(neurochem.evaluation.explanation).toMatch(/arbitrary model units/i);

    const artificial = runChallenge('train-network', SOLUTIONS['train-network']);
    expect(artificial.evaluation.explanation).toMatch(/four XOR teaching samples/i);

    // Invalid values are rejected by the real model validation before any run.
    expect(() => runChallenge('make-neuron-fire', { currentAmplitude: Number.NaN, membraneResistance: 10, membraneTimeConstant: 20 })).toThrow(/Invalid configuration/i);
    expect(() => runChallenge('discover-stdp-window', { preSpikeMs: -10, postSpikeMs: 30, aPlus: 0.05, aMinus: 0.05 })).toThrow(/Invalid configuration/i);
    expect(() => runChallenge('recover-memory', { noiseProbability: 0.9, seed: 1, iterationLimit: 10, updateMode: 'asynchronous' })).toThrow(/Invalid configuration/i);
    expect(() => runChallenge('decode-decision', { driftRate: 0, boundarySeparation: 0.01, noiseSigma: 1 })).toThrow(/Invalid configuration/i);
    expect(() => runChallenge('restore-circuit-balance', { dopamineModulation: 9, directPathwayGain: 1, indirectPathwayGain: 1, subthalamicDrive: 1 })).toThrow(/Invalid configuration/i);
    expect(() => runChallenge('recover-signal', { noiseLevelMv: 0.5, filterMode: 'bandpass', filterLowHz: 13, filterHighHz: 8 })).toThrow(/Invalid configuration/i);
    expect(() => runChallenge('explore-clearance', { releaseMagnitude: 8, releaseDurationMs: 50, clearanceRatePerS: 0, receptorKd: 0.4 })).toThrow(/Invalid configuration/i);
    expect(() => runChallenge('train-network', { learningRate: 0.5, epochs: 0, activation: 'tanh', initSeed: 7 })).toThrow(/Invalid configuration/i);
    expect(() => runChallenge('no-such-challenge')).toThrow(/Unknown NEUROCHALLENGE/i);
  });

  it('enforces challenge-specific constraints on actual outcomes (zero noise and zero-corruption shortcuts do not pass)', () => {
    const zeroNoiseWaves = runChallenge('recover-signal', {
      noiseLevelMv: 0,
      filterMode: 'bandpass',
      filterLowHz: 8,
      filterHighHz: 13,
    });
    expect(zeroNoiseWaves.evaluation.passed).toBe(false);
    expect(zeroNoiseWaves.evaluation.criteria.find((item) => item.label.includes('noise'))?.met).toBe(false);
    expect(zeroNoiseWaves.metrics.find((metric) => metric.label === 'Dominant peak')?.value).toBe('10 Hz');

    const zeroCorruption = runChallenge('recover-memory', {
      noiseProbability: 0,
      seed: 1,
      iterationLimit: 30,
      updateMode: 'asynchronous',
    });
    expect(zeroCorruption.evaluation.passed).toBe(false);
    expect(zeroCorruption.evaluation.criteria.find((item) => item.label.includes('corrupted'))?.met).toBe(false);

    const wrongFilter = runChallenge('recover-signal', {
      noiseLevelMv: 0.5,
      filterMode: 'bandstop',
      filterLowHz: 8,
      filterHighHz: 13,
    });
    expect(wrongFilter.evaluation.passed).toBe(false);
  });
});

describe('NEUROCHALLENGES progress store and sanitization', () => {
  it('tracks in-progress, attempted, completed, revisit, and reset states', () => {
    const store = useChallengeStore.getState();
    const id = 'make-neuron-fire';
    expect(getChallengeStatus(store.progress, id)).toBe('not-started');

    store.markStarted(id);
    expect(getChallengeStatus(useChallengeStore.getState().progress, id)).toBe('in-progress');
    expect(useChallengeStore.getState().progress[id]?.attempts).toBe(0);

    const failed = runChallenge(id);
    const failedAttempt = attemptFromOutcome(failed);
    const afterFail = useChallengeStore.getState().recordAttempt(failedAttempt);
    expect(afterFail.status).toBe('attempted');
    expect(afterFail.attempts).toBe(1);
    expect(afterFail.passed).toBe(false);
    expect(afterFail.lastAttempt?.passed).toBe(false);
    expect(afterFail.completedAt).toBeNull();

    const passed = runChallenge(id, SOLUTIONS[id]);
    const afterPass = useChallengeStore.getState().recordAttempt(attemptFromOutcome(passed));
    expect(afterPass.status).toBe('completed');
    expect(afterPass.attempts).toBe(2);
    expect(afterPass.passed).toBe(true);
    expect(afterPass.completedAt).toBeTruthy();
    expect(getChallengeStatus(useChallengeStore.getState().progress, id)).toBe('completed');

    // Revisit: a later failing attempt does not remove best-passed completion.
    const revisit = useChallengeStore.getState().recordAttempt(failedAttempt);
    expect(revisit.status).toBe('completed');
    expect(revisit.passed).toBe(true);
    expect(revisit.attempts).toBe(3);
    expect(revisit.lastAttempt?.passed).toBe(false);
    expect(revisit.completedAt).toBe(afterPass.completedAt);

    // Reset returns to not-started.
    useChallengeStore.getState().resetChallenge(id);
    expect(getChallengeStatus(useChallengeStore.getState().progress, id)).toBe('not-started');
    expect(useChallengeStore.getState().progress[id]).toBeUndefined();

    useChallengeStore.getState().markStarted('recover-memory');
    useChallengeStore.getState().recordAttempt(attemptFromOutcome(runChallenge('recover-memory')));
    expect(Object.keys(useChallengeStore.getState().progress)).toContain('recover-memory');
    useChallengeStore.getState().resetAll();
    expect(useChallengeStore.getState().progress).toEqual({});
  });

  it('persists compact progress under the versioned separate key', () => {
    const outcome = runChallenge('make-neuron-fire', SOLUTIONS['make-neuron-fire']);
    useChallengeStore.getState().recordAttempt(attemptFromOutcome(outcome));
    const raw = localStorage.getItem(CHALLENGE_STORAGE_KEY);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as { state: { progress: Record<string, { status: string; lastAttempt: Record<string, unknown> }> }; version: number };
    expect(parsed.version).toBe(CHALLENGE_SCHEMA_VERSION);
    expect(parsed.state.progress['make-neuron-fire']?.status).toBe('completed');
    expect(parsed.state.progress['make-neuron-fire']?.lastAttempt).toBeTruthy();
    // Compact: no raw sample arrays or chart series are persisted.
    expect(parsed.state.progress['make-neuron-fire']?.lastAttempt).not.toHaveProperty('series');
    expect(parsed.state.progress['make-neuron-fire']?.lastAttempt).not.toHaveProperty('raw');
  });

  it('sanitizes malformed persisted progress, attempts, status, and timestamps', () => {
    const now = '2026-12-29T12:00:00.000Z';
    const validAttempt = attemptFromOutcome(runChallenge('make-neuron-fire', SOLUTIONS['make-neuron-fire']));
    const sanitized = sanitizeChallengeProgress({
      'make-neuron-fire': {
        challengeId: 'make-neuron-fire',
        status: 'attempted', // inconsistent with passed=true; recomputed to completed
        attempts: 2,
        passed: true,
        startedAt: now,
        completedAt: null,
        updatedAt: now,
        lastAttempt: validAttempt,
      },
      'recover-memory': {
        challengeId: 'recover-memory',
        status: 'completed',
        attempts: -4,
        passed: true,
        updatedAt: now,
      },
      'decode-decision': {
        challengeId: 'wrong-id',
        attempts: 1,
        updatedAt: now,
      },
      'unknown-id': {
        challengeId: 'unknown-id',
        attempts: 1,
        updatedAt: now,
      },
      'train-network': {
        challengeId: 'train-network',
        attempts: 1,
        passed: false,
        startedAt: 'not a date',
        updatedAt: 'also bad',
        lastAttempt: validAttempt, // mismatched challenge ID
      },
    });
    expect(Object.keys(sanitized)).toEqual(['make-neuron-fire']);
    expect(sanitized['make-neuron-fire']?.status).toBe('completed');
    expect(sanitized['make-neuron-fire']?.completedAt).toBe(now);
    expect(sanitized['make-neuron-fire']?.lastAttempt?.challengeId).toBe('make-neuron-fire');

    expect(migratePersistedChallenges(null)).toEqual({ progress: {} });
    expect(migratePersistedChallenges({ progress: 'bad' })).toEqual({ progress: {} });
    expect(migratePersistedChallenges({ progress: sanitized })).toEqual({ progress: sanitized });

    expect(sanitizeChallengeAttempt({ ...validAttempt, challengeId: 'decode-decision' }, 'make-neuron-fire')).toBeNull();
    expect(sanitizeChallengeAttempt({ ...validAttempt, config: { currentAmplitude: Number.POSITIVE_INFINITY } })).toBeNull();
    expect(sanitizeChallengeAttempt({ ...validAttempt, metrics: 'bad' })).toBeNull();
    expect(sanitizeChallengeAttempt({ ...validAttempt, ranAt: 'not-a-date' })).toBeNull();
    expect(sanitizeChallengeAttempt({ ...validAttempt, passed: 'yes' })).toBeNull();

    // Store rejects malformed attempts and unknown IDs without corrupting existing progress.
    expect(() =>
      useChallengeStore.getState().recordAttempt({ ...validAttempt, challengeId: 'unknown' as ChallengeId }),
    ).toThrow(/Unknown challenge ID/i);
    expect(() =>
      useChallengeStore.getState().recordAttempt({ ...validAttempt, explanation: '' }),
    ).toThrow(/malformed/i);
    expect(useChallengeStore.getState().progress).toEqual({});
  });
});
