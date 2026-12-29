import type {
  AvailabilityMeta,
  LaboratoryAvailability,
  LaboratoryDefinition,
  LaboratoryId,
} from '@/types/laboratory';

/**
 * Shared laboratory registry. This is the single source of truth for the ten
 * NEUROVERSE laboratories, their routes, status, and scientific scope.
 */
export const LABORATORIES: readonly LaboratoryDefinition[] = [
  {
    id: 'neurogenesis',
    index: 1,
    name: 'NEUROGENESIS',
    category: 'Cellular & Circuit Neuroscience',
    shortDescription: 'Neurons, synapses, electrical activity, and neural networks.',
    description:
      'Start at the scale of a single excitable membrane and build upward to small recurrent circuits. Models here make the link between membrane currents, spike timing, and network activity explicit.',
    icon: 'neurogenesis',
    route: '/labs/neurogenesis',
    availability: 'available',
    milestone: 'M1',
    topics: ['Membrane biophysics', 'Spiking neurons', 'Synaptic transmission', 'Circuit dynamics'],
    plannedExperiments: [
      {
        title: 'Excitatory–inhibitory balance',
        description:
          'Couple a small network of excitatory and inhibitory LIF neurons and observe how population activity shifts with drive.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'The leaky integrate-and-fire neuron runs in the browser. Choose constant, step, or pulse current; edit parameters; run the deterministic simulation; inspect computed membrane-potential, input-current, and spike plots; and keep a reproducibility record and local history with run comparison.',
    integrityNote:
      'The leaky integrate-and-fire neuron is a simplified point-neuron model. It shows membrane integration and threshold crossings, not the full physiology of an action potential or the behavior of a network.',
    featured: true,
  },
  {
    id: 'memora',
    index: 2,
    name: 'MEMORA',
    category: 'Learning & Memory',
    shortDescription: 'Memory, learning, synaptic plasticity, and associative recall.',
    description:
      'Explore how activity-dependent synapses store and retrieve information. Models cover Hebbian plasticity, spike-timing-dependent plasticity, and attractor memory networks.',
    icon: 'memora',
    route: '/labs/memora',
    availability: 'available',
    milestone: 'M2',
    topics: ['Synaptic plasticity', 'Spike-timing-dependent plasticity', 'Associative memory', 'Hopfield networks'],
    plannedExperiments: [
      {
        title: 'Pattern capacity and interference sweep',
        description:
          'Sweep the number of stored patterns and the cue noise level to map recall accuracy and locate the capacity limit of the Hopfield memory.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'Two registered models run in the browser. The Synaptic plasticity studio evaluates a pair-based STDP rule live and records an all-to-all multi-pair protocol with explicit spike trains, clipped weight updates, and a pair-by-pair table. The Associative memory lab stores bipolar patterns with Hebbian weights, corrupts cues with seeded noise, and reports retrieval accuracy, exact recall, convergence, and energy. Memory research notes connect both models to verified references, and every run is kept in local history.',
    integrityNote:
      'STDP is a phenomenological pair-based rule and the Hopfield network is a simplified binary associative memory. They illustrate principles of plasticity and pattern completion, not the biology of synapses or human memory, and make no clinical claims.',
  },
  {
    id: 'neurosynth',
    index: 3,
    name: 'NEUROSYNTH',
    category: 'Biological & Artificial Networks',
    shortDescription: 'Biological neural networks compared with artificial neural networks.',
    description:
      'Place biological and artificial computation side by side. Train a small feedforward network with backpropagation, drive two LIF output neurons through current-based synapses, and compare rate coding with spike timing in constructed spike trains.',
    icon: 'neurosynth',
    route: '/labs/neurosynth',
    availability: 'available',
    milestone: 'M3',
    topics: ['Artificial neural networks', 'Spiking networks', 'Rate vs spike coding', 'Backpropagation'],
    plannedExperiments: [
      {
        title: 'Learning in spiking networks',
        description:
          'Compare plasticity rules with backpropagation in a small spiking network and examine how credit assignment differs.',
        milestone: 'Future',
      },
      {
        title: 'Coding efficiency sweep',
        description:
          'Sweep observation windows and input statistics to measure how rate and timing each carry information about a changing stimulus.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'Three registered models run in the browser. The artificial feedforward network trains with explicit backpropagation on XOR or two-cluster data and plots loss, predictions, errors, and a two-input decision boundary. The spiking network reuses the LIF engine to integrate two output neurons driven by three input spike trains through current-based synapses, with raster and membrane traces. The rate-versus-timing comparison shows how firing-rate estimates depend on the observation window while spike-time patterns stay distinct. The M7 Network Playground visualises the actual artificial network architecture, forward pass, gradients, loss, and weight updates step by step, and explains how it differs from the spiking network. Every run is kept in local history with reproducibility records; Network Playground exploration does not write history.',
    integrityNote:
      'Artificial networks take inspiration from biology but are not models of the brain. The spiking network is a small feedforward circuit and the rate-versus-timing example uses constructed spike trains. Comparisons here focus on specific mechanisms, not on claims of equivalence or cortical realism.',
  },
  {
    id: 'cognition',
    index: 4,
    name: 'COGNITION',
    category: 'Cognitive Neuroscience',
    shortDescription: 'Evidence accumulation and two-choice decision-making.',
    description:
      'Model evidence accumulation and two-choice decisions with the drift diffusion model. Run a single simulated trajectory, or simulate many independent trials to inspect choice proportions, decision times, reaction times, timeouts, and the full trial-level outcomes.',
    icon: 'cognition',
    route: '/labs/cognition',
    availability: 'available',
    milestone: 'M3',
    topics: ['Evidence accumulation', 'Drift-diffusion models', 'Two-choice decisions', 'Reaction-time distributions'],
    plannedExperiments: [
      {
        title: 'Competing evidence accumulators',
        description:
          'Simulate two competing pools of neurons that integrate noisy sensory evidence to a decision and compare them with the drift diffusion model.',
        milestone: 'Future',
      },
      {
        title: 'Selective attention and sensory gain',
        description:
          'Examine how attention-like gain modulation changes the accumulation of noisy evidence in simple decision models.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'The drift diffusion model runs in the browser. Configure drift rate, noise magnitude, boundary separation, starting point, non-decision time, trial count, timestep, maximum duration, and random seed. A single-trial run shows one evidence trajectory with its decision time and reaction time; a multi-trial run reports choice proportions, mean and median decision and reaction times for completed trials, timeout proportion, time distributions, and a trial-level table. Every run is kept in local history with reproducibility records.',
    integrityNote:
      'The drift diffusion model is a simplified model of two-choice decision making, not a complete model of human cognition. No parameter maps uniquely to a psychological trait, and simulated trials are not data from participants.',
  },
  {
    id: 'neuropath',
    index: 5,
    name: 'NEUROPATH',
    category: 'Computational Neurology · Educational',
    shortDescription: 'Reduced basal ganglia circuit dynamics and educational pathway exploration.',
    description:
      "Explore how a reduced basal ganglia–thalamocortical circuit responds to cortical input, pathway gains, STN drive, and effective dopamine modulation. A deterministic seven-population firing-rate model shows direct, indirect, and hyperdirect pathway interactions. It is an educational circuit model, not a diagnostic tool, not a model of Parkinson's disease, and it does not represent individual patients.",
    icon: 'neuropath',
    route: '/labs/neuropath',
    availability: 'available',
    milestone: 'M4',
    topics: ['Basal ganglia circuits', 'Direct and indirect pathways', 'Dopamine modulation', 'Model limitations'],
    plannedExperiments: [
      {
        title: 'Synaptic loss in a memory network',
        description:
          'A simplified network with progressive synapse removal, built to show how recall degrades as connections are lost.',
        milestone: 'Future',
      },
      {
        title: 'Rhythmic activity in a basal ganglia loop',
        description:
          'A reduced circuit model that illustrates rhythmic population activity and how simulated stimulation can change it.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'The reduced basal ganglia rate network runs in the browser. Adjust cortical input, direct- and indirect-pathway gains, STN drive, and effective dopamine modulation, or apply educational presets including reduced dopamine modulation. Inspect population activity over time, effective-weight connectivity, and a selected population; every run is deterministic and kept in local history with reopening and comparison.',
    integrityNote:
      "Educational models only. NEUROPATH does not provide medical information, diagnosis, prognosis, or treatment guidance. It must not be used to make decisions about care. The reduced basal ganglia circuit is not a model of Parkinson's disease or of any patient.",
  },
  {
    id: 'neuroscape',
    index: 6,
    name: 'NEUROSCAPE',
    category: 'Neuroanatomy & Connectomics',
    shortDescription: 'Interactive 3D exploration of brain anatomy and curated connectivity.',
    description:
      'Explore ten major brain regions in a simplified interactive 3D schematic and trace a small curated set of connections. Region summaries, connection types, and guided paths distinguish anatomical connections, simplified educational pathways, and functional associations. NEUROSCAPE is a study explorer, not a simulation model.',
    icon: 'neuroscape',
    route: '/labs/neuroscape',
    availability: 'available',
    milestone: 'M4',
    topics: ['Brain anatomy', 'Curated connectivity', '3D exploration', 'Functional systems'],
    plannedExperiments: [
      {
        title: 'Expanded white-matter pathways',
        description:
          'Add more curated white-matter pathways with explicit anatomical sources and stated limits of schematic wiring.',
        milestone: 'Future',
      },
      {
        title: 'Atlas comparison overlays',
        description:
          'Compare simplified region shapes with a validated reference atlas and discuss species and individual differences.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'The interactive brain explorer runs in the browser. Ten regions are drawn as a simplified 3D schematic with distinguishable hemispheres, selectable regions, camera rotation, zoom, reset, search, group filters, a non-3D region navigator, curated connections with three explicit connection types, and five guided paths. M13 NEUROATLAS adds keyboard-accessible region selection, incoming/outgoing/reciprocal connection grouping, type filters with counts, step-through guided tours, and contextual links to related models, laboratories, DISCOVERY tools, and NEUROGUIDE. The 3D viewer is loaded lazily and renders on demand. Exploration is not recorded as a scientific experiment.',
    integrityNote:
      'Anatomical visualizations are simplified schematics for study. They are not radiological images, anatomical atlases, connectomes, or surgical references, and must not be used for clinical decisions. NEUROSCAPE is not a simulation model.',
  },
  {
    id: 'waves',
    index: 7,
    name: 'WAVES',
    category: 'Neural Signals & Electrophysiology',
    shortDescription: 'Synthetic neural signals, FFT spectral analysis, and band measurement.',
    description:
      'Construct synthetic neural-like signals from sinusoids and seeded noise, inspect them in the time domain, and measure their frequency content with a windowed FFT, band analysis, an STFT spectrogram, and optional zero-phase filtering. All signals are synthetic model output, not patient recordings or clinical EEG.',
    icon: 'waves',
    route: '/labs/waves',
    availability: 'available',
    milestone: 'M2',
    topics: ['Synthetic signals', 'Fourier analysis & FFT', 'Spectral estimation', 'Frequency bands & filtering'],
    plannedExperiments: [
      {
        title: 'Alpha rhythm from coupled cortical columns',
        description:
          'Generate a simulated signal from a Jansen–Rit cortical column model and compare its spectrum with the synthetic mixtures in the spectral workbench.',
        milestone: 'Future',
      },
      {
        title: 'Sampling and windowing comparison sweep',
        description:
          'Sweep sample rate, duration, and window function on known synthetic mixtures to measure leakage, resolution, and amplitude bias.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'The synthetic signal workbench runs in the browser. Build a mixture of up to four sinusoids with optional seeded Gaussian noise, choose sample rate, duration, and window, and optionally filter. Run computes the time-domain signal, a coherent-gain-corrected FFT amplitude spectrum and PSD, detected peak frequencies, conventional band powers, and an STFT spectrogram. The M8 Signal Lab adds multi-channel synthetic analysis, mixing, FFT decomposition, bands, spectrogram comparison, filtering, seeded noise experiments, and an educational synthetic event demonstration. Every view carries the persistent synthetic-signal label, and every M2 workbench run is kept in local history; Signal Lab analysis is not written to history.',
    integrityNote:
      'All WAVES signals are synthetic sums of sinusoids plus optional seeded noise. They are not cortical-column models, not patient recordings, and not clinical EEG. Frequency bands are conventions and do not map one-to-one to mental states or functions.',
  },
  {
    id: 'neurochem',
    index: 8,
    name: 'NEUROCHEM',
    category: 'Molecular & Synaptic Neuroscience',
    shortDescription: 'Neurotransmitters, receptor occupancy, and synaptic transmission concepts.',
    description:
      'Explore a simplified release–clearance–receptor occupancy model alongside educational profiles of six neurotransmitters and a concise comparison of ionotropic and metabotropic receptors. Adjust release, clearance, and receptor affinity, compare runs, and read what the model does and does not represent.',
    icon: 'neurochem',
    route: '/labs/neurochem',
    availability: 'available',
    milestone: 'M4',
    topics: ['Neurotransmission', 'Receptor occupancy', 'Clearance kinetics', 'Neurotransmitter profiles'],
    plannedExperiments: [
      {
        title: 'Receptor kinetics',
        description:
          'Extend the equilibrium occupancy approximation with binding and gating kinetics for a simple receptor model.',
        milestone: 'Future',
      },
      {
        title: 'Modelled postsynaptic current waveforms',
        description:
          'Compare how release amount, clearance, and receptor kinetics shape a modelled postsynaptic current.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'The release–clearance–occupancy model runs in the browser. Configure release magnitude, timing, and duration, clearance rate, receptor K_d, duration, and time resolution; apply presets; and inspect release input, modelled concentration, receptor occupancy, peak concentration, time to peak, and recovery. Six referenced neurotransmitter profiles and a receptor-mode comparison complement the model. Every run is deterministic and kept in local history with reopening and comparison.',
    integrityNote:
      'Kinetic schemes and profiles simplify real biology. Model units are arbitrary (a.u.), not measured concentrations. NEUROCHEM illustrates mechanisms and does not describe any specific drug, therapy, or clinical condition, and it does not provide medical advice.',
  },
  {
    id: 'discovery',
    index: 9,
    name: 'DISCOVERY',
    category: 'Research Methods & Reproducibility',
    shortDescription: 'Experiment Studio for design, execution, comparison, and reproducible reports.',
    description:
      'Move from a research question to a reproducible simulation. DISCOVERY configures the ten registered models through their actual parameter schemas, runs the existing engines, saves actual results in a local experiment library, compares compatible experiments, imports and exports versioned JSON, and turns saved experiments into grounded reports. NEUROSCAPE is an anatomy explorer, not a runnable model, and is not listed.',
    icon: 'discovery',
    route: '/labs/discovery',
    availability: 'available',
    milestone: 'M5',
    topics: ['Experiment design', 'Reproducible execution', 'JSON export & import', 'Experiment reports'],
    plannedExperiments: [
      {
        title: 'Two-dimensional parameter sweeps',
        description:
          'Extend Parameter Lab beyond one-dimensional sweeps with shared-grid two-dimensional surfaces; not implemented in NEUROVERSE 1.0.',
        milestone: 'Future',
      },
      {
        title: 'Background worker execution for large sweeps',
        description:
          'Move expensive multi-trial or multi-run simulations to a Web Worker with progress reporting for long sweeps.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'The Experiment Studio runs in the browser. Create a research question, choose one of the ten registered models with its real schema and limitations, validate the configuration, execute the existing engine, and save actual results. The local library supports search, laboratory and model filters, sorting, opening, configuration duplication, confirmed deletion, explicit recomputation, compatible same-model comparison, and versioned JSON export and import with strict validation and archived handling for unavailable model versions. Saved experiments generate Markdown reports and print-friendly report views. M6 adds Parameter Lab for one-dimensional sweeps with finite-difference sensitivity in a separate sweep library; M9 adds eight guided NeuroChallenges; M10 adds the Experiment Designer protocol builder; M11 adds compatible experiment and sweep comparison in Comparison Studio; and M12 extends reports with optional protocol, comparison, sweep, and analyst-note sections. The experiment library stores up to 24 experiments in neuroverse.experiments and does not change per-lab run history.',
    integrityNote:
      'DISCOVERY calls the existing engines and never implements alternative model equations. Only actual validated engine output is saved, displayed, compared, or reported; imports are validated as data and never executed automatically. Different models or model versions are rejected for direct comparison instead of inventing a shared metric. Reports are computational learning artifacts, not peer-reviewed papers, and the browser-local library is not a clinical or validated research instrument.',
  },
  {
    id: 'neuroguide',
    index: 10,
    name: 'NEUROGUIDE',
    category: 'Scientific Explanation & Reference',
    shortDescription: 'Grounded scientific companion for models, laboratories, anatomy, and references.',
    description:
      'Read structured scientific explanations for the ten registered models and ten laboratories: concepts, equations, variables, assumptions, parameter interpretations from actual schemas, numerical methods, outputs, limitations, and verified references. NEUROSCAPE regions and connections are explained from its curated anatomy registry. NEUROGUIDE is a curated educational companion, not a chatbot, and requires no AI service or network access.',
    icon: 'neuroguide',
    route: '/labs/neuroguide',
    availability: 'available',
    milestone: 'M5',
    topics: ['Model explanations', 'Parameter interpretation', 'NEUROSCAPE atlas guide', 'Verified references'],
    plannedExperiments: [
      {
        title: 'Interactive equation annotations',
        description:
          'Add linked term-by-term equation annotations that connect each symbol to a live parameter and a worked example.',
        milestone: 'Future',
      },
      {
        title: 'Curated comparison explainers',
        description:
          'Add curated explanations of conceptual differences between related models, without introducing new models or shared metrics.',
        milestone: 'Future',
      },
    ],
    statusSummary:
      'The Scientific Companion runs in the browser. Browse grounded guides for all ten registered models (concept, equations, variables, assumptions, numerical method, outputs, limitation notes, and verified references), contextual questions for all ten laboratories, parameter interpretations matching every schema key, and NEUROSCAPE explanations generated from the actual region and connection registry. Search, contextual links from laboratory headers and NEUROSCAPE entries, and a searchable registry of all 36 verified references are included. Contextual entries accept model, lab, region, and connection query parameters. No AI service, network call, or API key is used.',
    integrityNote:
      'Explanations are curated educational material grounded in the implemented models, their schemas, the anatomy registry, and the verified reference registry. They distinguish established scientific concepts from model assumptions, never invent missing citations or results, never provide medical or diagnostic guidance, and never replace the primary literature. NEUROSCAPE remains an anatomy explorer, not a registered model.',
  },
];

export const LABORATORY_AVAILABILITY_META: Record<LaboratoryAvailability, AvailabilityMeta> = {
  available: {
    label: 'Available',
    shortLabel: 'Available',
    detail: 'A registered scientific model runs in the browser and shows its assumptions and limits.',
    tone: 'positive',
  },
  preview: {
    label: 'Preview',
    shortLabel: 'Preview',
    detail: 'Workspace or partial feature only. No complete simulation model runs yet.',
    tone: 'positive',
  },
  'in-development': {
    label: 'In development',
    shortLabel: 'In development',
    detail: 'Planned scope only. This laboratory has no working functionality yet.',
    tone: 'neutral',
  },
};

const laboratoriesById = new Map<string, LaboratoryDefinition>(
  LABORATORIES.map((laboratory) => [laboratory.id, laboratory]),
);

export function isLaboratoryId(value: string): value is LaboratoryId {
  return laboratoriesById.has(value);
}

export function getLaboratory(id: string): LaboratoryDefinition | undefined {
  return laboratoriesById.get(id);
}

export function listLaboratoriesByAvailability(
  availability: LaboratoryAvailability,
): readonly LaboratoryDefinition[] {
  return LABORATORIES.filter((laboratory) => laboratory.availability === availability);
}

export function getAvailabilityMeta(availability: LaboratoryAvailability): AvailabilityMeta {
  return LABORATORY_AVAILABILITY_META[availability];
}

/** Route of the open laboratory: the first available one, otherwise the first preview. */
export function getOpenLaboratory(): LaboratoryDefinition | undefined {
  return (
    LABORATORIES.find((laboratory) => laboratory.availability === 'available') ??
    LABORATORIES.find((laboratory) => laboratory.availability === 'preview')
  );
}
