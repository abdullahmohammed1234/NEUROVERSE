import { describe, expect, it } from 'vitest';
import {
  DDM_EXPERIMENT_ID,
  DDM_MODEL_ID,
  DDM_MODEL_VERSION,
  DEFAULT_DDM_PARAMETERS,
  DEFAULT_DDM_SETTINGS,
  ddmModel,
  eulerMaruyamaStep,
  initializeDdmSimulation,
  nextStandardNormal,
  runDdmSimulation,
  startingEvidenceFor,
  summarizeDdmResult,
  summarizeDdmTrials,
  validateDdmConfiguration,
  validateDdmParameters,
  validateDdmSettings,
  type DdmParameters,
  type DdmTrialOutcome,
} from '@/engine';
import { mulberry32 } from '@/utils/random';

const deterministicParams: DdmParameters = {
  driftRate: 2,
  noiseSigma: 0,
  boundarySeparation: 1,
  startingPoint: 0.5,
  nonDecisionTimeMs: 250,
  trialCount: 1,
  seed: 0,
};

describe('drift diffusion model', () => {
  it('exposes a stable identity and validates its defaults', () => {
    expect(DDM_MODEL_ID).toBe('cognition-ddm');
    expect(DDM_MODEL_VERSION).toBe('1.0.0');
    expect(DDM_EXPERIMENT_ID).toBe('cognition-c01-drift-diffusion');
    expect(ddmModel.id).toBe(DDM_MODEL_ID);
    expect(validateDdmConfiguration(DEFAULT_DDM_PARAMETERS).valid).toBe(true);
    expect(validateDdmParameters(DEFAULT_DDM_PARAMETERS).valid).toBe(true);
    expect(validateDdmSettings(DEFAULT_DDM_PARAMETERS, DEFAULT_DDM_SETTINGS).valid).toBe(true);
    const result = runDdmSimulation(DEFAULT_DDM_PARAMETERS);
    expect(result.modelId).toBe(DDM_MODEL_ID);
    expect(result.modelVersion).toBe(DDM_MODEL_VERSION);
    expect(result.settings).toEqual(DEFAULT_DDM_SETTINGS);
    expect(result.completed).toBe(true);
  });

  it('implements the discrete Euler–Maruyama update equation exactly', () => {
    const v = 1.5;
    const sigma = 2;
    const dt = 0.01;
    const z = 0.5;
    const x = 0.2;
    expect(eulerMaruyamaStep(x, v, sigma, dt, z)).toBeCloseTo(
      x + v * dt + sigma * Math.sqrt(dt) * z,
      14,
    );
    expect(eulerMaruyamaStep(x, 2, 0, 0.5, 12345)).toBeCloseTo(x + 1, 14);
    expect(eulerMaruyamaStep(x, -1, 0, 0.5, -999)).toBeCloseTo(x - 0.5, 14);
  });

  it('generates documented seeded Gaussian draws with the Box–Muller transform', () => {
    const a = mulberry32(42);
    const first = nextStandardNormal(a);
    const second = nextStandardNormal(a);
    expect(first).toBeCloseTo(-1.2848381576290195, 12);
    expect(second).toBeCloseTo(-0.9453528099747296, 12);
    // Same seed reproduces the identical pair.
    const b = mulberry32(42);
    expect(nextStandardNormal(b)).toBe(first);
    expect(nextStandardNormal(b)).toBe(second);

    // Distribution sanity check: 20,000 seeded draws have mean ≈ 0 and variance ≈ 1.
    const random = mulberry32(123);
    let sum = 0;
    let sumSquares = 0;
    const count = 20000;
    for (let index = 0; index < count; index += 1) {
      const draw = nextStandardNormal(random);
      sum += draw;
      sumSquares += draw * draw;
    }
    const mean = sum / count;
    const variance = sumSquares / count - mean * mean;
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(variance).toBeGreaterThan(0.9);
    expect(variance).toBeLessThan(1.1);
  });

  it('follows the Euler–Maruyama equation step by step for trial 1 and is reproducible', () => {
    const params = { ...DEFAULT_DDM_PARAMETERS, trialCount: 1 };
    const result = runDdmSimulation(params);
    const data = result.data;
    const trajectory = data.firstTrialTrajectory;
    expect(trajectory.timesMs[0]).toBe(0);
    expect(trajectory.evidence[0]).toBe(0);
    expect(trajectory.timesMs[1]).toBe(1);
    // Independent replay of the documented random stream: two mulberry32 draws per step.
    const random = mulberry32(params.seed);
    const dtSeconds = 0.001;
    const v = params.driftRate;
    const sigma = params.noiseSigma;
    let expectedX = startingEvidenceFor(params.boundarySeparation, params.startingPoint);
    const stepsToCheck = Math.min(20, trajectory.evidence.length - 1);
    for (let step = 1; step <= stepsToCheck; step += 1) {
      const z = nextStandardNormal(random);
      expectedX = expectedX + v * dtSeconds + sigma * Math.sqrt(dtSeconds) * z;
      expect(trajectory.evidence[step]).toBeCloseTo(expectedX, 12);
      expect(trajectory.timesMs[step]).toBe(step);
    }
    expect(trajectory.evidence[1]).toBeCloseTo(-0.0597452250420322, 12);
    expect(trajectory.evidence[2]).toBeCloseTo(-0.10338724612143955, 12);
    // First trial outcome equals trials[0] and stats use all N trials.
    expect(data.trials).toHaveLength(1);
    expect(data.trials[0]?.choice).toBe(trajectory.choice);
    expect(data.trials[0]?.decisionTimeMs).toBe(trajectory.decisionTimeMs);
    // Reproducibility with the same seed.
    const repeated = runDdmSimulation(params);
    expect(summarizeDdmResult(repeated)).toEqual(summarizeDdmResult(result));
    expect(repeated.data.firstTrialTrajectory.evidence).toEqual(trajectory.evidence);
    // A different seed changes the trajectory.
    const other = runDdmSimulation({ ...params, seed: 43 });
    expect(other.data.firstTrialTrajectory.evidence).not.toEqual(trajectory.evidence);
  });

  it('handles zero-noise deterministic ramps, both boundaries, and reaction time', () => {
    const upper = runDdmSimulation({ ...deterministicParams, driftRate: 2 });
    const upperTrial = upper.data.trials[0];
    expect(upperTrial?.choice).toBe('upper');
    // x0 = 0, v = 2 ev/s → +1 ev after 0.5 s = 500 ms.
    expect(upperTrial?.decisionTimeMs).toBe(500);
    expect(upperTrial?.reactionTimeMs).toBe(750);
    expect(upperTrial?.steps).toBe(500);
    expect(upper.data.trials[0]?.finalEvidence).toBeGreaterThanOrEqual(1);
    expect(upper.data.trials[1 - 1]?.finalEvidence).toBeCloseTo(1, 9);
    expect(upper.data.firstTrialTrajectory.evidence).toHaveLength(501);
    expect(upper.data.firstTrialTrajectory.timesMs[500]).toBe(500);
    // Previous step stayed strictly inside the boundary.
    expect(upper.data.firstTrialTrajectory.evidence[499]).toBeLessThan(1);
    expect(upper.data.randomness).toBe('none');
    expect(upper.data.seedUsed).toBeNull();

    const lower = runDdmSimulation({ ...deterministicParams, driftRate: -2 });
    expect(lower.data.trials[0]?.choice).toBe('lower');
    expect(lower.data.trials[0]?.decisionTimeMs).toBe(500);
    expect(lower.data.trials[0]?.finalEvidence).toBeLessThanOrEqual(-1);
    expect(lower.data.randomness).toBe('none');

    // A different non-decision time shifts RT only.
    const slowTer = runDdmSimulation({ ...deterministicParams, nonDecisionTimeMs: 400 });
    expect(slowTer.data.trials[0]?.decisionTimeMs).toBe(500);
    expect(slowTer.data.trials[0]?.reactionTimeMs).toBe(900);
    expect(slowTer.data.firstTrialTrajectory.evidence).toEqual(upper.data.firstTrialTrajectory.evidence);
  });

  it('starts at x0 = (2z − 1)·a and respects starting-point bias', () => {
    expect(startingEvidenceFor(1.2, 0.5)).toBe(0);
    expect(startingEvidenceFor(1.2, 0.8)).toBeCloseTo(0.72, 12);
    expect(startingEvidenceFor(1.2, 0.2)).toBeCloseTo(-0.72, 12);

    // With zero drift and zero noise, biased starting points time out without being forced to a boundary.
    const biased = runDdmSimulation({
      ...deterministicParams,
      driftRate: 0,
      startingPoint: 0.8,
      trialCount: 3,
    });
    expect(biased.data.startingEvidence).toBeCloseTo(0.6, 12);
    expect(biased.data.trials.every((trial) => trial.choice === 'timeout')).toBe(true);
    expect(biased.data.trials[0]?.decisionTimeMs).toBeNull();
    expect(biased.data.trials[0]?.reactionTimeMs).toBeNull();
    expect(biased.data.trials[0]?.finalEvidence).toBeCloseTo(0.6, 12);
    expect(biased.data.firstTrialTrajectory.evidence).toHaveLength(2001);
    expect(biased.data.trials[0]?.steps).toBe(2000);

    // Noisy zero-drift trials choose the nearer boundary more often.
    const biasParams = {
      ...DEFAULT_DDM_PARAMETERS,
      driftRate: 0,
      noiseSigma: 1.2,
      boundarySeparation: 1.2,
      trialCount: 300,
      seed: 9,
    };
    const upperBias = summarizeDdmResult(runDdmSimulation({ ...biasParams, startingPoint: 0.8 }));
    const lowerBias = summarizeDdmResult(runDdmSimulation({ ...biasParams, startingPoint: 0.2 }));
    expect(upperBias.upperCount).toBeGreaterThan(upperBias.lowerCount);
    expect(lowerBias.lowerCount).toBeGreaterThan(lowerBias.upperCount);
    expect(upperBias.upperCount).toBeGreaterThan(lowerBias.upperCount);
  });

  it('shows positive and negative drift effects on choices', () => {
    const base = { ...DEFAULT_DDM_PARAMETERS, trialCount: 200, seed: 42 };
    const positive = summarizeDdmResult(runDdmSimulation({ ...base, driftRate: 2 }));
    const negative = summarizeDdmResult(runDdmSimulation({ ...base, driftRate: -2 }));
    expect(positive.upperCount).toBeGreaterThan(positive.lowerCount);
    expect(positive.upperProportion).toBeGreaterThan(0.6);
    expect(negative.lowerCount).toBeGreaterThan(negative.upperCount);
    expect(negative.lowerProportion).toBeGreaterThan(0.6);
    expect(positive.completedCount + positive.timeoutCount).toBe(200);
  });

  it('shows that noise, boundary separation, and non-decision time change distinct measures', () => {
    const base = { ...DEFAULT_DDM_PARAMETERS, trialCount: 250, seed: 42 };

    // More noise reduces the share of correct choices for a positive drift.
    const lowNoise = summarizeDdmResult(runDdmSimulation({ ...base, driftRate: 1, noiseSigma: 0.5 }));
    const highNoise = summarizeDdmResult(runDdmSimulation({ ...base, driftRate: 1, noiseSigma: 3 }));
    expect(lowNoise.upperProportion).toBeGreaterThan(highNoise.upperProportion);

    // Wider boundaries slow completed decisions.
    const narrow = summarizeDdmResult(runDdmSimulation({ ...base, driftRate: 2, noiseSigma: 1, boundarySeparation: 0.5 }));
    const wide = summarizeDdmResult(runDdmSimulation({ ...base, driftRate: 2, noiseSigma: 1, boundarySeparation: 2 }));
    expect(narrow.meanDecisionTimeMs).not.toBeNull();
    expect(wide.meanDecisionTimeMs).not.toBeNull();
    expect(narrow.meanDecisionTimeMs as number).toBeLessThan(wide.meanDecisionTimeMs as number);

    // Non-decision time shifts reaction time exactly, without changing choices or decision time.
    const shortTer = runDdmSimulation({ ...base, nonDecisionTimeMs: 100 });
    const longTer = runDdmSimulation({ ...base, nonDecisionTimeMs: 400 });
    expect(longTer.data.trials.map((trial) => trial.choice)).toEqual(shortTer.data.trials.map((trial) => trial.choice));
    expect(longTer.data.trials.map((trial) => trial.decisionTimeMs)).toEqual(
      shortTer.data.trials.map((trial) => trial.decisionTimeMs),
    );
    for (let index = 0; index < shortTer.data.trials.length; index += 1) {
      const shortTrial = shortTer.data.trials[index];
      const longTrial = longTer.data.trials[index];
      if (shortTrial?.reactionTimeMs !== null && longTrial?.reactionTimeMs !== null) {
        expect((longTrial.reactionTimeMs as number) - (shortTrial.reactionTimeMs as number)).toBeCloseTo(300, 9);
      }
    }
    const shortSummary = summarizeDdmResult(shortTer);
    const longSummary = summarizeDdmResult(longTer);
    expect((longSummary.meanReactionTimeMs as number) - (shortSummary.meanReactionTimeMs as number)).toBeCloseTo(300, 9);
    expect(longSummary.meanDecisionTimeMs).toBeCloseTo(shortSummary.meanDecisionTimeMs as number, 9);
  });

  it('treats timeouts honestly and excludes them from decision-time and reaction-time statistics', () => {
    const timeoutRun = runDdmSimulation({ ...deterministicParams, driftRate: 0, trialCount: 4 });
    const summary = summarizeDdmResult(timeoutRun);
    expect(summary.completedCount).toBe(0);
    expect(summary.timeoutCount).toBe(4);
    expect(summary.timeoutProportion).toBe(1);
    expect(summary.upperProportion).toBe(0);
    expect(summary.lowerProportion).toBe(0);
    expect(summary.upperProportionOfCompleted).toBeNull();
    expect(summary.meanDecisionTimeMs).toBeNull();
    expect(summary.medianDecisionTimeMs).toBeNull();
    expect(summary.meanReactionTimeMs).toBeNull();
    expect(summary.medianReactionTimeMs).toBeNull();
    expect(summary.firstTrialChoice).toBe('timeout');
    expect(summary.firstTrialDecisionTimeMs).toBeNull();
    expect(summary.firstTrialReactionTimeMs).toBeNull();
    expect(summary.firstTrialSteps).toBe(2000);
    // Timeout trials stay inside the boundaries and are never forced to one.
    for (const trial of timeoutRun.data.trials) {
      expect(trial.choice).toBe('timeout');
      expect(trial.decisionTimeMs).toBeNull();
      expect(trial.reactionTimeMs).toBeNull();
      expect(Math.abs(trial.finalEvidence)).toBeLessThan(1);
    }

    // Hand-computed statistics: a timeout is excluded from both time averages and medians.
    const trials: DdmTrialOutcome[] = [
      { trial: 1, choice: 'upper', steps: 100, decisionTimeMs: 100, reactionTimeMs: 300, finalEvidence: 1.1 },
      { trial: 2, choice: 'lower', steps: 200, decisionTimeMs: 200, reactionTimeMs: 400, finalEvidence: -1.05 },
      { trial: 3, choice: 'timeout', steps: 2000, decisionTimeMs: null, reactionTimeMs: null, finalEvidence: 0.4 },
      { trial: 4, choice: 'upper', steps: 300, decisionTimeMs: 300, reactionTimeMs: 500, finalEvidence: 1.2 },
    ];
    const stats = summarizeDdmTrials(trials);
    expect(stats).toEqual({
      trialCount: 4,
      completedCount: 3,
      upperCount: 2,
      lowerCount: 1,
      timeoutCount: 1,
      upperProportion: 0.5,
      lowerProportion: 0.25,
      timeoutProportion: 0.25,
      upperProportionOfCompleted: 2 / 3,
      meanDecisionTimeMs: 200,
      medianDecisionTimeMs: 200,
      meanReactionTimeMs: 400,
      medianReactionTimeMs: 400,
    });
    // Median of an even number of completed trials averages the middle pair.
    const evenStats = summarizeDdmTrials(trials.slice(0, 2));
    expect(evenStats.medianDecisionTimeMs).toBe(150);
    expect(evenStats.medianReactionTimeMs).toBe(350);
  });

  it('produces consistent multi-trial outcomes, statistics, and first-trial trajectory', () => {
    const result = runDdmSimulation(DEFAULT_DDM_PARAMETERS);
    const data = result.data;
    const summary = summarizeDdmResult(result);
    expect(data.trials).toHaveLength(100);
    expect(data.trials.map((trial) => trial.trial)).toEqual(Array.from({ length: 100 }, (_, index) => index + 1));
    expect(summary.completedCount).toBe(summary.upperCount + summary.lowerCount);
    expect(summary.upperCount + summary.lowerCount + summary.timeoutCount).toBe(100);
    expect(summary.upperProportion).toBeCloseTo(summary.upperCount / 100, 12);
    expect(summary.lowerProportion).toBeCloseTo(summary.lowerCount / 100, 12);
    expect(summary.timeoutProportion).toBeCloseTo(summary.timeoutCount / 100, 12);
    expect(summary.upperProportion + summary.lowerProportion + summary.timeoutProportion).toBeCloseTo(1, 12);
    expect(summary.meanDecisionTimeMs).not.toBeNull();
    expect(summary.medianDecisionTimeMs).not.toBeNull();
    expect(summary.meanReactionTimeMs).not.toBeNull();
    expect(summary.medianReactionTimeMs).not.toBeNull();

    let completed = 0;
    let sumDecision = 0;
    let sumReaction = 0;
    for (const trial of data.trials) {
      if (trial.choice === 'timeout') {
        expect(trial.decisionTimeMs).toBeNull();
        expect(trial.reactionTimeMs).toBeNull();
        expect(trial.steps).toBe(data.stepsPerTrial);
        continue;
      }
      completed += 1;
      expect(trial.decisionTimeMs).not.toBeNull();
      expect(trial.reactionTimeMs).not.toBeNull();
      const dt = trial.decisionTimeMs as number;
      expect(dt).toBeGreaterThan(0);
      expect(dt).toBeLessThanOrEqual(data.maxDurationMs);
      expect(trial.steps * data.dtMs).toBe(dt);
      expect(trial.reactionTimeMs).toBe(dt + data.nonDecisionTimeMs);
      if (trial.choice === 'upper') expect(trial.finalEvidence).toBeGreaterThanOrEqual(data.boundaryUpper);
      else expect(trial.finalEvidence).toBeLessThanOrEqual(data.boundaryLower);
      sumDecision += dt;
      sumReaction += trial.reactionTimeMs as number;
    }
    expect(completed).toBe(summary.completedCount);
    expect(summary.meanDecisionTimeMs).toBeCloseTo(sumDecision / completed, 9);
    expect(summary.meanReactionTimeMs).toBeCloseTo(sumReaction / completed, 9);
    expect(summary.meanReactionTimeMs as number).toBeGreaterThan(summary.meanDecisionTimeMs as number);

    // The displayed trajectory belongs to trial 1 only.
    const trajectory = data.firstTrialTrajectory;
    expect(trajectory.trial).toBe(1);
    expect(trajectory.choice).toBe(data.trials[0]?.choice);
    expect(trajectory.steps).toBe(data.trials[0]?.steps);
    expect(trajectory.evidence.length).toBe(data.trials[0]?.steps ? (data.trials[0]?.steps as number) + 1 : 0);
    expect(summary.firstTrialChoice).toBe(trajectory.choice);
    expect(summary.firstTrialDecisionTimeMs).toBe(data.trials[0]?.decisionTimeMs);
    expect(summary.firstTrialReactionTimeMs).toBe(data.trials[0]?.reactionTimeMs);
    // Regression for the documented default seed.
    expect(summary.upperCount).toBe(81);
    expect(summary.lowerCount).toBe(17);
    expect(summary.timeoutCount).toBe(2);
    expect(summary.firstTrialDecisionTimeMs).toBe(1256);
    expect(summary.firstTrialReactionTimeMs).toBe(1506);
  });

  it('validates every parameter and setting and guards runaway step counts', () => {
    const base = { ...DEFAULT_DDM_PARAMETERS };
    const cases: [Partial<DdmParameters>, string][] = [
      [{ driftRate: -10.5 }, 'driftRate'],
      [{ driftRate: 11 }, 'driftRate'],
      [{ driftRate: Number.NaN }, 'driftRate'],
      [{ noiseSigma: -0.1 }, 'noiseSigma'],
      [{ noiseSigma: 10.5 }, 'noiseSigma'],
      [{ boundarySeparation: 0.05 }, 'boundarySeparation'],
      [{ boundarySeparation: 5.5 }, 'boundarySeparation'],
      [{ startingPoint: 0 }, 'startingPoint'],
      [{ startingPoint: 0.04 }, 'startingPoint'],
      [{ startingPoint: 0.96 }, 'startingPoint'],
      [{ startingPoint: 1 }, 'startingPoint'],
      [{ nonDecisionTimeMs: -1 }, 'nonDecisionTimeMs'],
      [{ nonDecisionTimeMs: 1001 }, 'nonDecisionTimeMs'],
      [{ trialCount: 0 }, 'trialCount'],
      [{ trialCount: 501 }, 'trialCount'],
      [{ trialCount: 10.5 }, 'trialCount'],
      [{ seed: -1 }, 'seed'],
      [{ seed: 4294967296 }, 'seed'],
      [{ seed: 3.2 }, 'seed'],
    ];
    for (const [patch, path] of cases) {
      const result = validateDdmParameters({ ...base, ...patch } as DdmParameters);
      expect(result.valid, JSON.stringify(patch)).toBe(false);
      expect(result.issues.some((issue) => issue.path === path), JSON.stringify(patch)).toBe(true);
    }
    expect(validateDdmParameters({ ...base, startingPoint: 0.05, boundarySeparation: 0.1, noiseSigma: 0 }).valid).toBe(true);
    expect(validateDdmParameters({ ...base, startingPoint: 0.95, driftRate: -10 }).valid).toBe(true);

    const settingsCases: [Record<string, unknown>, string][] = [
      [{ dt: 0.05, duration: 2000, unit: 'ms' }, 'dt'],
      [{ dt: 6, duration: 2000, unit: 'ms' }, 'dt'],
      [{ dt: 1, duration: 50, unit: 'ms' }, 'duration'],
      [{ dt: 1, duration: 10001, unit: 'ms' }, 'duration'],
      [{ dt: 1, duration: 100.5, unit: 'ms' }, 'duration'],
      [{ dt: 1, duration: 2000, unit: 's' }, 'unit'],
    ];
    for (const [patch, path] of settingsCases) {
      const result = validateDdmSettings(base, patch as never);
      expect(result.valid, JSON.stringify(patch)).toBe(false);
      expect(result.issues.some((issue) => issue.path === path), JSON.stringify(patch)).toBe(true);
    }
    // 20 trials × 20,000 steps = 400,000 total steps is allowed; 200 trials would exceed the guard.
    const fineSettings = { dt: 0.1, duration: 2000, unit: 'ms' as const };
    expect(validateDdmSettings({ ...base, trialCount: 20 }, fineSettings).valid).toBe(true);
    const guarded = validateDdmSettings({ ...base, trialCount: 200 }, fineSettings);
    expect(guarded.valid).toBe(false);
    expect(guarded.issues.some((issue) => issue.path === 'trialCount')).toBe(true);
    expect(validateDdmConfiguration(base).valid).toBe(true);
    expect(() => runDdmSimulation({ ...base, boundarySeparation: 0 } as DdmParameters)).toThrow(/Invalid drift-diffusion configuration/);
    expect(() => runDdmSimulation(base, { dt: 1, duration: 2000, unit: 's' })).toThrow(/Invalid drift-diffusion configuration/);
  });

  it('runs batch initialize, step, and getResults consistently', () => {
    const state = initializeDdmSimulation(DEFAULT_DDM_PARAMETERS);
    expect(ddmModel.step(state, 1, DEFAULT_DDM_PARAMETERS)).toBe(state);
    const result = ddmModel.getResults(state);
    expect(summarizeDdmResult(result)).toEqual(summarizeDdmResult(runDdmSimulation(DEFAULT_DDM_PARAMETERS)));
    expect(ddmModel.validate(DEFAULT_DDM_PARAMETERS).valid).toBe(true);
    expect(() => ddmModel.step(state, 0, DEFAULT_DDM_PARAMETERS)).toThrow();
  });
});
