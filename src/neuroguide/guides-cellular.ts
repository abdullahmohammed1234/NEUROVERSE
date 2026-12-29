import { hopfieldModel } from '@/engine/networks/hopfield';
import { lifNeuronModel } from '@/engine/neurons/lif';
import { stdpModel } from '@/engine/synapses/stdp';
import { defineModelGuide, type ModelGuide } from './types';

const LIF_GUIDE: ModelGuide = defineModelGuide(lifNeuronModel, 'neurogenesis', 'NEUROGENESIS', {
  docPath: 'docs/science/lif-neuron-model.md',
  concept:
    'A single-compartment leaky integrate-and-fire (LIF) point neuron. Injected current charges the membrane; leak current pulls voltage toward rest; reaching threshold records a spike, resets the voltage, and starts a refractory clamp.',
  biologicalMeaning:
    'The model isolates two established membrane ideas: passive integration with a time constant τ_m = R·C, and a threshold-reset rule that turns continuous input into discrete spike times. It is a teaching abstraction of neuronal excitability, not a full action-potential model.',
  equations: [
    'τ_m dV/dt = −(V − V_rest) + R·I(t)   (subthreshold, piecewise-constant I)',
    'V_∞ = V_rest + R·I;   V(t + Δt) = V_∞ + (V(t) − V_∞)·exp(−Δt/τ_m)',
    'Spike when V reaches V_th; then V ← V_reset and V is clamped for τ_ref',
    'Subthreshold crossing time is interpolated inside a timestep; V is held at reset on [t_spike, t_spike + τ_ref)',
  ],
  variables: [
    { symbol: 'V', meaning: 'Membrane potential relative to reference', unit: 'mV' },
    { symbol: 't', meaning: 'Time', unit: 'ms' },
    { symbol: 'V_rest', meaning: 'Resting (leak reversal) potential', unit: 'mV' },
    { symbol: 'V_th', meaning: 'Spike threshold', unit: 'mV' },
    { symbol: 'V_reset', meaning: 'Post-spike reset potential', unit: 'mV' },
    { symbol: 'τ_m', meaning: 'Membrane time constant R·C', unit: 'ms' },
    { symbol: 'R', meaning: 'Membrane resistance', unit: 'MΩ' },
    { symbol: 'τ_ref', meaning: 'Refractory clamp duration', unit: 'ms' },
    { symbol: 'I(t)', meaning: 'Injected current (constant, step, or pulse)', unit: 'nA' },
  ],
  assumptions: [
    'The membrane is a single isopotential compartment: no dendrites, axon, or spatial voltage differences.',
    'The passive membrane is linear; voltage-gated ion channels, adaptation, bursting, and synaptic conductances are absent.',
    'A spike is a rule-based threshold event; the action-potential waveform is not simulated.',
    'Injected current is piecewise constant and changes only at protocol boundaries (constant, step, or rectangular pulse).',
    'The model is deterministic: no channel noise or synaptic noise is drawn.',
  ],
  numericalMethod:
    'Exact exponential integration for each piecewise-constant current segment. Timesteps are split at step or pulse boundaries; threshold crossings are interpolated inside the timestep; the refractory clamp is handled analytically. Units are consistent because MΩ × nA = mV.',
  outputs: [
    'Sampled membrane potential V(t) and injected current I(t) at t = 0 and after each completed timestep.',
    'Interpolated spike times and spike count.',
    'Mean firing rate over the simulated window, f = N / (T/1000 Hz).',
    'Interspike intervals and mean ISI (unavailable with fewer than two spikes).',
    'Initial and final membrane potential, plus a parameter snapshot.',
  ],
  outputInterpretation: [
    'A larger firing rate means more threshold crossings in the chosen window; it is not a measured biological firing rate.',
    'A longer mean ISI corresponds to a lower spike count for a steady input; with fewer than two spikes no mean ISI is defined.',
    'If no spikes occur, the membrane stayed below threshold for that input and parameter set; the model has not failed.',
    'The post-spike reset and τ_ref impose a minimum interval; intervals shorter than τ_ref cannot occur.',
  ],
  parameterNotes: {
    restingPotential: {
      meaning: 'Leak reversal potential V_rest toward which the passive membrane relaxes.',
      increase: 'Makes the resting potential less negative; the same current starts closer to threshold, typically increasing firing for excitatory current.',
      decrease: 'Makes the resting potential more negative; more charge is needed to reach threshold.',
      caveat: 'Must stay below threshold in a valid configuration, and changing it shifts the default initial voltage.',
    },
    threshold: {
      meaning: 'Voltage V_th at which a spike is recorded and the membrane resets.',
      increase: 'Makes spikes harder to reach, typically lowering firing or silencing the neuron for a fixed input.',
      decrease: 'Makes spikes easier to reach, typically increasing firing for excitatory input.',
      caveat: 'Must remain above both resting and reset potential; the effect depends on injected current and τ_m.',
    },
    resetPotential: {
      meaning: 'Potential V_reset held immediately after a spike and during the refractory clamp.',
      increase: 'Starts integration after each spike closer to threshold, tending to shorten the next interval.',
      decrease: 'Starts integration further from threshold, tending to lengthen the next interval.',
      caveat: 'Must stay below threshold; the 10 MΩ default resistance is illustrative, not a universal constant.',
    },
    membraneResistance: {
      meaning: 'Input resistance R; steady-state voltage shift for constant current is R·I.',
      increase: 'Converts the same current into a larger steady-state voltage deflection, generally raising firing for excitatory current.',
      decrease: 'Reduces the voltage response to current, generally lowering firing.',
      caveat: 'Must be positive. In this model R and τ_m are separate controls rather than linked through an explicit capacitance.',
    },
    membraneTimeConstant: {
      meaning: 'Leak time constant τ_m = R·C, setting how fast V relaxes toward V_∞.',
      increase: 'Slows the approach to steady state, integrating current over longer windows; can delay first spikes and smooth responses.',
      decrease: 'Makes voltage respond and decay faster, tracking rapid current changes more closely.',
      caveat: 'Must be positive; with a time-varying protocol the effect on spike count depends on timing relative to τ_m.',
    },
    refractoryPeriod: {
      meaning: 'Duration τ_ref after each spike during which voltage is clamped at reset.',
      increase: 'Enforces a longer minimum interspike interval, lowering the maximum firing rate.',
      decrease: 'Shortens the clamp; zero allows immediate re-integration from reset.',
      caveat: 'Must be zero or greater; it limits spike rate independently of input amplitude.',
    },
    inputProtocol: {
      meaning: 'Shape of I(t): constant, a step plateau, or a rectangular pulse.',
      increase: 'Not a numeric direction; selects which other timing fields are active. Step uses baselineCurrent outside the plateau; pulse uses zero outside.',
      decrease: 'Not applicable: the protocol is a categorical choice.',
      caveat: 'Switching protocol changes which parameters affect the run; irrelevant fields are ignored by the input-current function.',
    },
    currentAmplitude: {
      meaning: 'Constant current, step level, or pulse amplitude.',
      increase: 'More inward (positive) current drives the membrane toward threshold, typically increasing firing; negative current hyperpolarises.',
      decrease: 'Less positive or more negative current reduces drive; sufficiently negative current can silence the neuron.',
      caveat: 'Whether a given increase raises firing depends on the current sign and on baselineCurrent for the step protocol.',
    },
    baselineCurrent: {
      meaning: 'Current outside the step plateau in the step protocol.',
      increase: 'Raises background drive between steps; positive values may cause spikes before and after the step.',
      decrease: 'Lowers or hyperpolarises the background; more negative values suppress background firing.',
      caveat: 'Ignored by constant and pulse protocols.',
    },
    stepStart: {
      meaning: 'Onset time of the step current, ms (half-open interval starts here).',
      increase: 'Delays the plateau, typically delaying the first driven spikes.',
      decrease: 'Starts the plateau earlier in the window, giving more time under the step current.',
      caveat: 'Must be zero or greater; effects depend on duration and τ_m.',
    },
    stepDuration: {
      meaning: 'Length of the step plateau before returning to baseline, ms.',
      increase: 'Keeps current at the plateau level longer, generally allowing more spikes during the step.',
      decrease: 'Shortens the plateau; with a short plateau fewer spikes may fit before return to baseline.',
      caveat: 'Must be greater than zero; the plateau is [stepStart, stepStart + stepDuration).',
    },
    pulseStart: {
      meaning: 'Onset time of the rectangular current pulse, ms.',
      increase: 'Delays pulse onset, typically delaying evoked spikes.',
      decrease: 'Starts the pulse earlier in the window.',
      caveat: 'Used by the pulse protocol only; pulseStart must be zero or greater.',
    },
    pulseDuration: {
      meaning: 'Length of the rectangular pulse, ms.',
      increase: 'Holds current for longer, generally allowing more charge and potentially more spikes.',
      decrease: 'Delivers a shorter charge packet; may fail to reach threshold.',
      caveat: 'Used by the pulse protocol only and must be greater than zero.',
    },
  },
});

const STDP_GUIDE: ModelGuide = defineModelGuide(stdpModel, 'memora', 'MEMORA', {
  docPath: 'docs/science/stdp-model.md',
  concept:
    'A pair-based spike-timing-dependent plasticity (STDP) rule. A synaptic weight changes according to the sign and size of the interval Δt = t_post − t_pre, then is clipped to configured bounds. The protocol evaluates one pair and an all-to-all multi-pair train.',
  biologicalMeaning:
    'STDP is a phenomenological description of timing-dependent synaptic change observed in experiments: pre-before-post pairing is associated with potentiation and post-before-pre pairing with depression, on different exponential timescales. The model uses one weight per synapse and does not claim to capture all plasticity mechanisms.',
  equations: [
    'Δt = t_post − t_pre',
    'Δt > 0:  Δw = +A_+ · exp(−Δt / τ_+)',
    'Δt < 0:  Δw = −A_− · exp(+Δt / τ_−)',
    'Δt = 0:  Δw = 0',
    'w_new = clip(w + Δw, w_min, w_max)',
  ],
  variables: [
    { symbol: 'Δt', meaning: 'Postsynaptic minus presynaptic spike time', unit: 'ms' },
    { symbol: 'Δw', meaning: 'Pair weight change before clipping', unit: 'weight units' },
    { symbol: 'A_+', meaning: 'Potentiation amplitude', unit: 'weight units' },
    { symbol: 'A_−', meaning: 'Depression amplitude', unit: 'weight units' },
    { symbol: 'τ_+, τ_−', meaning: 'Potentiation and depression decay time constants', unit: 'ms' },
    { symbol: 'w', meaning: 'Synaptic weight', unit: 'weight units' },
    { symbol: 'w_min, w_max', meaning: 'Lower and upper weight bounds', unit: 'weight units' },
  ],
  assumptions: [
    'Plasticity depends only on the timing difference of one pre/post pair; no voltage trace, calcium dynamics, or receptor state is modelled.',
    'The multi-pair protocol is all-to-all: every presynaptic spike pairs with every postsynaptic spike, applied at the later spike time, with clipping after each pair.',
    'Amplitudes and time constants are illustrative teaching values, not measured constants for a particular synapse.',
    'Weights are dimensionless and clipped; there is no weight-dependent or triplet rule, and no anatomical or network context.',
  ],
  numericalMethod:
    'Closed-form pair updates; no numerical integration of a differential equation. The multi-pair protocol sorts all pairs by (event time, presynaptic time, postsynaptic time) and applies each update in chronological order. Pair ordering and results are independent of the protocol timestep dt.',
  outputs: [
    'Single-pair timing Δt, classification (potentiation, depression, none), raw Δw, and clipped weights.',
    'All-to-all pair table with event times, Δw before clipping, weight before/after, and clipping flag.',
    'Counts of potentiation, depression, zero, and clipped pairs.',
    'Protocol weight before/after and observed change; raw summed pair Δw for comparison.',
    'A weight trace sampled across the protocol window.',
  ],
  outputInterpretation: [
    'Same-sign timing (pre before post) produces positive Δw under this convention; post-before-pre produces negative Δw; simultaneous spikes produce zero.',
    'The observed protocol weight change can be smaller than the sum of raw pair window values because each update is clipped to [w_min, w_max].',
    'A clipped pair means the bound limited the update; with many pairs the final weight can saturate.',
    'These are model weight units, not measured synaptic efficacy; a single-pair result does not predict network memory.',
  ],
  parameterNotes: {
    aPlus: {
      meaning: 'Potentiation amplitude A_+: weight increment for a pre-before-post pair as Δt → 0+.',
      increase: 'Makes each pre-before-post pair add more weight, and makes earlier saturation at w_max more likely.',
      decrease: 'Weakens each potentiating update; more pairs are needed to raise weight.',
      caveat: 'Must be greater than zero. The actual update decays exponentially with Δt/τ_+, so timing can outweigh amplitude.',
    },
    aMinus: {
      meaning: 'Depression amplitude A_−: magnitude of the weight decrement for a post-before-pre pair as Δt → 0−.',
      increase: 'Makes each post-before-pre pair subtract more weight, and makes saturation at w_min more likely.',
      decrease: 'Weakens depressing updates.',
      caveat: 'Must be greater than zero; effects depend on the spike-timing distribution across the protocol.',
    },
    tauPlusMs: {
      meaning: 'Decay time constant of the potentiation branch.',
      increase: 'Potentiation persists over a wider pre-before-post timing window, increasing updates for longer positive Δt.',
      decrease: 'Potentiation is confined to more closely spaced pre-before-post pairs.',
      caveat: 'Must be greater than zero; the direction is clearest when Δt > 0 and pairs actually fall in that branch.',
    },
    tauMinusMs: {
      meaning: 'Decay time constant of the depression branch.',
      increase: 'Depression persists over a wider post-before-pre window, increasing weight loss for longer negative Δt.',
      decrease: 'Depression is confined to closely spaced post-before-pre pairs.',
      caveat: 'Must be greater than zero; effects depend on which negative Δt pairs are present.',
    },
    initialWeight: {
      meaning: 'Synaptic weight before any pairing and starting point of the protocol trace.',
      increase: 'Starts closer to w_max, leaving less headroom for potentiation and more room for depression.',
      decrease: 'Starts closer to w_min, leaving less room for depression and more headroom for potentiation.',
      caveat: 'Must lie between w_min and w_max; the sign of the net protocol change can depend on this starting point because of bounds.',
    },
    minWeight: {
      meaning: 'Lower weight bound applied after every pair update.',
      increase: 'Raises the floor, limiting how far depression can reduce weight.',
      decrease: 'Allows weight to fall further under depression.',
      caveat: 'Must be less than maxWeight, and initialWeight must lie between the bounds.',
    },
    maxWeight: {
      meaning: 'Upper weight bound applied after every pair update.',
      increase: 'Raises the ceiling, allowing more potentiation before clipping.',
      decrease: 'Caps potentiation sooner and increases clipped-pair counts.',
      caveat: 'Must be greater than minWeight; clipping after each pair means order matters.',
    },
    preSpikeMs: {
      meaning: 'Presynaptic spike time for the single-pair evaluation.',
      increase: 'For a fixed postSpikeMs, reduces Δt = t_post − t_pre, pushing timing toward simultaneous (and potentially reversing the sign if it passes t_post).',
      decrease: 'For a fixed postSpikeMs, increases Δt, favouring potentiation when post is later.',
      caveat: 'Must lie in [0, 100] ms; it does not change the multi-pair trains.',
    },
    postSpikeMs: {
      meaning: 'Postsynaptic spike time for the single-pair evaluation.',
      increase: 'For a fixed preSpikeMs, increases Δt, favouring potentiation when Δt is positive.',
      decrease: 'Reduces Δt and can cross into depression when post precedes pre.',
      caveat: 'Must lie in [0, 100] ms; the pair classification depends on the difference, not on either time alone.',
    },
    preTrainMs: {
      meaning: 'Presynaptic spike train (strictly increasing times in [0, 100] ms) for the all-to-all protocol.',
      increase: 'Adding more spikes (up to 8) increases pair count and adds updates; moving times changes pair intervals.',
      decrease: 'Removing spikes reduces pair count; fewer than one is invalid.',
      caveat: 'Must contain 1–8 strictly increasing finite times in [0, 100] ms; all-to-all pairing means pair count is preCount × postCount.',
    },
    postTrainMs: {
      meaning: 'Postsynaptic spike train (strictly increasing times in [0, 100] ms) for the all-to-all protocol.',
      increase: 'Adding more spikes increases pair count and adds updates; later postsynaptic times shift many Δt values positive.',
      decrease: 'Removing spikes reduces pair count; earlier postsynaptic times shift Δt negative.',
      caveat: 'Must contain 1–8 strictly increasing finite times in [0, 100] ms; the protocol window must cover every pair.',
    },
  },
});

const HOPFIELD_GUIDE: ModelGuide = defineModelGuide(hopfieldModel, 'memora', 'MEMORA', {
  docPath: 'docs/science/associative-memory.md',
  concept:
    'A binary Hopfield-style associative memory. Bipolar patterns are stored with symmetric Hebbian outer-product weights; a corrupted or inverted cue is updated iteratively toward lower energy, and recall is judged against the stored target pattern.',
  biologicalMeaning:
    'The network illustrates associative pattern completion: sufficiently overlapping partial cues can converge to a stored pattern, while interference and spurious attractors limit capacity. It is a simplified computational memory, not a model of human memory or synaptic physiology.',
  equations: [
    'Patterns x^μ ∈ {−1, +1}^N; weights w_ij = (1/N) Σ_μ x_i^μ x_j^μ for i ≠ j, w_ii = 0',
    'Local field h_i = Σ_j w_ij s_j',
    'Update s_i ← +1 if h_i > 0, −1 if h_i < 0, unchanged if h_i = 0',
    'Energy E(s) = −(1/2) Σ_{i,j} w_ij s_i s_j = −Σ_{i<j} w_ij s_i s_j',
    'Retrieval accuracy = 1 − (bit errors after / N); exact recall requires zero bit errors',
  ],
  variables: [
    { symbol: 'N', meaning: 'Number of neurons, N = gridSize²', unit: 'neurons' },
    { symbol: 's_i', meaning: 'Binary state of neuron i', unit: '±1' },
    { symbol: 'x_i^μ', meaning: 'Bit i of stored pattern μ', unit: '±1' },
    { symbol: 'w_ij', meaning: 'Symmetric Hebbian weight from j to i', unit: 'dimensionless' },
    { symbol: 'h_i', meaning: 'Local field at neuron i', unit: 'dimensionless' },
    { symbol: 'E', meaning: 'Network energy', unit: 'dimensionless' },
    { symbol: 'p', meaning: 'Per-neuron cue flip probability', unit: 'probability' },
  ],
  assumptions: [
    'Neurons are binary (+1/−1) and weights are symmetric with zero diagonal; this is not a spiking or physiological network.',
    'Storage uses one-shot Hebbian outer products with 1/N normalisation; the conventional capacity is about 0.138·N patterns.',
    'Spurious attractors (mixture states, complements, other fixed points) can trap retrieval; converging is not the same as recalling the target.',
    'Asynchronous sweeps visit neurons in fixed index order; synchronous updates are not guaranteed to decrease energy and can cycle.',
    'The tie rule keeps the current state when h_i = 0; results depend on the cue, update mode, and this rule.',
  ],
  numericalMethod:
    'Discrete sweeps over N = gridSize² units. One iteration is one sweep: asynchronous Gauss–Seidel updates in index order, or synchronous Jacobi updates from the previous state. Retrieval stops at convergence or the iteration limit. Cue corruption draws one mulberry32(seed) value per neuron and flips bits when draw < p; p = 0 draws nothing.',
  outputs: [
    'Stored, target, cue, initial, and retrieved bipolar patterns.',
    'Flipped cue indices, bit errors before and after retrieval, retrieval accuracy, exact-recall and convergence flags.',
    'Iterations used, flips from cue, overlap with target, and the energy trace.',
    'Seed used (or null) and randomness mode.',
  ],
  outputInterpretation: [
    'Bit errors compare the retrieved pattern with the target, not with the cue; flips from the cue measure movement during retrieval.',
    'Exact recall requires every bit to match the target; converging to another fixed point is not exact recall.',
    'An increase in energy can occur under synchronous updates; asynchronous updates never increase energy at a single flip under the stated tie rule.',
    'A larger grid does not guarantee better recall for a fixed number of stored patterns; interference and cue corruption determine success.',
  ],
  parameterNotes: {
    gridSize: {
      meaning: 'Side length L of the square neuron grid; N = L². Even integers 4–12 are supported.',
      increase: 'Increases neuron count and pattern length, typically increasing storage capacity but also computation.',
      decrease: 'Shrinks the network; capacity falls and patterns are shorter.',
      caveat: 'Must be an even integer 4–12; changing it invalidates stored pattern strings because their length must equal L².',
    },
    patternsEncoded: {
      meaning: 'Stored bipolar patterns encoded as rows of "+"/"-" characters joined by "/".',
      increase: 'Not numeric; more stored patterns (up to 6) increase interference and can degrade recall under the capacity limit.',
      decrease: 'Fewer patterns reduce interference; at least one pattern is required.',
      caveat: 'The string is format-sensitive: each row must have gridSize² signs, and targetIndex must point to an existing pattern.',
    },
    targetIndex: {
      meaning: 'Zero-based index of the stored pattern chosen as the recall target.',
      increase: 'Selects a different stored pattern as the target; effect depends on that pattern’s cue overlap and corruption, not on the index itself.',
      decrease: 'Selects an earlier stored pattern; same caveat.',
      caveat: 'Must be an integer from 0 to patternCount − 1.',
    },
    noiseProbability: {
      meaning: 'Independent probability of flipping each cue bit before retrieval.',
      increase: 'Corrupts more cue bits, typically reducing overlap with the target and making exact recall less likely.',
      decrease: 'Leaves the cue closer to the target; at 0 the cue is exact and no seed is consumed.',
      caveat: 'Must lie between 0 and 0.5; the same nominal p can produce different outcomes for different seeds or grids.',
    },
    seed: {
      meaning: 'Seed for mulberry32 cue corruption; recorded and used only when flip probability > 0.',
      increase: 'Chooses a different reproducible corruption pattern; no monotonic scientific direction.',
      decrease: 'Chooses another reproducible corruption pattern; seed 0 is valid.',
      caveat: 'A reproducibility control, not a scientific parameter; at p = 0 it is unused and seedUsed is null.',
    },
    initMode: {
      meaning: 'Retrieval starts from the corrupted cue or its sign-inverted copy.',
      increase: 'Not numeric; "inverted" starts opposite the cue, typically moving retrieval away from the target.',
      decrease: 'Not applicable; "cue" is the standard starting condition.',
      caveat: 'Inverted starts can converge to a complement or another attractor; this is a teaching manipulation.',
    },
    updateMode: {
      meaning: 'Asynchronous sequential sweeps or synchronous parallel updates.',
      increase: 'Not numeric; synchronous updates can oscillate and have no guaranteed energy decrease.',
      decrease: 'Not applicable; asynchronous updates guarantee non-increasing energy at flips.',
      caveat: 'The choice changes convergence behaviour and results for the same cue and weights.',
    },
  },
});

export const CELLULAR_MEMORY_GUIDES: readonly ModelGuide[] = [LIF_GUIDE, STDP_GUIDE, HOPFIELD_GUIDE];
