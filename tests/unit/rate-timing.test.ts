import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RATE_TIMING_PARAMETERS,
  RATE_TIMING_BURSTY_SPIKES_MS,
  RATE_TIMING_DEFAULT_SETTINGS,
  RATE_TIMING_DURATION_MS,
  RATE_TIMING_EXPERIMENT_ID,
  RATE_TIMING_MODEL_ID,
  RATE_TIMING_MODEL_VERSION,
  RATE_TIMING_REGULAR_SPIKES_MS,
  countSpikesInWindow,
  firingRateHz,
  initializeRateTimingSimulation,
  rateTimingModel,
  runRateTimingSimulation,
  summarizeRateTimingResult,
  validateRateTimingConfiguration,
  validateRateTimingParameters,
  validateRateTimingSettings,
  type RateTimingParameters,
} from '@/engine';

describe('rate coding versus spike timing', () => {
  it('exposes a stable identity and the documented constructed spike trains', () => {
    expect(RATE_TIMING_MODEL_ID).toBe('neurosynth-rate-vs-timing');
    expect(RATE_TIMING_MODEL_VERSION).toBe('1.0.0');
    expect(RATE_TIMING_EXPERIMENT_ID).toBe('neurosynth-n03-rate-vs-timing');
    expect(rateTimingModel.id).toBe(RATE_TIMING_MODEL_ID);
    expect(RATE_TIMING_DURATION_MS).toBe(400);
    expect(RATE_TIMING_REGULAR_SPIKES_MS).toEqual([25, 75, 125, 175, 225, 275, 325, 375]);
    expect(RATE_TIMING_BURSTY_SPIKES_MS).toEqual([20, 30, 40, 50, 300, 310, 320, 330]);
  });

  it('computes half-open window counts and firing rate correctly', () => {
    expect(countSpikesInWindow([], 0, 100)).toBe(0);
    expect(countSpikesInWindow(RATE_TIMING_REGULAR_SPIKES_MS, 0, 100)).toBe(2);
    expect(countSpikesInWindow(RATE_TIMING_BURSTY_SPIKES_MS, 0, 100)).toBe(4);
    // Boundary semantics: [start, start + duration).
    expect(countSpikesInWindow([20], 0, 20)).toBe(0);
    expect(countSpikesInWindow([20], 20, 10)).toBe(1);
    expect(countSpikesInWindow([29.999], 20, 10)).toBe(1);
    expect(countSpikesInWindow([30], 20, 10)).toBe(0);
    expect(countSpikesInWindow([0, 99.5], 0, 100)).toBe(2);
    expect(firingRateHz(8, 400)).toBe(20);
    expect(firingRateHz(2, 100)).toBe(20);
    expect(firingRateHz(3, 500)).toBe(6);
    expect(firingRateHz(5, 0)).toBe(0);
  });

  it('gives equal whole-window rates but different temporal structure by default', () => {
    const result = runRateTimingSimulation(DEFAULT_RATE_TIMING_PARAMETERS);
    const summary = summarizeRateTimingResult(result);
    expect(summary.regularCountInWindow).toBe(8);
    expect(summary.burstyCountInWindow).toBe(8);
    expect(summary.regularRateHz).toBe(20);
    expect(summary.burstyRateHz).toBe(20);
    expect(summary.regularWholeRateHz).toBe(20);
    expect(summary.burstyWholeRateHz).toBe(20);
    expect(summary.equalCountInWindow).toBe(true);
    expect(summary.equalRateInWindow).toBe(true);
    expect(summary.randomness).toBe('none');
    expect(summary.windowStartMs).toBe(0);
    expect(summary.windowDurationMs).toBe(400);
    expect(summary.windowEndMs).toBe(400);

    const regular = result.data.trains[0];
    const bursty = result.data.trains[1];
    expect(regular?.spikeTimesMs).toEqual(RATE_TIMING_REGULAR_SPIKES_MS);
    expect(bursty?.spikeTimesMs).toEqual(RATE_TIMING_BURSTY_SPIKES_MS);
    expect(regular?.interspikeIntervalsMs).toEqual([50, 50, 50, 50, 50, 50, 50]);
    expect(bursty?.interspikeIntervalsMs).toEqual([10, 10, 10, 250, 10, 10, 10]);
    expect(result.data.equalCountInWindow).toBe(true);
    expect(result.data.equalRateInWindow).toBe(true);
    expect(result.data.stimulus.onsetMs).toBe(0);
    expect(result.data.stimulus.offsetMs).toBe(400);
    expect(result.data.randomness).toBe('none');
    expect(result.modelId).toBe(RATE_TIMING_MODEL_ID);
    expect(result.modelVersion).toBe(RATE_TIMING_MODEL_VERSION);
    expect(result.settings).toEqual(RATE_TIMING_DEFAULT_SETTINGS);
  });

  it('shows that the firing-rate estimate depends on the observation window', () => {
    const firstHalf: RateTimingParameters = { windowStartMs: 0, windowDurationMs: 100 };
    const result = runRateTimingSimulation(firstHalf);
    const summary = summarizeRateTimingResult(result);
    expect(summary.regularCountInWindow).toBe(2);
    expect(summary.burstyCountInWindow).toBe(4);
    expect(summary.regularRateHz).toBe(20);
    expect(summary.burstyRateHz).toBe(40);
    expect(summary.equalCountInWindow).toBe(false);
    expect(summary.equalRateInWindow).toBe(false);

    const pause: RateTimingParameters = { windowStartMs: 100, windowDurationMs: 100 };
    const pauseSummary = summarizeRateTimingResult(runRateTimingSimulation(pause));
    expect(pauseSummary.regularCountInWindow).toBe(2);
    expect(pauseSummary.burstyCountInWindow).toBe(0);
    expect(pauseSummary.regularRateHz).toBe(20);
    expect(pauseSummary.burstyRateHz).toBe(0);

    const lateBurst: RateTimingParameters = { windowStartMs: 300, windowDurationMs: 100 };
    const lateSummary = summarizeRateTimingResult(runRateTimingSimulation(lateBurst));
    expect(lateSummary.regularCountInWindow).toBe(2);
    expect(lateSummary.burstyCountInWindow).toBe(4);
    expect(lateSummary.regularRateHz).toBe(20);
    expect(lateSummary.burstyRateHz).toBe(40);
    expect(lateSummary.windowEndMs).toBe(400);
    // The whole-window rates never change even though the windowed estimates do.
    expect(lateSummary.regularWholeRateHz).toBe(20);
    expect(lateSummary.burstyWholeRateHz).toBe(20);
  });

  it('reports reference window sweep values from the same spike trains', () => {
    const result = runRateTimingSimulation(DEFAULT_RATE_TIMING_PARAMETERS);
    const sweep = result.data.windowSweep;
    expect(sweep.map((entry) => entry.label)).toEqual([
      '0–100 ms',
      '0–200 ms',
      '0–400 ms (whole)',
      '100–400 ms',
      '200–300 ms',
    ]);
    expect(sweep[0]).toMatchObject({ startMs: 0, durationMs: 100, regularCount: 2, burstyCount: 4, regularRateHz: 20, burstyRateHz: 40 });
    expect(sweep[1]).toMatchObject({ regularCount: 4, burstyCount: 4, regularRateHz: 20, burstyRateHz: 20 });
    expect(sweep[2]).toMatchObject({ regularCount: 8, burstyCount: 8, regularRateHz: 20, burstyRateHz: 20 });
    expect(sweep[3]).toMatchObject({ startMs: 100, durationMs: 300, regularCount: 6, burstyCount: 4, regularRateHz: 20 });
    expect(sweep[4]).toMatchObject({ startMs: 200, durationMs: 100, regularCount: 2, burstyCount: 0, regularRateHz: 20, burstyRateHz: 0 });
  });

  it('is deterministic and repeatable across runs and model steps', () => {
    const params: RateTimingParameters = { windowStartMs: 50, windowDurationMs: 150 };
    const a = runRateTimingSimulation(params);
    const b = runRateTimingSimulation(params);
    expect(summarizeRateTimingResult(a)).toEqual(summarizeRateTimingResult(b));
    expect(a.data).toEqual(b.data);
    const state = initializeRateTimingSimulation(params);
    expect(rateTimingModel.step(state, 1, params)).toBe(state);
    expect(rateTimingModel.getResults(state)).toEqual(a);
    expect(rateTimingModel.validate(params).valid).toBe(true);
    expect(() => rateTimingModel.step(state, 0, params)).toThrow();
  });

  it('validates window placement and settings', () => {
    const base = { ...DEFAULT_RATE_TIMING_PARAMETERS };
    const cases: [Partial<RateTimingParameters>, string][] = [
      [{ windowStartMs: -1 }, 'windowStartMs'],
      [{ windowStartMs: 391 }, 'windowStartMs'],
      [{ windowStartMs: Number.NaN }, 'windowStartMs'],
      [{ windowDurationMs: 0 }, 'windowDurationMs'],
      [{ windowDurationMs: 5 }, 'windowDurationMs'],
      [{ windowDurationMs: 401 }, 'windowDurationMs'],
      [{ windowDurationMs: Number.POSITIVE_INFINITY }, 'windowDurationMs'],
      [{ windowStartMs: 200, windowDurationMs: 250 }, 'windowDurationMs'],
      [{ windowStartMs: 350, windowDurationMs: 100 }, 'windowDurationMs'],
    ];
    for (const [patch, path] of cases) {
      const result = validateRateTimingParameters({ ...base, ...patch } as RateTimingParameters);
      expect(result.valid, JSON.stringify(patch)).toBe(false);
      expect(result.issues.some((issue) => issue.path === path), JSON.stringify(patch)).toBe(true);
    }
    expect(validateRateTimingParameters(base).valid).toBe(true);
    expect(validateRateTimingParameters({ windowStartMs: 390, windowDurationMs: 10 }).valid).toBe(true);
    expect(validateRateTimingParameters({ windowStartMs: 0, windowDurationMs: 10 }).valid).toBe(true);

    expect(validateRateTimingSettings(RATE_TIMING_DEFAULT_SETTINGS).valid).toBe(true);
    expect(validateRateTimingSettings({ dt: 2, duration: 400, unit: 'ms' }).valid).toBe(false);
    expect(validateRateTimingSettings({ dt: 1, duration: 200, unit: 'ms' }).valid).toBe(false);
    expect(validateRateTimingSettings({ dt: 1, duration: 400, unit: 's' }).valid).toBe(false);
    expect(validateRateTimingConfiguration(base).valid).toBe(true);
    expect(() => runRateTimingSimulation({ windowStartMs: 300, windowDurationMs: 200 } as RateTimingParameters)).toThrow(
      /Invalid rate-versus-timing configuration/,
    );
  });
});
