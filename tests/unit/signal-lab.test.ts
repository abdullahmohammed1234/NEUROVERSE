import { describe, expect, it } from 'vitest';
import {
  SIGNAL_LAB_NOISE_LEVELS_MV,
  cloneSignalLabConfig,
  compareSignalChannels,
  decomposeSignalAnalysis,
  defaultSignalLabConfig,
  runEventRelatedDemo,
  runSignalLab,
  runSignalNoiseExperiment,
  validateSignalLabConfig,
  wavesParametersForSignalChannel,
  type SignalChannelConfig,
  type SignalLabConfig,
} from '@/engine/signals/waves/signalLab';

function defaultConfig(): SignalLabConfig {
  return defaultSignalLabConfig();
}

function channel(overrides: Partial<SignalChannelConfig> = {}): SignalChannelConfig {
  return {
    id: 'a',
    name: 'Channel A',
    components: [{ frequencyHz: 10, amplitudeMv: 1, phaseRad: 0 }],
    noiseLevelMv: 0,
    seed: 1,
    ...overrides,
  };
}

describe('Signal Lab configuration and validation', () => {
  it('provides a valid two-channel default configuration and deep-clones it', () => {
    const config = defaultConfig();
    expect(config.channels).toHaveLength(2);
    expect(config.mixWeights).toHaveLength(2);
    expect(validateSignalLabConfig(config)).toEqual({ valid: true, issues: [] });
    const copy = cloneSignalLabConfig(config);
    expect(copy).toEqual(config);
    expect(copy).not.toBe(config);
    expect(copy.channels[0]).not.toBe(config.channels[0]);
    expect(copy.channels[0]!.components[0]).not.toBe(config.channels[0]!.components[0]);
    (copy.channels[0]!.components[0] as { frequencyHz: number }).frequencyHz = 99;
    expect(config.channels[0]!.components[0]!.frequencyHz).toBe(6);
    expect(copy.mixWeights).toEqual(config.mixWeights);
    expect(copy.mixWeights).not.toBe(config.mixWeights);
  });

  it('rejects wrong channel counts, component counts, duplicate IDs, and non-finite values', () => {
    const one = { ...defaultConfig(), channels: [channel()] };
    expect(validateSignalLabConfig(one).valid).toBe(false);
    expect(validateSignalLabConfig(one).issues.some((issue) => issue.path === 'channels')).toBe(true);

    const tooMany = { ...defaultConfig(), channels: [channel({ id: 'a' }), channel({ id: 'b' }), channel({ id: 'c' }), channel({ id: 'd' }), channel({ id: 'e' })] };
    expect(validateSignalLabConfig(tooMany).valid).toBe(false);

    const duplicate = {
      ...defaultConfig(),
      channels: [channel({ id: 'same' }), channel({ id: 'same', name: 'Second' })],
    };
    expect(validateSignalLabConfig(duplicate).issues.some((issue) => issue.message.includes('unique'))).toBe(true);

    const tooManyComponents = {
      ...defaultConfig(),
      channels: [
        channel({
          components: [
            { frequencyHz: 4, amplitudeMv: 0.2, phaseRad: 0 },
            { frequencyHz: 8, amplitudeMv: 0.2, phaseRad: 0 },
            { frequencyHz: 12, amplitudeMv: 0.2, phaseRad: 0 },
            { frequencyHz: 16, amplitudeMv: 0.2, phaseRad: 0 },
          ],
        }),
        channel({ id: 'b', name: 'B' }),
      ],
    };
    expect(validateSignalLabConfig(tooManyComponents).valid).toBe(false);

    const nan = {
      ...defaultConfig(),
      channels: [channel({ noiseLevelMv: Number.NaN }), channel({ id: 'b', name: 'B' })],
    };
    expect(validateSignalLabConfig(nan).valid).toBe(false);
    expect(validateSignalLabConfig(nan).issues.some((issue) => issue.path === 'channels.0.noiseLevelMv')).toBe(true);

    const emptyName = {
      ...defaultConfig(),
      channels: [channel({ name: '   ' }), channel({ id: 'b', name: 'B' })],
    };
    expect(validateSignalLabConfig(emptyName).issues.some((issue) => issue.path === 'channels.0.name')).toBe(true);
  });

  it('validates frequencies against Nyquist, amplitudes, noise, seeds, and mix weights', () => {
    const base = defaultConfig();
    const highFrequency = {
      ...base,
      channels: [
        channel({ components: [{ frequencyHz: 300, amplitudeMv: 1, phaseRad: 0 }] }),
        channel({ id: 'b', name: 'B' }),
      ],
    };
    const high = validateSignalLabConfig(highFrequency).issues.find((issue) => issue.path === 'channels.0.components.0.frequencyHz');
    expect(high?.message).toContain('below the Nyquist frequency (256 Hz)');

    const badAmp = {
      ...base,
      channels: [
        channel({ components: [{ frequencyHz: 10, amplitudeMv: 0, phaseRad: 0 }] }),
        channel({ id: 'b', name: 'B' }),
      ],
    };
    expect(validateSignalLabConfig(badAmp).issues.some((issue) => issue.path === 'channels.0.components.0.amplitudeMv')).toBe(true);

    const badSeed = { ...base, channels: [channel({ seed: 2.5 }), channel({ id: 'b', name: 'B' })] };
    expect(validateSignalLabConfig(badSeed).issues.some((issue) => issue.path === 'channels.0.seed')).toBe(true);

    const zeroMix = { ...base, mixWeights: [0, 0] };
    expect(validateSignalLabConfig(zeroMix).issues.some((issue) => issue.path === 'mixWeights')).toBe(true);

    const badMixLength = { ...base, mixWeights: [1] };
    expect(validateSignalLabConfig(badMixLength).issues.some((issue) => issue.path === 'mixWeights')).toBe(true);
  });

  it('validates filter bands and the synthetic event window', () => {
    const base = defaultConfig();
    const narrow = { ...base, filterMode: 'bandpass' as const, filterLowHz: 8, filterHighHz: 9 };
    expect(validateSignalLabConfig(narrow).issues.some((issue) => issue.message.includes('at least 2 Hz wide'))).toBe(true);

    const tooHigh = { ...base, filterMode: 'bandpass' as const, filterHighHz: 256 };
    expect(validateSignalLabConfig(tooHigh).issues.some((issue) => issue.path === 'filterHighHz')).toBe(true);

    const noFit = { ...base, event: { ...base.event, eventTimeS: 1.8 } };
    expect(validateSignalLabConfig(noFit).issues.some((issue) => issue.message.includes('must fit inside the record'))).toBe(true);

    const badEventFrequency = { ...base, event: { ...base.event, responseFrequencyHz: 256 } };
    expect(validateSignalLabConfig(badEventFrequency).issues.some((issue) => issue.path === 'event.responseFrequencyHz')).toBe(true);

    const badTrials = { ...base, event: { ...base.event, trialCount: 2.5 } };
    expect(validateSignalLabConfig(badTrials).issues.some((issue) => issue.path === 'event.trialCount')).toBe(true);
  });
});

describe('Signal Lab generation, analysis, mixing, and decomposition', () => {
  it('generates actual channels through the existing WAVES pipeline and repeats exactly when seeded', () => {
    const config = defaultConfig();
    const result = runSignalLab(config);
    expect(result.sampleRateHz).toBe(512);
    expect(result.durationS).toBe(2);
    expect(result.sampleCount).toBe(1024);
    expect(result.frequencyResolutionHz).toBe(0.5);
    expect(result.nyquistHz).toBe(256);
    expect(result.filtered).toBe(false);
    expect(result.timesS).toHaveLength(1024);
    expect(result.timesS[1023]).toBeCloseTo(1023 / 512, 12);
    expect(result.channels).toHaveLength(2);
    for (const item of result.channels) {
      expect(item.rawSignalMv).toHaveLength(1024);
      expect(item.signalMv).toEqual(item.rawSignalMv);
      expect(item.analysis.spectrum.frequenciesHz).toHaveLength(513);
      expect(item.analysis.spectrogram.frameCount).toBe(13);
    }
    const first = result.channels[0]!;
    expect(first.analysis.peaks.map((peak) => peak.frequencyHz)).toEqual([6, 10]);
    expect(first.analysis.dominantPeak.frequencyHz).toBe(10);
    expect(first.analysis.dominantPeak.amplitudeMv).toBeCloseTo(1, 1);
    expect(first.analysis.bands.find((band) => band.band === 'alpha')!.relativePower).toBeGreaterThan(0.5);
    expect(first.randomness).toBe('seeded');
    expect(first.seedUsed).toBe(7);
    const second = result.channels[1]!;
    expect(second.analysis.peaks.map((peak) => peak.frequencyHz)).toEqual([10, 22]);
    expect(second.analysis.dominantPeak.frequencyHz).toBe(22);

    const repeated = runSignalLab(defaultConfig());
    expect(repeated.channels[0]!.rawSignalMv).toEqual(first.rawSignalMv);
    expect(repeated.channels[1]!.rawSignalMv).toEqual(second.rawSignalMv);
    expect(repeated.eventRelated.averageMv).toEqual(result.eventRelated.averageMv);
    expect(repeated.mix.rawSignalMv).toEqual(result.mix.rawSignalMv);

    const changedSeed = defaultConfig();
    const changed = runSignalLab({
      ...changedSeed,
      channels: changedSeed.channels.map((item, index) =>
        index === 0 ? { ...item, seed: 999 } : item,
      ),
    });
    expect(changed.channels[0]!.rawSignalMv).not.toEqual(first.rawSignalMv);

    const deterministic = runSignalLab({
      ...defaultConfig(),
      channels: defaultConfig().channels.map((item) => ({ ...item, noiseLevelMv: 0 })),
    });
    expect(deterministic.channels.every((item) => item.randomness === 'none' && item.seedUsed === null)).toBe(true);
  });

  it('builds the documented WAVES parameter object for each channel', () => {
    const config = defaultConfig();
    const params = wavesParametersForSignalChannel(config.channels[0]!, config);
    expect(params.frequenciesHz).toEqual([6, 10]);
    expect(params.amplitudesMv).toEqual([0.6, 1]);
    expect(params.phasesRad).toEqual([0, 0.4]);
    expect(params.noiseLevelMv).toBe(0.1);
    expect(params.seed).toBe(7);
    expect(params.sampleRateHz).toBe(512);
    expect(params.durationS).toBe(2);
    expect(params.windowFunction).toBe('hann');
    expect(params.filterMode).toBe('none');
  });

  it('mixes channels sample-by-sample with explicit weights and applies the filter to the mix', () => {
    const shared = channel({ id: 'a', name: 'A', components: [{ frequencyHz: 10, amplitudeMv: 1, phaseRad: 0 }] });
    const identical = channel({ id: 'b', name: 'B', components: [{ frequencyHz: 10, amplitudeMv: 1, phaseRad: 0 }] });
    const doubledConfig: SignalLabConfig = {
      ...defaultConfig(),
      channels: [shared, identical],
      mixWeights: [1, 1],
      event: { ...defaultConfig().event, trialCount: 2 },
    };
    const doubled = runSignalLab(doubledConfig);
    for (const index of [0, 1, 17, 250, 511, 1023]) {
      expect(doubled.mix.rawSignalMv[index]!).toBeCloseTo(2 * (doubled.channels[0]!.rawSignalMv[index] as number), 12);
    }
    expect(doubled.mix.analysis.dominantPeak.frequencyHz).toBe(10);
    expect(doubled.mix.analysis.dominantPeak.amplitudeMv).toBeCloseTo(2, 8);

    const cancelled = runSignalLab({ ...doubledConfig, mixWeights: [1, -1] });
    for (const value of cancelled.mix.rawSignalMv) expect(Math.abs(value)).toBeLessThan(1e-12);
    expect(cancelled.mix.analysis.stats.rmsMv).toBeLessThan(1e-12);

    const filtered = runSignalLab({
      ...defaultConfig(),
      filterMode: 'bandpass',
      filterLowHz: 8,
      filterHighHz: 13,
      mixWeights: [1, 1],
    });
    expect(filtered.filtered).toBe(true);
    expect(filtered.channels[0]!.rawSignalMv).not.toEqual(filtered.channels[0]!.signalMv);
    expect(filtered.channels[0]!.analysis.peaks.map((peak) => peak.frequencyHz)).toEqual([10]);
    expect(filtered.channels[1]!.analysis.spectrum.amplitudeSpectrumMv[44]!).toBeLessThan(1e-8); // 22 Hz removed
    expect(filtered.mix.signalMv).not.toEqual(filtered.mix.rawSignalMv);
  });

  it('decomposes FFT peaks by amplitude and maps them to nearest bins and conventional bands', () => {
    const result = runSignalLab({
      ...defaultConfig(),
      channels: [
        channel({
          id: 'a',
          name: 'A',
          components: [
            { frequencyHz: 6, amplitudeMv: 0.5, phaseRad: 0 },
            { frequencyHz: 10, amplitudeMv: 1, phaseRad: 0 },
            { frequencyHz: 22, amplitudeMv: 0.25, phaseRad: 0 },
          ],
        }),
        channel({
          id: 'b',
          name: 'B',
          components: [{ frequencyHz: 12, amplitudeMv: 0.7, phaseRad: 0 }],
        }),
      ],
    });
    const decomposition = decomposeSignalAnalysis(result.channels[0]!.analysis);
    expect(decomposition.map((component) => component.frequencyHz)).toEqual([10, 6, 22]);
    expect(decomposition.map((component) => component.rank)).toEqual([1, 2, 3]);
    expect(decomposition[0]).toMatchObject({ frequencyHz: 10, nearestBinHz: 10, bandLabel: 'Alpha' });
    expect(decomposition[1]).toMatchObject({ frequencyHz: 6, nearestBinHz: 6, bandLabel: 'Theta' });
    expect(decomposition[2]).toMatchObject({ frequencyHz: 22, nearestBinHz: 22, bandLabel: 'Beta' });
    expect(decomposition[0]!.amplitudeMv).toBeCloseTo(1, 6);
  });

  it('compares channels with correlation, RMS difference, and max absolute difference', () => {
    const result = runSignalLab({
      ...defaultConfig(),
      channels: [
        channel({ id: 'a', name: 'A' }),
        channel({ id: 'b', name: 'B' }),
      ],
      mixWeights: [1, 1],
    });
    const comparisons = compareSignalChannels(result.channels);
    expect(comparisons).toHaveLength(1);
    expect(comparisons[0]!.correlation).toBeCloseTo(1, 10);
    expect(comparisons[0]!.rmsDifferenceMv).toBeLessThan(1e-9);

    const inverted = runSignalLab({
      ...defaultConfig(),
      channels: [
        channel({ id: 'a', name: 'A' }),
        channel({ id: 'b', name: 'B', components: [{ frequencyHz: 10, amplitudeMv: 1, phaseRad: Math.PI }] }),
      ],
    });
    const invertedComparison = compareSignalChannels(inverted.channels)[0]!;
    expect(invertedComparison.correlation).toBeCloseTo(-1, 6);
    expect(invertedComparison.rmsDifferenceMv).toBeCloseTo(Math.sqrt(2), 1);
  });
});

describe('Signal Lab noise experiment and synthetic event demonstration', () => {
  it('measures seeded noise error against the noiseless channel and reports SNR', () => {
    const config = defaultConfig();
    const rows = runSignalNoiseExperiment(
      { ...config.channels[0]!, noiseLevelMv: 0 },
      config,
      SIGNAL_LAB_NOISE_LEVELS_MV,
      3,
    );
    expect(rows.map((row) => row.noiseLevelMv)).toEqual([...SIGNAL_LAB_NOISE_LEVELS_MV]);
    expect(rows[0]!.meanRmsErrorMv).toBe(0);
    expect(rows[0]!.snrDb).toBeNull();
    for (let index = 1; index < rows.length; index += 1) {
      expect(rows[index]!.meanRmsErrorMv).toBeGreaterThan(rows[index - 1]!.meanRmsErrorMv);
      expect(rows[index]!.snrDb).not.toBeNull();
      expect(rows[index]!.snrDb!).toBeLessThan(rows[index - 1]!.snrDb ?? Number.POSITIVE_INFINITY);
    }
    const repeated = runSignalNoiseExperiment(
      { ...config.channels[0]!, noiseLevelMv: 0 },
      config,
      SIGNAL_LAB_NOISE_LEVELS_MV,
      3,
    );
    expect(repeated).toEqual(rows);
  });

  it('produces a reproducible synthetic event-related average with explicit windows', () => {
    const config: SignalLabConfig = {
      ...defaultConfig(),
      channels: [
        channel({
          id: 'a',
          name: 'Low background',
          components: [{ frequencyHz: 2, amplitudeMv: 0.05, phaseRad: 0 }],
          noiseLevelMv: 0.5,
          seed: 5,
        }),
        channel({ id: 'b', name: 'B', components: [{ frequencyHz: 10, amplitudeMv: 0.2, phaseRad: 0 }] }),
      ],
      mixWeights: [1, 1],
      event: {
        eventTimeS: 1,
        responseLatencyS: 0.1,
        responseDurationS: 0.5,
        responseFrequencyHz: 20,
        responseAmplitudeMv: 1,
        trialCount: 24,
      },
    };
    expect(validateSignalLabConfig(config).valid).toBe(true);
    const result = runSignalLab(config);
    const event = result.eventRelated;
    expect(event.trialCount).toBe(24);
    expect(event.timesS).toHaveLength(result.sampleCount);
    expect(event.singleTrialMv).toHaveLength(result.sampleCount);
    expect(event.averageMv).toHaveLength(result.sampleCount);
    expect(event.baselineWindowS).toEqual([0, 1]);
    expect(event.responseWindowS[0]).toBeCloseTo(1.1, 12);
    expect(event.responseWindowS[1]).toBeCloseTo(1.6, 12);
    expect(event.baselineRmsMv).toBeGreaterThan(0);
    expect(event.responseWindowRmsMv).toBeGreaterThan(event.baselineRmsMv);
    expect(event.singleTrialMv).not.toEqual(event.averageMv);
    // Independent seeded noise is partly suppressed by averaging.
    expect(event.baselineRmsMv).toBeLessThan(0.5 / Math.sqrt(24) + 0.05);

    const repeated = runSignalLab(config);
    expect(repeated.eventRelated.averageMv).toEqual(event.averageMv);

    const direct = runEventRelatedDemo(config, config.channels[0]!, result.timesS);
    expect(direct.averageMv).toEqual(event.averageMv);
  });

  it('throws a clear error when asked to run an invalid configuration', () => {
    const invalid = { ...defaultConfig(), mixWeights: [0, 0] };
    expect(() => runSignalLab(invalid)).toThrow(/Invalid Signal Lab configuration/);
  });
});
