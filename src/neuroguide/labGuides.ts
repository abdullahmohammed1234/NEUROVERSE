import type { LabGuide } from './types';

export const LAB_GUIDES: readonly LabGuide[] = [
  {
    labId: 'neurogenesis',
    labName: 'NEUROGENESIS',
    overview:
      'NEUROGENESIS runs one leaky integrate-and-fire neuron with a piecewise-constant injected-current protocol. NEUROGUIDE explains how passive membrane properties, threshold, reset, and refractoriness turn current into spike times, using the same parameter definitions as the lab.',
    modelIds: ['neurogenesis-lif'],
    docPaths: ['docs/science/lif-neuron-model.md'],
    questions: [
      {
        id: 'membrane-time-constant',
        question: 'What is the membrane time constant?',
        answer:
          'The membrane time constant τ_m = R·C sets how fast the voltage relaxes toward its steady-state value V_∞ = V_rest + R·I after a current change. After one τ_m, about 63% of the voltage change has occurred. A larger τ_m integrates current over a longer window and responds more slowly. In this model R and τ_m are independent controls, not tied through an explicit capacitance.',
      },
      {
        id: 'why-spike',
        question: 'Why does a neuron spike?',
        answer:
          'A spike is recorded by a rule, not by simulating ion-channel currents: when the membrane potential V reaches threshold V_th, the model records the crossing time, sets V to V_reset, and holds it there for the refractory period τ_ref. If injected current is too small or brief for V to reach V_th, no spike occurs. That is a valid model outcome, not a failure.',
      },
      {
        id: 'protocol-choice',
        question: 'Which current protocol am I running?',
        answer:
          'The constant protocol applies currentAmplitude for the whole window. The step protocol applies baselineCurrent outside a plateau of currentAmplitude on [stepStart, stepStart + stepDuration). The pulse protocol applies currentAmplitude on [pulseStart, pulseStart + pulseDuration) and zero otherwise. Fields for the other protocols are ignored.',
      },
      {
        id: 'spike-frequency',
        question: 'How is firing rate calculated, and what limits it?',
        answer:
          'Firing rate is spike count divided by duration in seconds. The refractory clamp enforces a minimum interspike interval, so firing rate cannot exceed roughly 1000/τ_ref Hz even with very strong current. With fewer than two spikes, mean interspike interval is not defined and is reported as unavailable.',
      },
      {
        id: 'parameter-sweeps-and-challenges',
        question: 'Where can I explore how LIF parameters change firing systematically?',
        answer:
          'DISCOVERY → Parameter Lab runs one-dimensional sweeps over the approved LIF parameters currentAmplitude and membraneResistance using the real LIF engine, with stored values and finite-difference sensitivity. NeuroChallenges includes “Make the Neuron Fire”, which asks you to reach a firing target and validates the actual spike count. Sweep points are individual simulations, not a statistical or biological claim.',
      },
    ],
  },
  {
    labId: 'memora',
    labName: 'MEMORA',
    overview:
      'MEMORA contains two distinct memory models: pair-based STDP (how one synapse changes with spike timing) and a binary Hopfield network (pattern completion in a recurrent weight matrix). NEUROGUIDE keeps their assumptions and units separate.',
    modelIds: ['memora-stdp', 'memora-hopfield'],
    docPaths: ['docs/science/stdp-model.md', 'docs/science/associative-memory.md'],
    questions: [
      {
        id: 'stdp-direction',
        question: 'Why does STDP potentiate some connections and depress others?',
        answer:
          'With Δt = t_post − t_pre, the implemented pair rule gives Δw = +A_+·exp(−Δt/τ_+) when Δt > 0 (pre before post) and Δw = −A_−·exp(Δt/τ_−) when Δt < 0 (post before pre). Simultaneous spikes give Δw = 0. Each update is clipped to [w_min, w_max]. The amplitudes and time constants are illustrative; the rule is not a universal law for every synapse.',
      },
      {
        id: 'stdp-clipping',
        question: 'Why is the final weight change smaller than the sum of pair changes?',
        answer:
          'In the all-to-all protocol every presynaptic spike pairs with every postsynaptic spike, and the weight is clipped after each pair in chronological order. Once the weight reaches w_min or w_max, further updates in that direction are partly or fully clipped. The lab reports clipped-pair counts and the protocol-level weight change alongside raw pair values.',
      },
      {
        id: 'hopfield-recall',
        question: 'How does Hopfield recall work and when does it fail?',
        answer:
          'Stored bipolar patterns define symmetric Hebbian weights with zero self-connections. Starting from a corrupted cue, each update sets a unit to the sign of its local field. Asynchronous sweeps always reduce or keep energy, while synchronous updates can oscillate. Recall fails when the cue is too corrupted, when patterns interfere (capacity is about 0.138·N patterns), or when the network converges to a spurious attractor instead of the target.',
      },
      {
        id: 'hopfield-seed',
        question: 'When is the Hopfield seed used?',
        answer:
          'The seed drives the deterministic mulberry32 generator that flips each cue bit independently with probability noiseProbability. At noiseProbability = 0 no bits are flipped, no random numbers are consumed, and the stored seedUsed value is null.',
      },
      {
        id: 'sweeps-and-challenges',
        question: 'How can I test STDP and memory strength across parameter values?',
        answer:
          'DISCOVERY → Parameter Lab exposes approved STDP and Hopfield controls (for example A+, A−, τ+ and cue flip probability) and reruns the existing engines at each point. The challenges “Discover the STDP Window” and “Recover the Memory” validate real model outputs. A single seeded run at each point is not a recall-probability estimate.',
      },
    ],
  },
  {
    labId: 'neurosynth',
    labName: 'NEUROSYNTH',
    overview:
      'NEUROSYNTH compares three views of neural computation: a feedforward artificial network trained by backpropagation, a small current-based spiking network, and a constructed rate-versus-timing example. NEUROGUIDE stresses what each does and does not represent.',
    modelIds: ['neurosynth-artificial-network', 'neurosynth-spiking-network', 'neurosynth-rate-vs-timing'],
    docPaths: [
      'docs/science/neurosynth-artificial-network.md',
      'docs/science/neurosynth-spiking-network.md',
      'docs/science/rate-vs-spike-coding.md',
    ],
    questions: [
      {
        id: 'rate-vs-timing',
        question: 'What is the difference between rate coding and spike timing?',
        answer:
          'A rate code summarises spikes by count per unit time, r = N/T. A timing code keeps the spike times themselves. The constructed 400 ms example has 8 spikes in both trains, so both give 20 Hz over the whole window, yet the bursty train has four spikes in the first 100 ms (40 Hz there) while the regular train has two (20 Hz there). Equal rates do not imply equal patterns; real neurons can carry information in both.',
      },
      {
        id: 'backprop',
        question: 'How does the artificial network learn?',
        answer:
          'It minimises mean-squared error over four fixed teaching samples with full-batch gradient descent. Each epoch runs a forward pass, computes analytic gradients by backpropagation for the single hidden layer, and takes one step of size learningRate. Weight initialisation uses seeded Xavier-uniform draws. Backpropagation is a mathematical training method, not a claim about biological learning.',
      },
      {
        id: 'spiking-current',
        question: 'How do input spikes become output spikes?',
        answer:
          'Each presynaptic spike adds its weight (nA) to a current-based synapse whose current decays exponentially with a fixed 10 ms time constant. The summed synaptic current is injected into two LIF output neurons with fixed membrane parameters. Negative weights are simply inhibitory currents. This is a hand-built circuit, not a cortical network, and it does not learn.',
      },
      {
        id: 'xor-local-minimum',
        question: 'Why did XOR training sometimes fail?',
        answer:
          'XOR is not linearly separable, and one-hidden-layer sigmoid/tanh networks trained by gradient descent can settle in poor local minima depending on initialisation, learning rate, and epoch budget. A final loss above zero is an actual training outcome. Accuracy is measured only on the four teaching samples, so good training accuracy does not show generalisation.',
      },
      {
        id: 'playground',
        question: 'What does the NEUROSYNTH Network Playground show?',
        answer:
          'The Network Playground visualises the actual implemented feedforward architecture: input, hidden, and output neurons, weighted connections, forward activations, prediction, target, mean-squared loss, backpropagated gradients, and weight updates. It can step one epoch or train to a target using the existing engine; it is not a general network editor. The comparison notes contrast artificial activations with the spike-based LIF network and rate-versus-timing demonstrations, and do not claim the artificial network is a biologically accurate brain model.',
      },
    ],
  },
  {
    labId: 'cognition',
    labName: 'COGNITION',
    overview:
      'COGNITION runs a two-choice drift diffusion model with symmetric boundaries. NEUROGUIDE explains how drift, diffusion, boundary separation, starting point, and non-decision time map to simulated choices and response times, and why timeouts are kept separate.',
    modelIds: ['cognition-ddm'],
    docPaths: ['docs/science/drift-diffusion-model.md'],
    questions: [
      {
        id: 'drift-rate',
        question: 'What does drift rate mean in a decision model?',
        answer:
          'Drift rate v is the mean rate of evidence accumulation per second: dx = v dt + σ dW. Positive drift pushes evidence toward the upper boundary, negative drift toward the lower boundary. It is a fitted model parameter, not a direct measure of ability, motivation, or neural firing rate, and its behavioural effect depends on boundary separation, noise, and starting point.',
      },
      {
        id: 'boundaries',
        question: 'What does boundary separation change?',
        answer:
          'Boundary separation is stored as half-separation a, with boundaries at ±a. Larger a usually lengthens decisions and makes choices less sensitive to noise; smaller a usually speeds decisions and increases noise effects. Changing a also changes starting evidence because x(0) = (2z − 1)·a at a fixed relative starting point z.',
      },
      {
        id: 'timeouts',
        question: 'What happens on a timeout?',
        answer:
          'If neither boundary is reached within round(duration/dt) Euler–Maruyama steps, the trial is recorded as a timeout with outcome null and no reaction time. Timeouts are excluded from decision-time and reaction-time statistics, while choice proportions use all trials. Timeouts are not forced into a choice.',
      },
      {
        id: 'ddm-not-data',
        question: 'Are these human choices?',
        answer:
          'No. Every trial is simulated by Euler–Maruyama integration with Gaussian increments from a seeded generator. The model is a simplified account of two-choice speed–accuracy trade-offs, not a diagnosis, cognitive assessment, or fit to participant data.',
      },
    ],
  },
  {
    labId: 'neuropath',
    labName: 'NEUROPATH',
    overview:
      'NEUROPATH runs seven lumped firing-rate populations forming a reduced basal ganglia–thalamocortical loop. NEUROGUIDE uses the implemented connectivity and parameter definitions; it does not assign clinical meaning to model values.',
    modelIds: ['neuropath-basal-ganglia'],
    docPaths: ['docs/science/basal-ganglia-rate-model.md'],
    questions: [
      {
        id: 'pathways',
        question: 'What are the direct and indirect pathways?',
        answer:
          'In this reduced circuit, cortical input excites direct-pathway striatal units, which inhibit GPi/SNr output. Cortical input also excites indirect-pathway striatal units, which inhibit GPe; GPe inhibition normally restrains STN, so the indirect route increases STN excitation of GPi/SNr. GPi/SNr output inhibits the thalamus, and the thalamus excites cortex. Cortical input also drives STN directly (the hyperdirect route).',
      },
      {
        id: 'dopamine',
        question: 'What does dopamine modulation change here?',
        answer:
          'It is one effective control d: cortical drive to the direct pathway is multiplied by d, and drive to the indirect pathway by (1.5 − 0.5·d). At d = 1.0 the reference gains apply. Lower d weakens direct drive and strengthens indirect drive; in the reduced-dopamine preset (d = 0.35) GPi/SNr output rises and thalamus activity falls. Real dopamine acts through receptor subtypes, cell types, and timing, so d is not a measured concentration.',
      },
      {
        id: 'clinical-scope',
        question: 'Can NEUROPATH tell me about Parkinson’s disease or treatment?',
        answer:
          'No. NEUROPATH is an educational rate model with illustrative weights and time constants, no spiking, and no clinical data. It does not model diagnosis, medication, deep brain stimulation, or disease progression, and must not be used for clinical decisions.',
      },
      {
        id: 'scaling',
        question: 'How do pathway gains scale the connections?',
        answer:
          'directPathwayGain scales cortical→direct drive, indirectPathwayGain scales cortical→indirect drive, subthalamicDrive scales cortical→STN and tonic STN input, and dopamineModulation additionally scales direct and indirect cortical drive. Other weights are fixed. Because populations use rectified activation max(0, net), the response to a gain change is not linear.',
      },
    ],
  },
  {
    labId: 'neuroscape',
    labName: 'NEUROSCAPE',
    overview:
      'NEUROSCAPE is an interactive brain anatomy and connectivity explorer, not a registered computational model. NEUROGUIDE builds its explanations for each region and connection directly from the brain anatomy registry, including each record’s description, type, and modelling caveat.',
    modelIds: [],
    docPaths: ['docs/science/brain-anatomy-connectivity.md'],
    questions: [
      {
        id: 'connection-types',
        question: 'What do the connection types mean?',
        answer:
          'Anatomical connections describe a simplified anatomical pathway in the registry; educational-pathway links are included to illustrate a route or relay and are labelled as such; functional-association links describe a statistical or functional relationship rather than a direct structural tract. Connection strength and direction are simplified for exploration and are not a tractography or connectome dataset.',
      },
      {
        id: 'region-scope',
        question: 'Does a region description mean the region does one job?',
        answer:
          'No. Each region entry lists a short teaching description, group, and model caveat. Brain regions participate in distributed networks; the explorer groups functions for orientation and does not imply that a region is solely responsible for a function. The 3D view is schematic, not an MRI-based anatomical reconstruction.',
      },
      {
        id: 'region-connection-explanations',
        question: 'How do I see the explanation for a specific region or connection?',
        answer:
          'Select a region or connection in the explorer, or use the searchable lists on the NEUROGUIDE page. Each explanation is taken from the same region and connection registry that drives NEUROSCAPE’s visualisation, so the description, grouping, connection type, and caveat match the lab.',
      },
      {
        id: 'atlas-tours-and-links',
        question: 'How can I study connections and related models in NEUROSCAPE?',
        answer:
          'NEUROATLAS enhancement adds keyboard-accessible region selection, incoming, outgoing, and reciprocal connection grouping, connection-type filters with counts, step-through guided tours, and links from regions to related computational models, laboratories, DISCOVERY tools, and NEUROGUIDE. Connection classifications remain anatomical, simplified educational pathway, or functional association; links to models are contextual associations, not anatomical claims.',
      },
    ],
  },
  {
    labId: 'waves',
    labName: 'WAVES',
    overview:
      'WAVES synthesises sinusoidal signals with optional Gaussian noise and applies windowed FFT, PSD, band-power, spectrogram, and optional zero-phase frequency-domain filtering. NEUROGUIDE explains the spectral concepts using the lab’s actual processing conventions.',
    modelIds: ['waves-synthetic-spectrum'],
    docPaths: ['docs/science/synthetic-neural-signals.md'],
    questions: [
      {
        id: 'psd-bands',
        question: 'What are power spectral density and frequency bands?',
        answer:
          'Power spectral density (PSD) describes how signal power is distributed over frequency, in mV²/Hz here. WAVES computes a single-sided PSD from the windowed FFT, calibrated by the sample rate and window energy. Conventional bands are delta 0.5–4, theta 4–8, alpha 8–13, beta 13–30, and gamma 30–100 Hz, each treated as a half-open bin interval. These band labels are conventions, not markers of a mental state, and the signal here is synthetic.',
      },
      {
        id: 'resolution',
        question: 'How do sampling rate, duration, and window affect the spectrum?',
        answer:
          'Sample rate sets Nyquist (fs/2) and the available bandwidth; duration sets the bin spacing fs/N, so a longer record resolves closer frequencies. The window (Hann, Hamming, or rectangular) trades spectral leakage against main-lobe width. Peak frequencies in the spectrum are bin centres, and components closer than the window main lobe blur together.',
      },
      {
        id: 'filtering',
        question: 'Does filtering change the signal being analysed?',
        answer:
          'Yes. When a band-pass or band-stop filter is enabled, WAVES applies a zero-phase circular frequency-domain mask with 2 Hz raised-cosine edges (1 Hz half-width) to the signal before analysis. The lab keeps the raw generated signal, but the reported spectrum, peaks, and band powers describe the filtered signal. No spectrogram frame centre lies in the first or last 0.25 s, although the edge frames still overlap those intervals.',
      },
      {
        id: 'eeg',
        question: 'Is this real EEG?',
        answer:
          'No. Every signal is a synthetic sum of at most four sinusoids plus optional seeded Gaussian noise. It is not volume-conducted cortical activity, not recorded EEG, and not suitable for clinical interpretation.',
      },
      {
        id: 'signal-lab',
        question: 'What does the Signal Lab add beyond the spectral workbench?',
        answer:
          'WAVES → Signal Lab analyses two to four independently configurable synthetic channels with mixture display, FFT decomposition, band summaries, spectrogram comparison, optional zero-phase filtering, seeded noise experiments, and an educational synthetic event-related demonstration. Every signal is generated synthetic data, not recorded EEG or a real ERP. Sampling rate sets Nyquist, duration sets bin spacing, and windows trade leakage against resolution; filtering and averaging change what is shown.',
      },
    ],
  },
  {
    labId: 'neurochem',
    labName: 'NEUROCHEM',
    overview:
      'NEUROCHEM models one rectangular release pulse, first-order clearance, and equilibrium receptor occupancy in arbitrary units. NEUROGUIDE explains the concentration–occupancy relationship without clinical or pharmacological claims.',
    modelIds: ['neurochem-release-occupancy'],
    docPaths: ['docs/science/neurotransmission-model.md'],
    questions: [
      {
        id: 'receptor-occupancy',
        question: 'What is receptor occupancy?',
        answer:
          'Occupancy θ is the modelled fraction of receptors bound at equilibrium, θ = C/(K_d + C), where C is concentration and K_d is the dissociation constant. It always lies between 0 and 1, and θ = 0.5 when C = K_d. Lower K_d means higher affinity, so the same concentration gives higher occupancy. The model omits binding kinetics, cooperativity, desensitisation, and downstream signalling.',
      },
      {
        id: 'clearance',
        question: 'What does clearance represent?',
        answer:
          'Clearance is first-order removal with rate constant k_c: dC/dt includes −k_c·C, giving an exponential decay time constant 1/k_c after release ends. It lumps diffusion, uptake, and enzymatic breakdown into one control. A larger k_c lowers peak concentration and shortens half-recovery; if the model never falls to half its peak inside the window, half-recovery is reported as not reached.',
      },
      {
        id: 'arbitrary-units',
        question: 'Why are the units arbitrary?',
        answer:
          'The model is a generic teaching approximation, not a fit to a specific neurotransmitter or brain region. Concentrations, release, and K_d use arbitrary units (a.u.), and the same equations apply to every neurotransmitter profile. Values cannot be compared with measured concentrations or used as pharmacological guidance.',
      },
      {
        id: 'occupancy-not-effect',
        question: 'Does higher occupancy mean a stronger brain effect?',
        answer:
          'Not necessarily, and this model does not simulate receptor effects at all. Postsynaptic current depends on receptor type, conductance, reversal potential, location, and circuit context, none of which are represented. Occupancy here is a binding-model calculation, not a prediction of neural activity or clinical outcome.',
      },
    ],
  },
  {
    labId: 'discovery',
    labName: 'DISCOVERY',
    overview:
      'DISCOVERY is the research environment: Experiment Studio organises configuration, execution, saving, comparison, and portable export/import around the existing model engines. M6–M12 adds research-tool tabs for Parameter Lab, Experiment Designer, Comparison Studio, Report Studio, and NeuroChallenges. Each keeps its own versioned storage and does not change per-model run history.',
    modelIds: [],
    docPaths: ['docs/experiments/experiment-schema.md', 'docs/experiments/reproducibility.md'],
    questions: [
      {
        id: 'reproduce-vs-recompute',
        question: 'What is the difference between reproducing a configuration, recomputing, and bit-identical output?',
        answer:
          'Reproducing a configuration means restoring the same model, parameters, initial conditions, numerical settings, and seed. Recomputing means actually running the current engine with that configuration to obtain fresh results. Bit-identical output means the new numbers match the stored ones exactly. Seeded models are designed to repeat on the same runtime, but floating-point functions can differ across platforms or engine builds, so NEUROVERSE does not promise bit-for-bit identity. Recomputed results are labelled separately from imported and archived results.',
      },
      {
        id: 'library-vs-history',
        question: 'How does the experiment library differ from run history?',
        answer:
          'Run history is the existing per-lab record of model runs (neuroverse.history, schema 1, 12 per model and 36 total) and its semantics are unchanged. The DISCOVERY library stores research experiments (neuroverse.experiments, schema 1, up to 24) with a title, question, description, configuration, actual results, and provenance. DISCOVERY does not write to run history, and it imports the existing engine adapters rather than duplicating model equations.',
      },
      {
        id: 'import-safety',
        question: 'What does import validate, and why does it never run automatically?',
        answer:
          'Import parses JSON as data only (no code evaluation), checks the export envelope and schema version, required fields, model identity and version, parameter values against the current validator, settings, initial conditions, seed consistency, and output structure. Records from unavailable model versions are kept as archived records with no recomputation. Import never executes a simulation automatically; the user must explicitly open the experiment and start a recomputation.',
      },
      {
        id: 'research-tools-storage',
        question: 'What do the M6–M12 research tools store, and how is that separate from the M5 library?',
        answer:
          'Parameter sweeps are stored separately in neuroverse.sweeps (schema 1, up to 24 sweeps, at most 25 points each). Experiment protocols use neuroverse.protocols (schema 1, up to 24 locally). NeuroChallenges progress uses its own local challenge storage. Experiment records stay in neuroverse.experiments (schema 1, up to 24), and per-laboratory run history stays in neuroverse.history (schema 1, 12 per model and 36 total). Sweeps, protocols, and challenge attempts are never added to experiment history automatically, and derived comparisons or report sections are labelled as derived, not new runs.',
      },
      {
        id: 'comparison-rules',
        question: 'When can two experiments be compared?',
        answer:
          'Only when they use the same model ID and the same model version and both have outputs compatible with the current schema. The comparison lists configuration differences, actual metric differences, and actual series differences. Different models are rejected with an explicit reason because their parameters, units, and output definitions differ; cross-model comparison is not implemented.',
      },
    ],
  },
  {
    labId: 'neuroguide',
    labName: 'NEUROGUIDE',
    overview:
      'NEUROGUIDE is the grounded scientific companion. It provides structured explanations, parameter interpretation, and verified references for every laboratory and registered model without AI services, network calls, or generated content.',
    modelIds: [],
    docPaths: ['docs/neuroguide/scientific-companion.md', 'docs/science/model-catalog.md'],
    questions: [
      {
        id: 'content-sources',
        question: 'Where do NEUROGUIDE’s explanations come from?',
        answer:
          'Model identities, versions, descriptions, parameter ranges, defaults, references, and limitations are read from the registered model metadata. Equations and concept notes live in the structured model-explanation layer derived from the repository’s science documentation. NEUROSCAPE region and connection explanations are read from the brain anatomy registry. Nothing is generated at runtime by an external model.',
      },
      {
        id: 'references',
        question: 'How are references verified?',
        answer:
          'NEUROGUIDE uses the repository’s reference registry. Each entry lists authors, year, title, venue, and a DOI or stable URL only where the registry contains a verified value. Missing fields are not invented. References are categorised as primary research or educational resources where the registry records it.',
      },
      {
        id: 'no-ai',
        question: 'Does NEUROGUIDE use an AI chatbot or network access?',
        answer:
          'No. NEUROGUIDE is a deterministic, local explanation environment. It has no chat model, no API keys, no network requests, and no paid dependencies. Contextual questions are curated from the repository and use the actual model terminology and schemas.',
      },
    ],
  },
];

export function getLabGuide(labId: string): LabGuide | undefined {
  return LAB_GUIDES.find((guide) => guide.labId === labId);
}
