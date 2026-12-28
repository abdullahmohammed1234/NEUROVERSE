import type { LifParameters, LifSimulationResult, SimulationSettings } from '@/engine';

/** Formatting helpers for the NEUROGENESIS workspace. Pure functions only. */

export function formatDecimal(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return String(safe);
}

export function formatMetric(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(value);
}

export function formatCurrent(value: number): string {
  return `${formatDecimal(value, 2)} nA`;
}

export function formatProtocolName(protocol: LifParameters['inputProtocol']): string {
  if (protocol === 'constant') return 'Constant current';
  if (protocol === 'step') return 'Step current';
  return 'Pulse current';
}

export function describeProtocol(params: LifParameters): string {
  if (params.inputProtocol === 'constant') {
    return `Constant ${formatCurrent(params.currentAmplitude)} for the whole window`;
  }
  if (params.inputProtocol === 'step') {
    return `Baseline ${formatCurrent(params.baselineCurrent)} → step ${formatCurrent(params.currentAmplitude)} at ${formatDecimal(params.stepStart, 2)} ms for ${formatDecimal(params.stepDuration, 2)} ms, then back to baseline`;
  }
  return `Pulse of ${formatCurrent(params.currentAmplitude)} at ${formatDecimal(params.pulseStart, 2)} ms for ${formatDecimal(params.pulseDuration, 2)} ms; otherwise 0 nA`;
}

export function formatRecordTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatRecordDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Compact neuron-parameter fingerprint so history rows identify their configuration. */
export function describeNeuronParameters(params: LifParameters): string {
  return [
    `V_rest ${formatDecimal(params.restingPotential, 2)} mV`,
    `V_th ${formatDecimal(params.threshold, 2)} mV`,
    `V_reset ${formatDecimal(params.resetPotential, 2)} mV`,
    `R ${formatDecimal(params.membraneResistance, 2)} MΩ`,
    `τ_m ${formatDecimal(params.membraneTimeConstant, 2)} ms`,
    `τ_ref ${formatDecimal(params.refractoryPeriod, 2)} ms`,
  ].join(' · ');
}

/** Stable key for comparing a config snapshot with the current controls. */
export function createLifConfigKey(
  params: LifParameters,
  settings: SimulationSettings,
): string {
  return JSON.stringify({
    params: {
      restingPotential: params.restingPotential,
      threshold: params.threshold,
      resetPotential: params.resetPotential,
      membraneResistance: params.membraneResistance,
      membraneTimeConstant: params.membraneTimeConstant,
      refractoryPeriod: params.refractoryPeriod,
      inputProtocol: params.inputProtocol,
      currentAmplitude: params.currentAmplitude,
      baselineCurrent: params.baselineCurrent,
      stepStart: params.stepStart,
      stepDuration: params.stepDuration,
      pulseStart: params.pulseStart,
      pulseDuration: params.pulseDuration,
    },
    settings: {
      dt: settings.dt,
      duration: settings.duration,
      unit: settings.unit,
    },
  });
}

export function countSamples(result: LifSimulationResult): number {
  return result.data.times.length;
}

export function stepCountFor(settings: SimulationSettings): number {
  if (!(settings.dt > 0) || !(settings.duration > 0)) return 0;
  return Math.max(1, Math.ceil(settings.duration / settings.dt - 1e-9));
}

/** Time range revealed by playback, in simulation ms. */
export function revealedTime(
  result: LifSimulationResult | null,
  playheadMs: number | null,
): number | null {
  if (!result) return null;
  if (playheadMs === null) return result.data.durationMs;
  return Math.min(Math.max(playheadMs, 0), result.data.durationMs);
}
