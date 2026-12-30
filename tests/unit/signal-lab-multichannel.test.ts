import { describe, expect, it } from 'vitest';
import {
  cloneSignalLabConfig,
  computeCrossCorrelations,
  defaultSignalLabConfig,
  runSignalLab,
  validateSignalLabConfig,
  type SignalLabConfig,
} from '@/engine/signals/waves/signalLab';
import {
  SIGNAL_LAB_EXPORT_FORMAT,
  exportSignalLabJson,
  parseSignalLabImport,
  signalLabSamplesCsv,
  summarizeSignalLabResult,
} from '@/engine/signals/waves/signalLabExport';

function cleanConfig(): SignalLabConfig {
  const config = defaultSignalLabConfig();
  return {
    ...config,
    sampleRateHz: 512,
    durationS: 2,
    filterMode: 'none',
    channels: [
      {
        id: 'channel-1',
        name: 'Reference',
        metadata: 'Synthetic two-component signal',
        components: [
          { frequencyHz: 16, amplitudeMv: 1.0, phaseRad: 0 },
          { frequencyHz: 7, amplitudeMv: 0.6, phaseRad: 0 },
        ],
        noiseLevelMv: 0,
        seed: 7,
      },
      {
        id: 'channel-2',
        name: 'Delayed copy',
        metadata: 'Synthetic copy delayed by 8 samples',
        components: [
          { frequencyHz: 16, amplitudeMv: 1.0, phaseRad: (-2 * Math.PI * 16 * 8) / 512 },
          { frequencyHz: 7, amplitudeMv: 0.6, phaseRad: (-2 * Math.PI * 7 * 8) / 512 },
        ],
        noiseLevelMv: 0,
        seed: 19,
      },
      {
        id: 'channel-3',
        name: 'Alpha 10 Hz',
        components: [{ frequencyHz: 10, amplitudeMv: 1.0, phaseRad: 0 }],
        noiseLevelMv: 0.05,
        seed: 23,
      },
    ],
    mixWeights: [1, 1, 1],
  };
}

describe('Signal Lab multichannel extensions', () => {
  it('preserves channel metadata through clone, validation, and results', () => {
    const config = cleanConfig();
    expect(validateSignalLabConfig(config).valid).toBe(true);
    const copy = cloneSignalLabConfig(config);
    expect(copy.channels[0]!.metadata).toBe('Synthetic two-component signal');
    const result = runSignalLab(config);
    expect(result.channels[0]!.metadata).toBe('Synthetic two-component signal');
    expect(result.channels[2]!.metadata).toBe('');

    const tooLong = {
      ...config,
      channels: config.channels.map((channel, index) =>
        index === 0 ? { ...channel, metadata: 'x'.repeat(200) } : channel,
      ),
    };
    expect(validateSignalLabConfig(tooLong).valid).toBe(false);
  });

  it('enforces the 2–4 channel limit', () => {
    const config = cleanConfig();
    expect(validateSignalLabConfig({ ...config, channels: [config.channels[0]!] }).valid).toBe(false);
    const five = [...config.channels, ...config.channels.map((channel, index) => ({ ...channel, id: `extra-${index}` }))];
    expect(validateSignalLabConfig({ ...config, channels: five, mixWeights: [1, 1, 1, 1, 1, 1] }).valid).toBe(false);
  });

  it('detects a known temporal lag between channels by cross-correlation', () => {
    const result = runSignalLab(cleanConfig());
    const pair = result.crossCorrelations.find((item) => item.aId === 'channel-1' && item.bId === 'channel-2');
    expect(pair).toBeDefined();
    expect(pair!.coefficientAtBestLag).not.toBeNull();
    expect(pair!.coefficientAtBestLag!).toBeGreaterThan(0.95);
    expect(pair!.bestLagSamples).toBe(8);
    expect(pair!.bestLagS).toBeCloseTo(pair!.bestLagSamples / 512, 12);
    expect(pair!.zeroLagCoefficient).not.toBeNull();
    expect(Math.abs(pair!.zeroLagCoefficient!)).toBeLessThan(0.95);
    expect(pair!.maxLagSamples).toBe(512);
    // Three channels → three pairs.
    expect(result.crossCorrelations).toHaveLength(3);
  });

  it('returns null cross-correlation coefficients for zero-variance signals', () => {
    const result = runSignalLab(cleanConfig());
    const flatChannels = result.channels.slice(0, 2).map((channel, index) => ({
      ...channel,
      id: `flat-${index}`,
      signalMv: channel.signalMv.map(() => (index === 0 ? 0.25 : -0.5)),
    }));
    const correlations = computeCrossCorrelations(flatChannels, result.sampleRateHz);
    expect(correlations).toHaveLength(1);
    expect(correlations[0]!.coefficientAtBestLag).toBeNull();
    expect(correlations[0]!.zeroLagCoefficient).toBeNull();
    expect(correlations[0]!.bestLagSamples).toBe(0);
  });

  it('exports a configuration JSON that round-trips and rejects tampering', () => {
    const config = cleanConfig();
    const result = runSignalLab(config);
    const json = exportSignalLabJson(config, {
      result,
      exportedAt: '2026-01-01T00:00:00.000Z',
    });
    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(parsed.format).toBe(SIGNAL_LAB_EXPORT_FORMAT);
    expect(parsed.exportSchemaVersion).toBe(1);
    expect(parsed.analysis).toBeDefined();
    expect(summarizeSignalLabResult(result).channels).toHaveLength(3);

    const roundTrip = parseSignalLabImport(json);
    expect(roundTrip.ok).toBe(true);
    expect(roundTrip.config).toEqual(config);
    expect(roundTrip.warnings.length).toBeGreaterThan(0);

    // Tampering: unsupported schema, wrong format, invalid frequency, bad size.
    expect(parseSignalLabImport('{not json').ok).toBe(false);
    const wrongVersion = { ...parsed, exportSchemaVersion: 3 };
    expect(parseSignalLabImport(JSON.stringify(wrongVersion)).ok).toBe(false);
    const wrongFormat = { ...parsed, format: 'neuroverse.experiment' };
    expect(parseSignalLabImport(JSON.stringify(wrongFormat)).ok).toBe(false);
    const tampered = JSON.parse(json) as { config: { channels: { components: { frequencyHz: number }[] }[] } };
    tampered.config.channels[0]!.components[0]!.frequencyHz = 900;
    expect(parseSignalLabImport(JSON.stringify(tampered)).ok).toBe(false);
    const tooManyChannels = JSON.parse(json) as { config: { channels: unknown[]; mixWeights: number[] } };
    tooManyChannels.config.channels = Array.from({ length: 5 }, (_, index) => ({
      ...(tooManyChannels.config.channels[0] as object),
      id: `c${index}`,
    }));
    tooManyChannels.config.mixWeights = [1, 1, 1, 1, 1];
    expect(parseSignalLabImport(JSON.stringify(tooManyChannels)).ok).toBe(false);
    expect(parseSignalLabImport('x'.repeat(1_000_001)).ok).toBe(false);
  });

  it('exports CSV samples with a synchronous time axis and one column per channel plus mix', () => {
    const result = runSignalLab(cleanConfig());
    const csv = signalLabSamplesCsv(result);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(result.sampleCount + 1);
    const header = lines[0]!.split(',');
    expect(header[0]).toBe('time_s');
    expect(header).toHaveLength(result.channels.length + 2);
    expect(header[header.length - 1]).toBe('mix_analysed_mV');
    const firstRow = lines[1]!.split(',');
    expect(firstRow).toHaveLength(header.length);
    expect(Number(firstRow[0])).toBe(0);
    expect(Number.isFinite(Number(firstRow[1]))).toBe(true);
    const lastRow = lines[lines.length - 1]!.split(',');
    expect(Number(lastRow[0])).toBeCloseTo(result.durationS - 1 / result.sampleRateHz, 6);
  });
});
