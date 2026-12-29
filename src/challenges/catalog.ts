import type {
  ChallengeAttempt,
  ChallengeConfig,
  ChallengeDefinition,
  ChallengeId,
  ChallengeRunOutcome,
} from './types';
import { CHALLENGE_IDS } from './types';
import {
  executeArtificialChallenge,
  executeBasalGangliaChallenge,
  executeDdmChallenge,
  executeHopfieldChallenge,
  executeLifChallenge,
  executeNeurochemChallenge,
  executeStdpChallenge,
  executeWavesChallenge,
  validateArtificialChallengeConfig,
  validateBasalGangliaChallengeConfig,
  validateDdmChallengeConfig,
  validateHopfieldChallengeConfig,
  validateLifChallengeConfig,
  validateNeurochemChallengeConfig,
  validateStdpChallengeConfig,
  validateWavesChallengeConfig,
} from './validation';

/**
 * Curated NEUROCHALLENGES catalogue.
 *
 * Every challenge delegates execution and parameter validation to an existing
 * engine model. The objective functions in `validation.ts` read actual returned
 * metrics; no challenge equation or synthetic result is introduced here.
 */
export const CHALLENGES: readonly ChallengeDefinition[] = [
  {
    id: 'make-neuron-fire',
    title: 'Make the Neuron Fire',
    difficulty: 'Introductory',
    topic: 'Cellular neuroscience · Leaky integrate-and-fire neuron',
    researchQuestion:
      'How much constant current drive does a passive integrate-and-fire neuron need before it crosses threshold repeatedly?',
    background:
      'In the leaky integrate-and-fire model, constant current I pulls the membrane toward V_∞ = V_rest + R·I while the membrane time constant τ_m sets how quickly it approaches that value. A spike is recorded only when the membrane reaches threshold; then the model resets the voltage and holds it briefly during refractoriness. The model is a point neuron with a rule-based spike, not a simulation of ion-channel currents.',
    instructions: [
      'Start with the subthreshold current setting and run the LIF engine.',
      'Increase the constant current amplitude and/or membrane resistance within the valid schema range.',
      'Optionally test the membrane time constant to see how quickly the voltage approaches threshold.',
      'Run again and check the actual spike count and membrane-potential trace.',
    ],
    startingConfiguration: {
      currentAmplitude: 1,
      membraneResistance: 10,
      membraneTimeConstant: 20,
    },
    constraints: [
      'Only the three listed parameters may be changed. The neuron keeps resting potential −70 mV, threshold −55 mV, reset −75 mV, refractory period 2 ms, and a 500 ms window with dt = 0.1 ms.',
      'The run must pass the real LIF validator; invalid parameter combinations are rejected before execution.',
    ],
    objective: 'Run the real LIF engine with a valid constant-current configuration for 500 ms and record at least 3 spikes.',
    modelId: 'neurogenesis-lif',
    modelVersion: '1.0.0',
    modelName: 'Leaky integrate-and-fire neuron (LIF)',
    laboratoryId: 'neurogenesis',
    laboratoryName: 'NEUROGENESIS',
    fields: [
      {
        key: 'currentAmplitude',
        label: 'Constant current amplitude',
        description: 'Injected current I, in nA. The steady-state shift is R·I.',
        unit: 'nA',
        kind: 'number',
        min: 0,
        max: 10,
        step: 0.1,
        defaultValue: 1,
      },
      {
        key: 'membraneResistance',
        label: 'Membrane resistance',
        description: 'Input resistance R, in MΩ. Larger R converts the same current into a larger voltage shift.',
        unit: 'MΩ',
        kind: 'number',
        min: 1,
        max: 100,
        step: 1,
        defaultValue: 10,
      },
      {
        key: 'membraneTimeConstant',
        label: 'Membrane time constant',
        description: 'Leak time constant τ_m, in ms. Controls how quickly the voltage approaches V_∞.',
        unit: 'ms',
        kind: 'number',
        min: 1,
        max: 100,
        step: 1,
        defaultValue: 20,
      },
    ],
    references: ['gerstner-2014', 'abbott-1999', 'hodgkin-huxley-1952'],
    limitations: [
      'A point neuron with no dendrites, axon, action-potential waveform, or ion-channel gating.',
      'Spikes are rule-based threshold events; the model has no channel noise, adaptation, or bursting.',
      'Meeting the firing target demonstrates model integration, not the behaviour of a real neuron.',
    ],
    validateConfig: validateLifChallengeConfig,
    run: executeLifChallenge,
    solutionExplanation:
      'For constant current, the model approaches V_∞ = V_rest + R·I = −70 + R·I mV. With R = 10 MΩ, the steady state exceeds the −55 mV threshold when I > 1.5 nA. Raising the current amplitude to about 2.5 nA (or increasing R) makes the membrane cross threshold repeatedly; the refractory period then limits the maximum rate. A current amplitude of 2.5 nA with R = 10 MΩ and τ_m = 20 ms produces more than the required 3 spikes in 500 ms.',
  },
  {
    id: 'discover-stdp-window',
    title: 'Discover the STDP Window',
    difficulty: 'Intermediate',
    topic: 'Synaptic plasticity · Pair-based STDP',
    researchQuestion:
      'Which spike ordering produces potentiation, and what timing difference places a pair inside the potentiation window?',
    background:
      'The implemented pair-based STDP rule uses Δt = t_post − t_pre. Positive Δt (pre before post) produces potentiation Δw = +A+·exp(−Δt/τ+); negative Δt (post before pre) produces depression Δw = −A−·exp(Δt/τ−); Δt = 0 gives zero change. The multi-pair protocol pairs every pre spike with every post spike and clips the weight after each event.',
    instructions: [
      'Run the starting configuration and read the single-pair Δt, classification, and weight change.',
      'Adjust the single presynaptic and postsynaptic spike times so the presynaptic spike comes before the postsynaptic spike by 5–25 ms.',
      'You may vary A+ and A−, but keep the fixed all-to-all trains so both branches still appear.',
      'Run again and confirm that the single pair potentiates while the protocol still contains depression pairs too.',
    ],
    startingConfiguration: {
      preSpikeMs: 35,
      postSpikeMs: 20,
      aPlus: 0.05,
      aMinus: 0.05,
    },
    constraints: [
      'Single-pair spike times must lie within 0–100 ms; amplitudes must stay within the STDP schema ranges.',
      'The fixed presynaptic train [10, 30, 50] ms and postsynaptic train [25, 45, 65] ms stay unchanged, as do the initial weight and clipping bounds.',
    ],
    objective:
      'Produce a single pair with pre-before-post timing 5–25 ms apart, a positive raw weight change, and a protocol containing at least one potentiation and one depression pair.',
    modelId: 'memora-stdp',
    modelVersion: '1.0.0',
    modelName: 'Pair-based spike-timing-dependent plasticity (STDP)',
    laboratoryId: 'memora',
    laboratoryName: 'MEMORA',
    fields: [
      {
        key: 'preSpikeMs',
        label: 'Presynaptic spike time',
        description: 'Time of the single presynaptic spike, in ms.',
        unit: 'ms',
        kind: 'number',
        min: 0,
        max: 100,
        step: 0.5,
        defaultValue: 35,
      },
      {
        key: 'postSpikeMs',
        label: 'Postsynaptic spike time',
        description: 'Time of the single postsynaptic spike, in ms.',
        unit: 'ms',
        kind: 'number',
        min: 0,
        max: 100,
        step: 0.5,
        defaultValue: 20,
      },
      {
        key: 'aPlus',
        label: 'Potentiation amplitude A+',
        description: 'Scale of the positive branch; must be greater than zero.',
        unit: 'weight',
        kind: 'number',
        min: 0.001,
        max: 0.5,
        step: 0.005,
        defaultValue: 0.05,
      },
      {
        key: 'aMinus',
        label: 'Depression amplitude A−',
        description: 'Scale of the negative branch; must be greater than zero.',
        unit: 'weight',
        kind: 'number',
        min: 0.001,
        max: 0.5,
        step: 0.005,
        defaultValue: 0.05,
      },
    ],
    references: ['markram-1997', 'bi-poo-1998', 'caporale-dan-2008'],
    limitations: [
      'A phenomenological pair rule, not a universal law of synaptic plasticity; triplet, voltage-dependent, and modulatory effects are absent.',
      'The all-to-all pairing scheme and clipping after each pair are modelling choices that change protocol-level outcomes.',
      'One synapse is modelled; there are no dendrites, cell types, or interactions between neighbouring synapses.',
    ],
    validateConfig: validateStdpChallengeConfig,
    run: executeStdpChallenge,
    solutionExplanation:
      'Δt is defined as t_post − t_pre. With the starting values (pre 35 ms, post 20 ms), Δt = −15 ms, so the single pair falls in the depression branch. Put the presynaptic spike before the postsynaptic spike, for example pre = 20 ms and post = 30 ms: Δt = +10 ms, which is inside the 5–25 ms target window and gives a positive raw Δw = +0.05·exp(−10/20) ≈ +0.0303. The unchanged trains [10, 30, 50] and [25, 45, 65] still create both positive and negative timing differences, so the protocol reports potentiation and depression pairs.',
  },
  {
    id: 'recover-memory',
    title: 'Recover the Memory',
    difficulty: 'Intermediate',
    topic: 'Associative memory · Hopfield-style network',
    researchQuestion:
      'How much cue corruption can a small Hopfield-style network tolerate and still retrieve the stored pattern exactly?',
    background:
      'The Hopfield-style memory stores three orthogonal bipolar patterns in symmetric Hebbian weights with zero self-connections. A seeded noise process flips cue bits with probability p; retrieval updates neurons toward the sign of their local field, with asynchronous sweeps guaranteed not to increase the energy at a flip. Converging to some pattern is not the same as exact recall: the retrieved pattern must match the target bit for bit.',
    instructions: [
      'Run the starting configuration and inspect how many cue bits were corrupted and how many errors remain after retrieval.',
      'Lower the flip probability and/or choose another seed to change the corruption pattern.',
      'Use asynchronous updates and increase the iteration limit if retrieval needs more sweeps.',
      'Run again and check that the cue was actually corrupted, retrieval converged, and bit errors after retrieval are zero.',
    ],
    startingConfiguration: {
      noiseProbability: 0.4,
      seed: 1,
      iterationLimit: 1,
      updateMode: 'asynchronous',
    },
    constraints: [
      'The 10 × 10 network, its three stored default patterns, target pattern 0, and cue initialisation are fixed.',
      'Flip probability must lie in 0–0.5, seed must be an integer in 0–1,000,000, and iteration limit in 1–100.',
      'A cue with zero flipped bits does not satisfy the challenge.',
    ],
    objective:
      'Start from a genuinely corrupted cue, retrieve the stored target bit for bit, and converge within the configured iteration limit.',
    modelId: 'memora-hopfield',
    modelVersion: '1.0.0',
    modelName: 'Hebbian associative memory (Hopfield network)',
    laboratoryId: 'memora',
    laboratoryName: 'MEMORA',
    fields: [
      {
        key: 'noiseProbability',
        label: 'Cue flip probability',
        description: 'Independent probability that each cue bit is flipped, per neuron. Zero gives no corruption.',
        unit: 'probability',
        kind: 'number',
        min: 0,
        max: 0.5,
        step: 0.01,
        defaultValue: 0.4,
      },
      {
        key: 'seed',
        label: 'Noise seed',
        description: 'Seed for mulberry32 cue corruption. Not used when the flip probability is zero.',
        kind: 'number',
        min: 0,
        max: 1000000,
        step: 1,
        defaultValue: 1,
      },
      {
        key: 'iterationLimit',
        label: 'Iteration limit',
        description: 'Maximum retrieval sweeps before the run stops.',
        unit: 'sweeps',
        kind: 'number',
        min: 1,
        max: 100,
        step: 1,
        defaultValue: 1,
      },
      {
        key: 'updateMode',
        label: 'Update mode',
        description: 'Asynchronous updates one neuron at a time (energy non-increasing on flips) or all neurons at once.',
        kind: 'select',
        options: [
          { value: 'asynchronous', label: 'Asynchronous · sequential sweeps' },
          { value: 'synchronous', label: 'Synchronous · parallel updates' },
        ],
        defaultValue: 'asynchronous',
      },
    ],
    references: ['hopfield-1982', 'hebb-1949', 'amit-gutfreund-sompolinsky-1985'],
    limitations: [
      'A simplified binary associative memory, not a model of human memory.',
      'Spurious attractors and pattern interference can prevent exact recall; convergence alone does not imply success.',
      'Storage uses one-shot Hebbian outer products and fixed update order; no spike timing, online plasticity, or anatomy is represented.',
    ],
    validateConfig: validateHopfieldChallengeConfig,
    run: executeHopfieldChallenge,
    solutionExplanation:
      'The starting cue flips about 40% of bits, which is far outside the basin of attraction of the stored pattern, and only 10 sweeps are allowed. Reduce the flip probability to about 0.1 (still enough that a 100-bit cue is almost certainly corrupted) and allow more asynchronous sweeps, for example 30. With seed 1, p = 0.1 and asynchronous updates, the network converges back to the stored target with zero bit errors after retrieval. Asynchronous updates are the safer choice because each flip does not increase energy; synchronous updates can oscillate.',
  },
  {
    id: 'decode-decision',
    title: 'Decode the Decision',
    difficulty: 'Introductory',
    topic: 'Cognitive neuroscience · Drift diffusion model',
    researchQuestion:
      'How do drift rate, boundary separation, and noise shape choice proportions and timeouts in a two-choice evidence accumulator?',
    background:
      'The drift diffusion model accumulates noisy evidence dx = v·dt + σ·dW between symmetric boundaries ±a. Positive drift favours the upper boundary. A trial that reaches neither boundary by the maximum duration is a timeout: it is reported as a timeout, never forced to a boundary, and excluded from decision-time statistics.',
    instructions: [
      'Run the starting configuration and inspect upper, lower, and timeout counts across 200 simulated trials.',
      'Adjust drift rate, boundary separation, and noise magnitude within their ranges.',
      'Run again and check all three criteria: at least 65% upper choices, at most 15% timeouts, and at least 170 completed trials.',
      'Use the first-trial trajectory only as an illustration; the objective uses all 200 trials.',
    ],
    startingConfiguration: {
      driftRate: 0,
      boundarySeparation: 2.2,
      noiseSigma: 2.4,
    },
    constraints: [
      'Trial count is fixed at 200, seed 42, dt = 1 ms, and maximum duration 2000 ms. These are simulated trials, not participant data.',
      'Drift must lie in −5 to +5 ev/s, boundary separation in 0.5–3.0 ev, and noise in 0.2–5.0 ev/√s.',
    ],
    objective:
      'Across 200 seeded simulated trials, choose the upper boundary on at least 65% of trials, time out on at most 15%, and complete at least 170 trials.',
    modelId: 'cognition-ddm',
    modelVersion: '1.0.0',
    modelName: 'Drift Diffusion Model of two-choice decisions',
    laboratoryId: 'cognition',
    laboratoryName: 'COGNITION',
    fields: [
      {
        key: 'driftRate',
        label: 'Drift rate',
        description: 'Mean evidence accumulation rate v, in evidence units per second. Positive values favour the upper boundary.',
        unit: 'ev/s',
        kind: 'number',
        min: -5,
        max: 5,
        step: 0.1,
        defaultValue: 0,
      },
      {
        key: 'boundarySeparation',
        label: 'Boundary separation',
        description: 'Half-separation a of symmetric boundaries ±a, in evidence units.',
        unit: 'ev',
        kind: 'number',
        min: 0.5,
        max: 3,
        step: 0.05,
        defaultValue: 2.2,
      },
      {
        key: 'noiseSigma',
        label: 'Noise magnitude',
        description: 'Diffusion magnitude σ, in evidence units per √second.',
        unit: 'ev/√s',
        kind: 'number',
        min: 0.2,
        max: 5,
        step: 0.1,
        defaultValue: 2.4,
      },
    ],
    references: ['ratcliff-1978', 'ratcliff-mckoon-2008', 'bogacz-2006'],
    limitations: [
      'A simplified two-choice model, not a complete account of human cognition; parameters are not direct measures of traits.',
      'Euler–Maruyama time is discrete at step boundaries, and parameters are constant within a trial.',
      'Simulated trials are independent and identically distributed, with no learning, practice, or participant data.',
    ],
    validateConfig: validateDdmChallengeConfig,
    run: executeDdmChallenge,
    solutionExplanation:
      'With zero drift, choices are split roughly evenly between the two boundaries regardless of the other controls, so the upper-choice target fails. Set a clearly positive drift, for example +2.0 ev/s. Wide boundaries (2.2 ev) and high noise (2.4 ev/√s) cause timeouts within 2000 ms; reducing boundary separation toward 1.2 ev and noise toward 1.0 ev/√s raises the completed count while the positive drift keeps the upper share above 65%. With those values, nearly all 200 trials complete and the upper boundary dominates. Timeouts remain possible in principle and are never converted into choices.',
  },
  {
    id: 'restore-circuit-balance',
    title: 'Restore Circuit Balance',
    difficulty: 'Intermediate',
    topic: 'Systems neuroscience · Reduced basal ganglia rate circuit',
    researchQuestion:
      'How do effective dopamine modulation and pathway gains change GPi/SNr output and thalamus activity in a reduced circuit?',
    background:
      'The NEUROPATH model is a seven-population firing-rate circuit with rectifying activation and explicit Euler integration. Effective dopamine modulation d scales cortical drive to the direct pathway by d and to the indirect pathway by 1.5 − 0.5·d. GPi/SNr output inhibits the thalamus. Lowering d weakens direct drive and strengthens indirect drive, which in this reduced model raises GPi/SNr output and lowers thalamus activity.',
    instructions: [
      'Run the baseline configuration and inspect final GPi/SNr output and thalamus activity.',
      'Adjust effective dopamine modulation and pathway gains within their valid ranges.',
      'Run the 1000 ms simulation again and check that final GPi/SNr output is at least 0.90 a.u. and final thalamus activity is at most 0.30 a.u.',
      'Read the circuit caveat: this is a target in an educational rate model, not a clinical goal.',
    ],
    startingConfiguration: {
      dopamineModulation: 1,
      directPathwayGain: 1,
      indirectPathwayGain: 1,
      subthalamicDrive: 1,
    },
    constraints: [
      'Cortical input is fixed at 1.0, timestep at 1 ms, duration at 1000 ms, and the initial activities are all zero.',
      'Controls must stay inside the NEUROPATH schema ranges: dopamine modulation 0–1.5, gains and STN drive 0–2.',
    ],
    objective:
      'Using the real reduced basal ganglia circuit for 1000 ms, reach final GPi/SNr output of at least 0.90 a.u. while keeping final thalamus activity at or below 0.30 a.u.',
    modelId: 'neuropath-basal-ganglia',
    modelVersion: '1.0.0',
    modelName: 'Reduced basal ganglia rate network',
    laboratoryId: 'neuropath',
    laboratoryName: 'NEUROPATH',
    fields: [
      {
        key: 'dopamineModulation',
        label: 'Effective dopamine modulation',
        description: 'Effective control d: direct-pathway cortical drive is multiplied by d; indirect-pathway drive by 1.5 − 0.5·d. Baseline is 1.0.',
        unit: 'a.u.',
        kind: 'number',
        min: 0,
        max: 1.5,
        step: 0.05,
        defaultValue: 1,
      },
      {
        key: 'directPathwayGain',
        label: 'Direct-pathway gain',
        description: 'Multiplier on cortical drive to the direct striatum.',
        unit: '×',
        kind: 'number',
        min: 0,
        max: 2,
        step: 0.05,
        defaultValue: 1,
      },
      {
        key: 'indirectPathwayGain',
        label: 'Indirect-pathway gain',
        description: 'Multiplier on cortical drive to the indirect striatum.',
        unit: '×',
        kind: 'number',
        min: 0,
        max: 2,
        step: 0.05,
        defaultValue: 1,
      },
      {
        key: 'subthalamicDrive',
        label: 'STN drive',
        description: 'Multiplier on hyperdirect cortical drive to the STN and on its tonic input.',
        unit: '×',
        kind: 'number',
        min: 0,
        max: 2,
        step: 0.05,
        defaultValue: 1,
      },
    ],
    references: ['albin-1989', 'delong-1990', 'gerfen-surmeier-2011'],
    limitations: [
      'A reduced firing-rate model with seven lumped populations; no spiking, synchrony, oscillations, or detailed anatomy.',
      'Weights, time constants, and the rectified activation are illustrative, not fitted physiological values.',
      'Not a model of Parkinson’s disease or any patient, with no clinical or predictive validity; the educational preset is not a treatment recommendation.',
    ],
    validateConfig: validateBasalGangliaChallengeConfig,
    run: executeBasalGangliaChallenge,
    solutionExplanation:
      'At baseline (all gains and d = 1.0) the circuit settles near GPi/SNr output 0.53 a.u. and thalamus 0.58 a.u., missing both targets. Lower effective dopamine modulation to about 0.35 while leaving the gains at 1.0. Then direct-pathway drive is multiplied by 0.35 and indirect-pathway drive by 1.325, so GPi/SNr output rises to roughly 1.09 a.u. and thalamus falls to roughly 0.13 a.u. — both targets are met. Raising indirect gain or lowering direct gain has a similar direction; reducing STN drive lowers GPi/SNr output and pushes the circuit the opposite way. These are model-specific effects in an educational rate circuit, not clinical predictions.',
  },
  {
    id: 'recover-signal',
    title: 'Recover the Signal',
    difficulty: 'Intermediate',
    topic: 'Neural signal analysis · Synthetic spectrum and filtering',
    researchQuestion:
      'Can a band-pass filter and a sensible noise level recover a 10 Hz alpha-band component from a noisy synthetic mixture?',
    background:
      'WAVES generates a strictly synthetic signal from three sinusoids (6, 10, and 25 Hz) plus seeded Gaussian noise. It then computes time statistics, a windowed single-sided spectrum and PSD, peak frequencies, conventional band powers, an STFT spectrogram, and an optional zero-phase frequency-domain filter. All spectral peaks are bin centres and the synthetic signal is not EEG.',
    instructions: [
      'Run the starting configuration and note where the dominant peak falls and how much power is in the alpha band (8–13 Hz).',
      'Choose a filter mode and cutoffs that keep the 10 Hz component while attenuating the 6 Hz and 25 Hz components.',
      'Adjust the additive noise level, keeping it at least 0.25 mV.',
      'Run again and verify all four criteria using the actual spectrum and band powers.',
    ],
    startingConfiguration: {
      noiseLevelMv: 2,
      filterMode: 'bandstop',
      filterLowHz: 8,
      filterHighHz: 13,
    },
    constraints: [
      'The synthetic mixture (6 Hz 0.7 mV, 10 Hz 1.0 mV, 25 Hz 0.4 mV), sampling (512 Hz, 2 s), Hann window, seed 7, and band-power definitions are fixed.',
      'Filter cutoffs must produce a valid WAVES configuration: 0 < low < high < Nyquist and width at least 2 Hz. Noise must stay in 0–5 mV.',
    ],
    objective:
      'With additive noise of at least 0.25 mV, make 9.5–10.5 Hz the dominant peak, put at least 60% of estimated power in the alpha band, and keep peak amplitude at least 0.70 mV.',
    modelId: 'waves-synthetic-spectrum',
    modelVersion: '1.0.0',
    modelName: 'Synthetic neural-like signal and spectral analysis',
    laboratoryId: 'waves',
    laboratoryName: 'WAVES',
    fields: [
      {
        key: 'noiseLevelMv',
        label: 'Noise level σ',
        description: 'Standard deviation of additive seeded Gaussian noise, in mV.',
        unit: 'mV',
        kind: 'number',
        min: 0,
        max: 5,
        step: 0.05,
        defaultValue: 2,
      },
      {
        key: 'filterMode',
        label: 'Filter mode',
        description: 'Zero-phase frequency-domain filter applied before analysis.',
        kind: 'select',
        options: [
          { value: 'none', label: 'None' },
          { value: 'bandpass', label: 'Band-pass' },
          { value: 'bandstop', label: 'Band-stop' },
        ],
        defaultValue: 'bandstop',
      },
      {
        key: 'filterLowHz',
        label: 'Lower cutoff',
        description: 'Lower filter cutoff in Hz (1 Hz raised-cosine transition half-width).',
        unit: 'Hz',
        kind: 'number',
        min: 1,
        max: 40,
        step: 0.5,
        defaultValue: 8,
      },
      {
        key: 'filterHighHz',
        label: 'Upper cutoff',
        description: 'Upper filter cutoff in Hz; must exceed the lower cutoff by at least 2 Hz.',
        unit: 'Hz',
        kind: 'number',
        min: 2,
        max: 60,
        step: 0.5,
        defaultValue: 13,
      },
    ],
    references: ['nunez-srinivasan-2006', 'buzsaki-draguhn-2004', 'harris-1978'],
    limitations: [
      'Signals are synthetic sums of stationary sinusoids and seeded noise, not cortical-column models, recordings, or clinical EEG.',
      'Frequency bands are conventions; a band label does not identify a mental state or function.',
      'Finite-window spectra leak, peak frequencies sit on a bin grid, and a filter cannot recover information removed inside a stop band or separate overlapping components perfectly.',
    ],
    validateConfig: validateWavesChallengeConfig,
    run: executeWavesChallenge,
    solutionExplanation:
      'The starting configuration is actively removing the alpha component: a band-stop filter over 8–13 Hz suppresses the 10 Hz sinusoid, and 2 mV of noise spreads power across the spectrum. Switch to band-pass mode with cutoffs around 8–13 Hz (or 7–14 Hz, remembering the 1 Hz raised-cosine transition on each edge) so 6 Hz and 25 Hz are attenuated while 10 Hz passes. Lower noise to a moderate value such as 0.5 mV. With a 512 Hz sample rate over 2 s, Δf is 0.25 Hz, so 10 Hz is a bin centre. The peak then lands at 10 Hz with amplitude near 1.0 mV, and most estimated power lies in the alpha band. Noise cannot be filtered from inside the pass band; keep the pass band narrow around alpha and accept that the filter is not perfect.',
  },
  {
    id: 'explore-clearance',
    title: 'Explore Neurotransmitter Clearance',
    difficulty: 'Intermediate',
    topic: 'Synaptic transmission · Release, clearance, and receptor occupancy',
    researchQuestion:
      'How do release amount, clearance rate, and receptor affinity jointly determine peak concentration, receptor occupancy, and recovery?',
    background:
      'NEUROCHEM solves dC/dt = R(t) − k_c·C for a rectangular release pulse with exact exponential updates, then computes equilibrium occupancy θ = C/(K_d + C). All concentrations and constants use arbitrary model units. Occupancy is a binding approximation, not a postsynaptic current or clinical effect.',
    instructions: [
      'Run the starting configuration and inspect peak concentration, peak occupancy, half-recovery, and final concentration.',
      'Adjust release magnitude, release duration, clearance rate, and receptor K_d within their ranges.',
      'Run again and check that peak concentration and occupancy are high enough, half-recovery occurs within 1000 ms of the peak, and concentration falls to at most 20% of peak by the end of the window.',
      'Vary one control at a time to see the trade-off between raising the peak and clearing it quickly.',
    ],
    startingConfiguration: {
      releaseMagnitude: 1,
      releaseDurationMs: 50,
      clearanceRatePerS: 1,
      receptorKd: 2,
    },
    constraints: [
      'The release pulse starts at 100 ms; timestep is 1 ms and the window is 2000 ms. Units are arbitrary model units (a.u.).',
      'Controls must remain in the NEUROCHEM schema ranges: release 0–10 a.u./s, duration 5–200 ms, clearance 0.1–10 /s, K_d 0.1–2.0 a.u.',
    ],
    objective:
      'In the 2000 ms NEUROCHEM run, reach peak concentration at least 0.15 a.u. and peak occupancy at least 30%, reach half of peak concentration within 1000 ms after the peak, and clear to at most 20% of peak by the end.',
    modelId: 'neurochem-release-occupancy',
    modelVersion: '1.0.0',
    modelName: 'Synaptic release, clearance, and receptor occupancy',
    laboratoryId: 'neurochem',
    laboratoryName: 'NEUROCHEM',
    fields: [
      {
        key: 'releaseMagnitude',
        label: 'Release magnitude R',
        description: 'Release rate during the rectangular pulse, in model units per second.',
        unit: 'a.u./s',
        kind: 'number',
        min: 0,
        max: 10,
        step: 0.25,
        defaultValue: 1,
      },
      {
        key: 'releaseDurationMs',
        label: 'Release duration',
        description: 'Width of the release pulse, in ms. The pulse must fit within the 2000 ms window.',
        unit: 'ms',
        kind: 'number',
        min: 5,
        max: 200,
        step: 5,
        defaultValue: 50,
      },
      {
        key: 'clearanceRatePerS',
        label: 'Clearance rate k_c',
        description: 'First-order clearance rate constant in 1/s. The decay time constant after release is 1/k_c.',
        unit: '1/s',
        kind: 'number',
        min: 0.1,
        max: 10,
        step: 0.1,
        defaultValue: 1,
      },
      {
        key: 'receptorKd',
        label: 'Receptor K_d',
        description: 'Dissociation constant in model units. Lower values mean higher affinity and higher occupancy at the same concentration.',
        unit: 'a.u.',
        kind: 'number',
        min: 0.1,
        max: 2,
        step: 0.05,
        defaultValue: 2,
      },
    ],
    references: ['kandel-2021', 'purves-neuroscience', 'destexhe-1994'],
    limitations: [
      'A single well-mixed compartment with one rectangular pulse and first-order clearance; diffusion, uptake transporters, and enzymatic pathways are lumped or omitted.',
      'Occupancy is an equilibrium single-site approximation without binding kinetics, cooperativity, desensitisation, or downstream signalling.',
      'Units are arbitrary and the model is not a drug, dose, pharmacokinetic, or clinical model; occupancy does not predict a brain effect.',
    ],
    validateConfig: validateNeurochemChallengeConfig,
    run: executeNeurochemChallenge,
    solutionExplanation:
      'The starting parameters produce too little release and too low affinity: peak concentration is about 0.05 a.u., so occupancy is only about 2%. Raising release to 8 a.u./s and lowering K_d to 0.4 a.u. raises the peak concentration to roughly 0.37 a.u. and occupancy to roughly 48% at K_d 0.4 (θ = 0.37/(0.4+0.37)). Using clearance k_c = 3 /s gives a decay time constant of 1/3 s; half of the peak is reached about 0.23 s after the pulse ends (around 380 ms), and by 2000 ms only about 0.4% of the peak remains, satisfying both the half-recovery and final-clearance criteria. Higher k_c clears faster and reduces the peak during a fixed pulse, so the release and clearance controls must be balanced.',
  },
  {
    id: 'train-network',
    title: 'Train the Network',
    difficulty: 'Introductory',
    topic: 'Artificial networks · Backpropagation on XOR',
    researchQuestion:
      'Which learning rate and epoch budget let a small feedforward network learn the non-linear XOR teaching set?',
    background:
      'The artificial network is a fully connected 2 → 4 → 1 network with sigmoid or tanh activations, trained by full-batch gradient descent on mean squared error over four fixed XOR samples. Weights start from seeded Xavier-uniform initialisation. XOR is not linearly separable, so the hidden layer and enough training are required; a very small learning rate or epoch budget underfits.',
    instructions: [
      'Run the starting configuration and read the loss curve, final loss, and accuracy on the four XOR samples.',
      'Increase the learning rate and/or the number of epochs within their ranges. You may also switch activation or change the initialisation seed.',
      'Run again and check that all four XOR samples are classified correctly, final loss is at most 0.05, and loss fell below its initial value.',
      'Remember that accuracy is measured only on four fixed teaching samples, not on new data.',
    ],
    startingConfiguration: {
      learningRate: 0.01,
      epochs: 50,
      activation: 'tanh',
      initSeed: 7,
    },
    constraints: [
      'The 2 → 4 → 1 architecture, XOR dataset, and four teaching samples are fixed. Only learning rate, epochs, activation, and init seed may be changed.',
      'Learning rate must lie in 0.01–1.0, epochs in 25–1000 (integer steps of 25), and seed in 0–100.',
    ],
    objective:
      'Train the real 2 → 4 → 1 network on XOR to 100% accuracy with final mean squared error at most 0.05 and lower than the initial loss.',
    modelId: 'neurosynth-artificial-network',
    modelVersion: '1.0.0',
    modelName: 'Artificial feedforward network with backpropagation',
    laboratoryId: 'neurosynth',
    laboratoryName: 'NEUROSYNTH',
    fields: [
      {
        key: 'learningRate',
        label: 'Learning rate η',
        description: 'Full-batch gradient-descent step size.',
        kind: 'number',
        min: 0.01,
        max: 1,
        step: 0.01,
        defaultValue: 0.01,
      },
      {
        key: 'epochs',
        label: 'Training epochs',
        description: 'Number of full-batch passes over the four XOR samples.',
        unit: 'epochs',
        kind: 'number',
        min: 25,
        max: 1000,
        step: 25,
        defaultValue: 50,
      },
      {
        key: 'activation',
        label: 'Activation',
        description: 'Activation function applied to both hidden and output units.',
        kind: 'select',
        options: [
          { value: 'tanh', label: 'tanh' },
          { value: 'sigmoid', label: 'sigmoid' },
        ],
        defaultValue: 'tanh',
      },
      {
        key: 'initSeed',
        label: 'Initialisation seed',
        description: 'Seed for deterministic Xavier-uniform initial weights.',
        kind: 'number',
        min: 0,
        max: 100,
        step: 1,
        defaultValue: 7,
      },
    ],
    references: ['rumelhart-hinton-williams-1986', 'mcculloch-pitts-1943', 'dayan-abbott-2001'],
    limitations: [
      'A small fully connected feedforward network is a simplified artificial learning system, not a model of brain learning.',
      'Training uses full-batch gradient descent on four fixed, noise-free samples; there is no validation split, and teaching-set accuracy does not show generalisation.',
      'XOR can settle in a local minimum depending on initialisation and learning rate; backpropagation is a mathematical method, not a biological claim.',
    ],
    validateConfig: validateArtificialChallengeConfig,
    run: executeArtificialChallenge,
    solutionExplanation:
      'At learning rate 0.01 for only 50 epochs, the weights move too little and the network underfits XOR. Raise the learning rate to 0.5 and train for 800 epochs with tanh activation and seed 7. This gives the gradient steps enough size and iterations to reduce the mean squared error well below 0.05 and classify all four XOR samples correctly. If a different seed or sigmoid stalls at a higher loss, that is an actual local-minimum outcome; try another seed or learning rate and compare the real loss curves.',
  },
];

const challengesById = new Map<ChallengeId, ChallengeDefinition>(
  CHALLENGES.map((challenge) => [challenge.id, challenge]),
);

export function listChallenges(): readonly ChallengeDefinition[] {
  return CHALLENGES;
}

export function getChallenge(id: string): ChallengeDefinition | undefined {
  return challengesById.get(id as ChallengeId);
}

export function requireChallenge(id: string): ChallengeDefinition {
  const challenge = getChallenge(id);
  if (!challenge) throw new Error(`Unknown NEUROCHALLENGE "${id}".`);
  return challenge;
}

export function startingConfigurationFor(id: string): ChallengeConfig {
  return { ...requireChallenge(id).startingConfiguration };
}

/**
 * Validate and execute one challenge through the real existing engine.
 * Invalid configurations throw before any model run starts.
 */
export function runChallenge(id: string, config?: ChallengeConfig): ChallengeRunOutcome {
  const challenge = requireChallenge(id);
  const submitted = config ?? challenge.startingConfiguration;
  const validation = challenge.validateConfig(submitted);
  if (!validation.valid) {
    const reasons = validation.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(' ');
    throw new Error(`Invalid configuration for “${challenge.title}”. ${reasons}`);
  }
  return challenge.run({ ...submitted });
}

/** Convert a completed run to the compact attempt record persisted locally. */
export function attemptFromOutcome(outcome: ChallengeRunOutcome): ChallengeAttempt {
  return {
    challengeId: outcome.challengeId,
    modelId: outcome.modelId,
    modelVersion: outcome.modelVersion,
    ranAt: outcome.ranAt,
    config: { ...outcome.config },
    passed: outcome.evaluation.passed,
    metrics: outcome.metrics.map((item) => ({ ...item })),
    criteria: outcome.evaluation.criteria.map((item) => ({ ...item })),
    explanation: outcome.evaluation.explanation,
    guidance: [...outcome.evaluation.guidance],
  };
}

/** Catalog integrity check used by tests and diagnostics. */
export function challengeCatalogueIssues(): string[] {
  const issues: string[] = [];
  if (CHALLENGES.length !== CHALLENGE_IDS.length) issues.push('Challenge count does not match the ID list.');
  const seen = new Set<string>();
  for (const challenge of CHALLENGES) {
    if (seen.has(challenge.id)) issues.push(`Duplicate challenge ID: ${challenge.id}`);
    seen.add(challenge.id);
    for (const field of challenge.fields) {
      if (!(field.key in challenge.startingConfiguration)) {
        issues.push(`${challenge.id}: field ${field.key} has no starting value.`);
      } else if (challenge.startingConfiguration[field.key] !== field.defaultValue) {
        issues.push(`${challenge.id}: field ${field.key} default differs from its starting value.`);
      }
    }
    for (const key of Object.keys(challenge.startingConfiguration)) {
      if (!challenge.fields.some((field) => field.key === key)) {
        issues.push(`${challenge.id}: starting key ${key} has no field definition.`);
      }
    }
  }
  return issues;
}
