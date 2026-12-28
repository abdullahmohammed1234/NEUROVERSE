import type { LifInputProtocol } from '@/engine';
import { lifNeuronModel } from '@/engine/neurons/lif';

/** Explanatory content for the NEUROGENESIS LIF experiment. Text only; no results. */

export const LIF_REFERENCE_IDS: readonly string[] = lifNeuronModel.references;

export const LIF_LIMITATIONS: readonly string[] = lifNeuronModel.limitations;

export const PROTOCOL_SUMMARIES: Record<LifInputProtocol, string> = {
  constant: 'A fixed current for the whole simulated window.',
  step: 'A baseline current, then a configurable step plateau, then a return to baseline.',
  pulse: 'A single rectangular pulse at a chosen onset and duration. Current is zero outside the pulse.',
};

export interface ParameterEffect {
  readonly symbol: string;
  readonly name: string;
  readonly effect: string;
}

/** How each control changes the model, in plain language. */
export const PARAMETER_EFFECTS: readonly ParameterEffect[] = [
  {
    symbol: 'V_rest',
    name: 'Resting potential',
    effect:
      'The voltage the leak pulls toward. Raising it moves the membrane closer to threshold, so less current or time is needed to spike. Lowering it makes spikes harder to reach.',
  },
  {
    symbol: 'V_th',
    name: 'Threshold',
    effect:
      'The voltage at which a spike is recorded. A lower threshold shortens the time to cross and raises the firing rate. If the steady-state voltage V_rest + R·I stays at or below threshold, no spike occurs.',
  },
  {
    symbol: 'V_reset',
    name: 'Reset potential',
    effect:
      'The voltage set immediately after a spike and held during the refractory clamp. A lower reset gives a larger voltage gap to re-cross, so spikes are spaced farther apart.',
  },
  {
    symbol: 'R_m',
    name: 'Membrane resistance',
    effect:
      'Scales the voltage produced by current: the steady-state shift is R_m·I. Higher resistance means a larger response to the same current, so fewer nA are needed to reach threshold.',
  },
  {
    symbol: 'τ_m',
    name: 'Membrane time constant',
    effect:
      'How quickly the membrane approaches V_rest + R·I, both while charging and while decaying. Larger values slow the approach: first-spike latency grows and sustained-current spikes are spaced farther apart.',
  },
  {
    symbol: 'τ_ref',
    name: 'Refractory period',
    effect:
      'The interval after each spike during which voltage is held at reset and cannot spike again. It sets a hard minimum inter-spike interval. It does not delay the first spike.',
  },
  {
    symbol: 'I',
    name: 'Current amplitude and protocol',
    effect:
      'Sets the drive. Constant current holds one level; step and pulse protocols change I(t) at chosen times. Strong current raises V_rest + R·I and the firing rate. Current that is too weak leaves V(t) below threshold and produces no spikes. Negative current hyperpolarizes the membrane.',
  },
  {
    symbol: 'T',
    name: 'Simulation duration',
    effect:
      'The simulated time window. A longer window can contain more spikes. Mean firing rate is N_spikes / T over the whole window, so an extended silent tail lowers the reported rate.',
  },
  {
    symbol: 'Δt',
    name: 'Timestep',
    effect:
      'Spacing of the stored voltage and current samples. Because the subthreshold solution is exact and crossings are interpolated, event times are nearly independent of Δt. Smaller Δt gives smoother sampled traces and costs more steps.',
  },
];

export const NUMERICAL_METHOD_NOTES: readonly string[] = [
  'The subthreshold equation is linear for a constant current, so it is solved in closed form over each segment rather than with a first-order Euler approximation.',
  'A timestep is split at any step or pulse boundary inside it. Each piece therefore sees a constant current and is integrated exactly.',
  'A spike is detected inside a step with the threshold-crossing formula, not only at the step end. The spike time is the interpolated crossing time, then the voltage is reset and clamped.',
  'The refractory convention is a half-open interval [t_spike, t_spike + τ_ref): voltage equals V_reset throughout and integration resumes from V_reset at the end. A step may continue across several spikes when Δt is large.',
  'Voltage and current are sampled at t = 0 and after each completed timestep. The plotted curve joins these samples; spike markers show the interpolated events between samples.',
  'Guards reject non-finite values, invalid logarithms, and division by zero. A crossing is evaluated only when V_rest + R·I > V_th and V(t) < V_th, so the logarithm has a ratio strictly between 0 and 1.',
];
