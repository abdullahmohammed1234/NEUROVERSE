import { ddmModel } from '@/engine/cognition/ddm';
import { basalGangliaModel } from '@/engine/networks/basal-ganglia';
import { wavesModel } from '@/engine/signals/waves';
import { neurochemModel } from '@/engine/synapses/neurochem';
import { defineModelGuide, type ModelGuide } from './types';

const DDM_GUIDE: ModelGuide = defineModelGuide(ddmModel, 'cognition', 'COGNITION', {
  docPath: 'docs/science/drift-diffusion-model.md',
  concept:
    'A two-choice drift diffusion model (DDM). Noisy evidence accumulates from a starting point until it reaches one of two symmetric boundaries, or the maximum duration expires as a timeout.',
  biologicalMeaning:
    'The DDM is a simplified computational account of speed–accuracy trade-offs in two-choice decisions: drift, noise, boundary separation, starting point, and non-decision time shape choices and response times. Parameters are fitted constructs, not direct measures of psychological traits or neural activity.',
  equations: [
    'dx = v dt + σ dW_t;   boundaries ±a;   x(0) = (2z − 1)·a',
    'Euler–Maruyama: x_(k+1) = x_k + v·Δt + σ·sqrt(Δt)·ε_k,  ε_k ~ N(0, 1)',
    'Upper decision when x ≥ +a; lower decision when x ≤ −a; first crossing ends the trial',
    'Decision time = k·Δt (no within-step interpolation); reaction time = decision time + t_er',
    'Timeout if neither boundary is reached within round(duration/dt) steps; outcome is null, never forced',
  ],
  variables: [
    { symbol: 'x', meaning: 'Accumulated evidence', unit: 'evidence units' },
    { symbol: 'v', meaning: 'Drift rate', unit: 'evidence/s' },
    { symbol: 'σ', meaning: 'Diffusion magnitude (noise)', unit: 'evidence/√s' },
    { symbol: 'W_t', meaning: 'Standard Wiener process', unit: '—' },
    { symbol: 'a', meaning: 'Half-separation of symmetric boundaries ±a', unit: 'evidence units' },
    { symbol: 'z', meaning: 'Relative starting point (0.5 unbiased)', unit: 'fraction' },
    { symbol: 't_er', meaning: 'Non-decision time added to reaction time', unit: 'ms' },
    { symbol: 'Δt', meaning: 'Integration timestep', unit: 'ms' },
  ],
  assumptions: [
    'Two symmetric boundaries and constant drift, noise, starting point, and non-decision time within a trial; no time-varying stimulus.',
    'Trials are independent and identically distributed: no learning, sequential adaptation, or inter-trial parameter variability.',
    'Gaussian increments come from Box–Muller using two mulberry32(seed) draws per step and trial; reproducible on one runtime, not promised bit-identical across platforms.',
    'Euler–Maruyama is first-order; decision times are recorded at timestep boundaries without within-step interpolation.',
    'Timeout trials are excluded from time statistics and choice proportions use all trials; a timeout is not a decision.',
  ],
  numericalMethod:
    'Euler–Maruyama with step Δt = dtMs/1000 s. Box–Muller cosine Gaussian draws from mulberry32(seed), stream shared across trials in trial order and steps in time order. When σ = 0 no draws occur and the process is deterministic. Trial 1 keeps its full evidence trajectory; all trials keep outcomes.',
  outputs: [
    'Upper, lower, and timeout counts and proportions over all trials; upper share of completed trials.',
    'Mean and median decision time and reaction time over completed trials only (null when none completed).',
    'Trial-level outcomes (choice, steps, decision/reaction time, final evidence) and trial-1 trajectory.',
    'Seed used (null when σ = 0) and randomness mode.',
  ],
  outputInterpretation: [
    'A larger positive drift favours the upper boundary; a larger negative drift favours the lower boundary, all else equal.',
    'Larger boundary separation usually slows decisions and reduces the influence of noise on choice; larger noise increases variability and timeouts.',
    'Reaction time equals decision time plus non-decision time for completed trials; non-decision time changes neither choice nor decision time.',
    'Timeout proportion is not a choice; timeouts are excluded from mean and median decision and reaction times, so those statistics can be null.',
    'These are simulated choices from a simplified model, not participant data; one parameter affects several behavioural measures.',
  ],
  parameterNotes: {
    driftRate: {
      meaning: 'Mean rate of evidence accumulation v, evidence per second. Positive drift favours the upper boundary.',
      increase: 'Tilts accumulated evidence toward the upper boundary, usually increasing upper choices and shortening completed decision times.',
      decrease: 'Shifts evidence toward the lower boundary; if it becomes negative, lower choices dominate.',
      caveat: 'Effects depend on boundary separation, noise, and starting point; drift is not a direct measure of motivation or ability.',
    },
    noiseSigma: {
      meaning: 'Diffusion magnitude σ, evidence per √s. Zero makes accumulation deterministic.',
      increase: 'Adds more random variability to evidence, typically broadening outcome and time distributions and can increase timeouts.',
      decrease: 'Reduces variability; at 0 the trajectory is deterministic and the seed is unused.',
      caveat: 'Must be 0–10. With nonzero noise, different seeds give different simulated trial sets.',
    },
    boundarySeparation: {
      meaning: 'Half-separation a of the symmetric boundaries ±a.',
      increase: 'Places boundaries further apart, usually lengthening decisions and making choices less sensitive to fluctuations.',
      decrease: 'Brings boundaries closer, usually shortening decisions and increasing the effect of noise; more fast crossings can occur.',
      caveat: 'Must be 0.1–5. Starting evidence is x0 = (2z − 1)·a, so changing a also changes the starting evidence at fixed z.',
    },
    startingPoint: {
      meaning: 'Relative starting point z; 0.5 is unbiased, values above 0.5 start closer to the upper boundary.',
      increase: 'Starts evidence closer to +a, tending to increase upper-boundary choices and shorten upper decisions.',
      decrease: 'Starts closer to −a, tending to favour lower-boundary choices.',
      caveat: 'Must lie 0.05–0.95 to stay strictly inside boundaries; the effect depends on drift and boundary separation.',
    },
    nonDecisionTimeMs: {
      meaning: 'Encoding and response time t_er added to decision time to form reaction time.',
      increase: 'Adds a constant offset to every completed reaction time; choices and decision times are unchanged.',
      decrease: 'Reduces the reaction-time offset; still does not change choices or decision time.',
      caveat: 'Must be 0–1000 ms; timeouts have null reaction time and are unaffected.',
    },
    trialCount: {
      meaning: 'Number of independent simulated trials (1–500).',
      increase: 'Adds trials, typically making proportions and time statistics more stable but increasing computation.',
      decrease: 'Uses fewer trials; estimates become noisier, and one trial cannot provide a distribution.',
      caveat: 'Total trials × steps per trial is limited to 2,000,000 for responsive runs.',
    },
    seed: {
      meaning: 'Reproducibility seed for mulberry32 + Box–Muller; unused when σ = 0.',
      increase: 'Selects a different reproducible trial set; no monotonic scientific direction.',
      decrease: 'Selects another reproducible trial set; seed 0 is valid.',
      caveat: 'A reproducibility control, not a scientific parameter; cross-platform bit-identical output is not promised.',
    },
  },
});

const BASAL_GANGLIA_GUIDE: ModelGuide = defineModelGuide(basalGangliaModel, 'neuropath', 'NEUROPATH', {
  docPath: 'docs/science/basal-ganglia-rate-model.md',
  concept:
    'A reduced deterministic firing-rate model of a basal ganglia–thalamocortical loop with seven lumped populations, sign-fixed connections, pathway gains, STN drive, and effective dopamine modulation.',
  biologicalMeaning:
    'The circuit illustrates the direct, indirect, and hyperdirect pathway architecture often taught for the basal ganglia: cortical drive excites direct and indirect striatal populations, which act through opposing routes on GPi/SNr output, which in turn inhibits the thalamus. It is an educational circuit model, not a model of Parkinson’s disease or of any patient.',
  equations: [
    'τ_i dr_i/dt = −r_i + φ(Σ_j w_ij r_j + I_i),  φ(x) = max(0, x)',
    'Explicit Euler: r_i ← r_i + (Δt/τ_i)·(φ(net_i) − r_i), starting from r_i(0) = 0',
    'w(cortex→direct) = +0.7 · g_D1 · d;   w(cortex→indirect) = +0.7 · g_D2 · (1.5 − 0.5·d)',
    'w(cortex→STN) = +0.6 · g_STN;   tonic inputs: thalamus 1.0, output 0.3, GPe 0.3, STN 0.2·g_STN',
    'w(GPi/SNr→thalamus) = −0.8;   w(thalamus→cortex) = +0.5',
  ],
  variables: [
    { symbol: 'r_i', meaning: 'Normalised activity of population i', unit: 'a.u.' },
    { symbol: 'τ_i', meaning: 'Population time constant (10–20 ms in the defined table)', unit: 'ms' },
    { symbol: 'w_ij', meaning: 'Signed effective weight from population j to i', unit: 'a.u.' },
    { symbol: 'I_i', meaning: 'External/tonic input to population i', unit: 'a.u.' },
    { symbol: 'u', meaning: 'Cortical input', unit: 'a.u.' },
    { symbol: 'g_D1, g_D2', meaning: 'Direct and indirect pathway gains', unit: '×' },
    { symbol: 'g_STN', meaning: 'STN drive', unit: '×' },
    { symbol: 'd', meaning: 'Effective dopamine modulation', unit: 'a.u.' },
  ],
  assumptions: [
    'Seven lumped populations (cortex, direct striatum, indirect striatum, GPe, STN, GPi/SNr, thalamus) omit cell types, interneurons, striosome–matrix organisation, and detailed anatomy.',
    'Each population is one normalised activity variable: no spiking, synchrony, or beta oscillations.',
    'Weights, time constants, and rectified activation are illustrative choices, not fitted or measured physiological values.',
    'Dopamine is one effective modulation parameter scaling cortical drive to direct (×d) and indirect (×(1.5 − 0.5d)) pathways; real dopamine signalling depends on receptor subtype, cell type, location, and timing.',
    'No action selection, reinforcement learning, medication, or stimulation; the model has no clinical or predictive validity.',
  ],
  numericalMethod:
    'Explicit (forward) Euler integration of seven coupled rate equations at timestep Δt, synchronous from the previous state, starting at r(0) = 0. First-order in time; accuracy and transient values depend on Δt and on the chosen time constants. Batch model with an integer-step guard.',
  outputs: [
    'Activity time series for all seven populations and their final, mean, and peak activities.',
    'Effective connection weights after gains and dopamine factors, plus external inputs and dopamine factors.',
    'Final activities and summary metrics; step count, timestep, duration, and parameter snapshot.',
  ],
  outputInterpretation: [
    'Larger GPi/SNr output (population “output”) inhibits the thalamus more strongly; smaller output disinhibits the thalamus in this reduced circuit.',
    'Reduced d weakens cortical drive to the direct pathway and strengthens drive to the indirect pathway; the default reduced-dopamine preset (d = 0.35) raises GPi/SNr output and lowers thalamus activity.',
    'Early samples are transients from r(0) = 0; values before settling depend on time constants and are not steady-state estimates.',
    'Final values are normalised model activities, not firing rates or clinical measurements; do not use them for diagnosis, prognosis, or treatment decisions.',
  ],
  parameterNotes: {
    corticalInput: {
      meaning: 'Normalised excitatory input u to the cortical population.',
      increase: 'Drives cortex harder, which generally strengthens downstream pathway activity including GPi/SNr and thalamus.',
      decrease: 'Reduces cortical drive; at 0 the circuit is driven only by tonic inputs and intrinsic connectivity.',
      caveat: 'Range 0–2. The effect on thalamus depends on how direct and indirect pathways combine and on saturating rectification.',
    },
    directPathwayGain: {
      meaning: 'Multiplier g_D1 on cortical drive to direct-pathway striatal neurons.',
      increase: 'Strengthens the direct pathway, typically raising direct-striatum inhibition of GPi/SNr and lowering GPi/SNr output, which can disinhibit thalamus.',
      decrease: 'Weakens direct-pathway drive, typically allowing GPi/SNr output to rise.',
      caveat: 'Range 0–2; the effective weight also includes the dopamine factor d, so the effect of a gain change depends on d.',
    },
    indirectPathwayGain: {
      meaning: 'Multiplier g_D2 on cortical drive to indirect-pathway striatal neurons.',
      increase: 'Strengthens the indirect pathway, typically increasing STN drive to GPi/SNr and raising GPi/SNr output, which can inhibit thalamus.',
      decrease: 'Weakens indirect-pathway drive, typically reducing GPi/SNr excitation.',
      caveat: 'Range 0–2; the effective weight also includes the factor (1.5 − 0.5·d), so effects depend on dopamine modulation.',
    },
    subthalamicDrive: {
      meaning: 'Multiplier g_STN on hyperdirect cortical drive to STN and on tonic STN input.',
      increase: 'Increases STN and its excitation of GPi/SNr and GPe, typically raising GPi/SNr output.',
      decrease: 'Reduces STN drive and its downstream excitation of GPi/SNr.',
      caveat: 'Range 0–2; STN also receives GPe inhibition, so the net effect depends on other pathway gains and cortical input.',
    },
    dopamineModulation: {
      meaning: 'Effective modulation d: direct pathway cortical drive is multiplied by d and indirect pathway drive by (1.5 − 0.5·d). 1.0 is baseline.',
      increase: 'Strengthens direct-pathway relative to indirect-pathway cortical drive; above baseline this usually lowers GPi/SNr output and can raise thalamus activity.',
      decrease: 'Weakens direct-pathway and strengthens indirect-pathway drive; below baseline this usually raises GPi/SNr output and lowers thalamus activity.',
      caveat: 'Range 0–1.5. It is a single effective model control, not measured dopamine concentration or a model of any clinical condition.',
    },
  },
});

const WAVES_GUIDE: ModelGuide = defineModelGuide(wavesModel, 'waves', 'WAVES', {
  docPath: 'docs/science/synthetic-neural-signals.md',
  concept:
    'A synthetic neural-like signal generator and frequency-domain analysis workbench: sums of sinusoids with optional seeded Gaussian noise, a windowed radix-2 FFT amplitude spectrum and PSD, peak detection, conventional band powers, an STFT spectrogram, and optional zero-phase filtering.',
  biologicalMeaning:
    'The workbench teaches how sampling, windowing, and Fourier analysis shape spectral estimates using signals whose components are known by construction. All signals are synthetic. They are not cortical column models, not volume-conducted EEG, not patient recordings, and not diagnostic evidence.',
  equations: [
    'x(t_n) = Σ_k A_k sin(2π f_k t_n + φ_k) + ε(t_n),  t_n = n/f_s,  n = 0..N−1,  N = f_s·T',
    'Single-sided amplitude spectrum: c_k·|X[k]|/(N·CG), with coherent gain CG of the window',
    'Single-sided PSD: c_k·|X[k]|²/(f_s·Σ_n w[n]²), in mV²/Hz',
    'Band power: sum of PSD over half-open bins [low, high) Hz for delta 0.5–4, theta 4–8, alpha 8–13, beta 13–30, gamma 30–100 Hz',
    'STFT: Hann window of 0.5 s with 0.125 s hop; optional zero-phase band-pass/band-stop mask with 2 Hz raised-cosine edges (1 Hz half-width)',
  ],
  variables: [
    { symbol: 'A_k', meaning: 'Amplitude of sinusoidal component k', unit: 'mV' },
    { symbol: 'f_k', meaning: 'Frequency of component k', unit: 'Hz' },
    { symbol: 'φ_k', meaning: 'Phase of component k at t = 0', unit: 'rad' },
    { symbol: 'ε', meaning: 'Gaussian noise sample (optional), generated by seeded Box–Muller', unit: 'mV' },
    { symbol: 'f_s', meaning: 'Sample rate; Nyquist frequency is f_s/2', unit: 'Hz' },
    { symbol: 'T', meaning: 'Signal duration; N = f_s·T must be a power of two', unit: 's' },
    { symbol: 'X[k]', meaning: 'FFT coefficient at frequency bin k after windowing', unit: 'mV' },
  ],
  assumptions: [
    'Signals are stationary sums of at most four sinusoids plus optional Gaussian noise; real neural signals change over time.',
    'Supported sample rates (256, 512, 1024, 2048 Hz) and durations (1, 2, 4, 8 s) always give a power-of-two sample count; no zero-padding is applied.',
    'PSD and amplitude spectra are single-sided estimates with window-dependent leakage and bin spacing fs/N; peak frequencies are bin centres.',
    'The five bands are conventional approximations; a band does not identify an emotion, mental state, or cognitive function.',
    'The filter is a zero-phase circular frequency-domain mask with 2 Hz raised-cosine edges and cannot separate overlapping frequencies perfectly; the spectrogram has no frame centre in the first or last 0.25 s (frames still overlap those edges).',
  ],
  numericalMethod:
    'Direct signal generation on a uniform grid; periodic Hann, Hamming, or rectangular window; iterative radix-2 Cooley–Tukey FFT/IFFT; calibrated single-sided amplitude spectrum and PSD; local peak detection; half-open band integration; STFT with fixed Hann window and hop; optional frequency-domain filter before analysis. Noise uses mulberry32(seed) + Box–Muller only when noise level > 0.',
  outputs: [
    'Time-domain signal, raw and filtered, with mean, RMS, min/max, and peak-to-peak amplitude.',
    'Amplitude spectrum, PSD, dominant peak, and detected spectral peaks.',
    'Band powers and relative band powers for delta, theta, alpha, beta, and gamma.',
    'Spectrogram frames and frequencies; filter details; seed used (null when noise is off).',
  ],
  outputInterpretation: [
    'The dominant peak reports the largest amplitude-spectrum bin in the analysed signal; components closer than the window main lobe blur together and peak frequencies are only resolved to fs/N.',
    'A larger RMS reflects greater overall signal amplitude; peak-to-peak spans the minimum and maximum samples.',
    'Relative band power is the share of total single-sided power in each conventional band; it depends on the chosen window, signal duration, and filter.',
    'Filtering before analysis changes the analysed signal and therefore the spectrum; the raw generated signal is retained separately.',
    'All values describe the synthetic mixture, not brain activity; synthetic signals must not be presented as clinical EEG.',
  ],
  parameterNotes: {
    frequenciesHz: {
      meaning: 'Sinusoidal component frequencies f_k in Hz; each must be below Nyquist fs/2.',
      increase: 'Raises component frequency, moving spectral peaks to higher bins; too close to Nyquist is invalid.',
      decrease: 'Lowers component frequency, moving peaks lower; components closer than spectral resolution blur together.',
      caveat: 'Must have the same length as amplitudesMv and phasesRad, with 1–4 components below fs/2.',
    },
    amplitudesMv: {
      meaning: 'Sinusoidal component amplitudes A_k in mV.',
      increase: 'Raises that component’s spectral peak and its contribution to RMS and band power.',
      decrease: 'Lowers that component’s contribution; zero amplitude effectively removes it from the mixture.',
      caveat: 'Must match the frequency list length; amplitudes are not power values.',
    },
    phasesRad: {
      meaning: 'Sinusoidal component phases φ_k in radians at t = 0.',
      increase: 'Shifts that component in time; for stationary sinusoids it changes waveform alignment but not the ideal long-window magnitude spectrum.',
      decrease: 'Shifts phase the other way; similarly little effect on magnitude spectrum with an integer number of cycles.',
      caveat: 'With finite windows and noise, phase can slightly affect leakage and sampled peaks; it is not a frequency control.',
    },
    noiseLevelMv: {
      meaning: 'Standard deviation σ of additive seeded Gaussian noise, mV; 0 disables noise.',
      increase: 'Adds more broadband noise, raising the noise floor, potentially obscuring smaller spectral peaks and increasing RMS.',
      decrease: 'Reduces noise; at 0 the seed is not consumed and the signal is deterministic.',
      caveat: 'Must be 0–10 mV. Noise is synthetic Gaussian, not biological background activity.',
    },
    seed: {
      meaning: 'Seed for mulberry32 + Box–Muller noise; unused when noise level is 0.',
      increase: 'Selects a different reproducible noise realisation; no monotonic scientific direction.',
      decrease: 'Selects another realisation; seed 0 is valid.',
      caveat: 'A reproducibility control, not a scientific parameter.',
    },
    durationS: {
      meaning: 'Signal duration T in supported steps (1, 2, 4, or 8 s).',
      increase: 'Lengthens the record, reducing bin spacing fs/N but adding samples and changing spectrogram frame count.',
      decrease: 'Shortens the record, widening frequency bins and reducing frequency resolution.',
      caveat: 'Only supported values keep N = fs·T a power of two.',
    },
    sampleRateHz: {
      meaning: 'Sample rate fs in Hz (256, 512, 1024, or 2048 Hz); Nyquist is fs/2.',
      increase: 'Raises Nyquist and allowed component frequencies, and widens the spectrum; bin spacing fs/N can change.',
      decrease: 'Lowers Nyquist, restricting component frequencies and possibly aliasing components that exceed fs/2 are rejected by validation.',
      caveat: 'Only supported values keep N = fs·T a power of two.',
    },
    windowFunction: {
      meaning: 'Window applied to the full signal before the FFT: periodic Hann, periodic Hamming, or rectangular.',
      increase: 'Not numeric; Hann/Hamming reduce spectral leakage at the cost of wider main lobes and lower coherent gain (corrected in the amplitude calibration).',
      decrease: 'Not applicable; rectangular gives the narrowest main lobe but the highest sidelobes.',
      caveat: 'The choice changes leakage, peak width, and the estimated spectrum for the same signal.',
    },
    filterMode: {
      meaning: 'Optional zero-phase frequency-domain filter applied before analysis: none, bandpass, or bandstop.',
      increase: 'Not numeric; band-pass keeps the passband and removes outside; band-stop removes the stopband.',
      decrease: 'Not applicable; "none" leaves the signal unfiltered.',
      caveat: 'When a filter is active, cutoffs must be valid and filtering changes the analysed signal while the raw signal is kept.',
    },
    filterLowHz: {
      meaning: 'Lower filter cutoff in Hz (gain 0.5 at cutoff; 2 Hz raised-cosine transition).',
      increase: 'Moves the lower edge up, narrowing the passband in band-pass mode or widening the removed band in band-stop mode.',
      decrease: 'Moves the lower edge down, widening the passband or narrowing the removed band.',
      caveat: 'Only active when filterMode is not "none"; must be below filterHighHz and within range.',
    },
    filterHighHz: {
      meaning: 'Upper filter cutoff in Hz (gain 0.5 at cutoff; 2 Hz raised-cosine transition).',
      increase: 'Moves the upper edge up, widening the passband or narrowing the removed band.',
      decrease: 'Moves the upper edge down, narrowing the passband or widening the removed band.',
      caveat: 'Only active when filterMode is not "none"; the zero-phase mask is circular over the record and cannot separate overlapping frequencies perfectly.',
    },
  },
});

const NEUROCHEM_GUIDE: ModelGuide = defineModelGuide(neurochemModel, 'neurochem', 'NEUROCHEM', {
  docPath: 'docs/science/neurotransmission-model.md',
  concept:
    'A simplified single-compartment synaptic transmission model: a rectangular release pulse drives extracellular concentration with first-order clearance, and equilibrium receptor occupancy is computed with θ = C/(K_d + C).',
  biologicalMeaning:
    'The model isolates three teaching ideas: release supplies transmitter, first-order clearance removes it with a time constant 1/k_c, and occupancy depends on concentration relative to dissociation constant K_d. It is a single well-mixed approximation, not a model of a specific neurotransmitter, drug, or clinical condition.',
  equations: [
    'dC/dt = R(t) − k_c·C,  R(t) = R on [t_on, t_on + T_p), 0 otherwise',
    'Exact step: C(t + Δ) = C(t)·e^(−k_c·Δ) + (R/k_c)·(1 − e^(−k_c·Δ)) with constant R; steps split at pulse edges',
    'Receptor occupancy: θ = C / (K_d + C),  0 ≤ θ < 1',
    'Half-occupancy occurs at C = K_d; θ = 0.5 when C = K_d',
  ],
  variables: [
    { symbol: 'C', meaning: 'Modelled extracellular concentration', unit: 'a.u.' },
    { symbol: 'R(t)', meaning: 'Release-rate input (rectangular pulse)', unit: 'a.u./s' },
    { symbol: 'k_c', meaning: 'First-order clearance rate constant', unit: '1/s' },
    { symbol: 'K_d', meaning: 'Dissociation constant for the binding site', unit: 'a.u.' },
    { symbol: 't_on, T_p', meaning: 'Release start and pulse duration', unit: 'ms' },
    { symbol: 'θ', meaning: 'Fractional receptor occupancy', unit: 'fraction [0, 1)' },
  ],
  assumptions: [
    'Single well-mixed compartment: no diffusion, uptake transporters, enzymatic pathways, autoreceptors, or spatially distinct release sites.',
    'One rectangular release pulse and constant first-order clearance; real synapses involve multivesicular release, spillover, diffusion, and multiple clearance mechanisms.',
    'Occupancy θ = C/(K_d + C) is an equilibrium single-site binding approximation: no binding kinetics, cooperativity, desensitisation, internalisation, or downstream signalling.',
    'All concentrations and constants are arbitrary model units (a.u.) and are not measured concentrations; the same equations are used for every neurotransmitter profile.',
    'Receptor effects are not simulated, so occupancy does not predict postsynaptic current, firing, behaviour, or any clinical outcome.',
  ],
  numericalMethod:
    'Exact exponential solution for piecewise-constant release and first-order clearance, with steps split at pulse boundaries so sampled concentration does not depend on whether pulse edges fall on grid times. Occupancy is computed algebraically at each sample. Deterministic per-step model; initial concentration is 0.',
  outputs: [
    'Release input R(t), modelled concentration C(t), and receptor occupancy θ(t) over time.',
    'Peak concentration and time to peak, peak occupancy, half-recovery time (or null if not reached), final concentration and occupancy.',
    'Step count, timestep, duration, release window, and parameter snapshot.',
  ],
  outputInterpretation: [
    'Peak concentration rises with release magnitude R and pulse duration T_p (total released amount R·T_p) and falls as clearance k_c increases.',
    'Peak occupancy depends on peak concentration relative to K_d: lower K_d (higher affinity) gives higher occupancy for the same concentration.',
    'After release ends, concentration decays exponentially with time constant 1/k_c; a shorter half-recovery or faster decay indicates faster clearance.',
    'If concentration never falls to half its peak within the window, half-recovery is null and reported as not reached.',
    'Values are in arbitrary units from a simplified model; do not compare them with measured concentrations or use them as drug or clinical guidance.',
  ],
  parameterNotes: {
    releaseMagnitude: {
      meaning: 'Release rate R during the rectangular pulse.',
      increase: 'Drives concentration up faster and usually raises peak concentration and occupancy; zero gives zero concentration throughout.',
      decrease: 'Delivers less transmitter per unit time, typically lowering peaks.',
      caveat: 'Range 0–10 a.u./s; peak also depends on pulse duration, clearance, and simulated duration.',
    },
    releaseStartMs: {
      meaning: 'Onset time of the rectangular release pulse; half-open start.',
      increase: 'Delays release, shifting the peak and recovery later in the window and leaving less time to observe recovery.',
      decrease: 'Starts release earlier, giving more of the window for recovery.',
      caveat: 'Must be 0 ms or later and start + releaseDuration must fit inside duration; moving pulse outside the window is invalid.',
    },
    releaseDurationMs: {
      meaning: 'Width T_p of the rectangular release pulse (5–500 ms).',
      increase: 'Releases for longer, usually raising peak concentration until clearance balances release, and lengthening the pulse.',
      decrease: 'Shortens release; a briefer pulse may produce a lower or sharper transient depending on magnitude and clearance.',
      caveat: 'Must finish within duration; with clearance, a longer pulse can approach a steady plateau rather than raising peak indefinitely.',
    },
    clearanceRatePerS: {
      meaning: 'First-order clearance rate constant k_c, with exponential time constant 1/k_c.',
      increase: 'Removes concentration faster, usually lowering peak and shortening half-recovery.',
      decrease: 'Removes concentration more slowly, prolonging the decay after release.',
      caveat: 'Range 0.1–20 /s; during release, faster clearance also lowers the steady concentration approached.',
    },
    receptorKd: {
      meaning: 'Dissociation constant K_d; lower values mean higher affinity and half-occupancy at lower concentration.',
      increase: 'Lowers affinity, so the same concentration yields lower occupancy.',
      decrease: 'Raises affinity, so the same concentration yields higher occupancy and approaches saturation.',
      caveat: 'Range 0.05–5 a.u.; K_d does not change the concentration time course, only occupancy.',
    },
  },
});

export const SYSTEMS_GUIDES: readonly ModelGuide[] = [DDM_GUIDE, BASAL_GANGLIA_GUIDE, WAVES_GUIDE, NEUROCHEM_GUIDE];
