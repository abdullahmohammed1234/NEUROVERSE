export type MilestoneStatus = 'complete' | 'in-progress' | 'planned';

export interface Milestone {
  readonly id: string;
  readonly title: string;
  readonly status: MilestoneStatus;
  readonly summary: string;
}

/** Public roadmap, shown on the About and Documentation pages. */
export const ROADMAP: readonly Milestone[] = [
  {
    id: 'M0',
    title: 'Product foundation & application architecture',
    status: 'complete',
    summary:
      'Laboratory registry, design system, discovery experience, reusable workspace shell, engine contracts, research reference registry, and initial tests.',
  },
  {
    id: 'M1',
    title: 'NEUROGENESIS · leaky integrate-and-fire neuron',
    status: 'complete',
    summary:
      'First registered model: deterministic LIF neuron with exact subthreshold integration, interpolated spike times, three current protocols, live controls, computed plots, reproducibility records, and local run history.',
  },
  {
    id: 'M2',
    title: 'MEMORA & WAVES · plasticity, associative memory & synthetic signals',
    status: 'complete',
    summary:
      'MEMORA adds a live pair-based STDP studio with an all-to-all multi-pair protocol, a Hopfield-style associative memory with seeded cue corruption and energy tracking, and shared memory research notes. WAVES adds a synthetic signal generator, windowed radix-2 FFT amplitude/PSD analysis, conventional band powers, an STFT spectrogram, optional zero-phase filtering, and the persistent synthetic-signal label.',
  },
  {
    id: 'M3',
    title: 'NEUROSYNTH & COGNITION · networks and decisions',
    status: 'complete',
    summary:
      'NEUROSYNTH adds a feedforward artificial network trained with explicit backpropagation, a spiking network with current-based synapses driving two LIF output neurons through the existing engine, and a rate-coding versus spike-timing comparison with window-dependent firing rates. COGNITION adds the drift diffusion model with single-trial trajectories, multi-trial statistics, reaction- and decision-time distributions, timeout exclusion, and trial-level outcomes. Both laboratories include reproducibility records, local history, and shared comparison.',
  },
  {
    id: 'M4',
    title: 'NEUROPATH, NEUROSCAPE & NEUROCHEM',
    status: 'complete',
    summary:
      'NEUROPATH adds a deterministic reduced basal ganglia firing-rate circuit with pathway controls, presets, effective-weight connectivity, and educational pathway notes (not a clinical model). NEUROSCAPE adds an interactive 3D brain anatomy and connectivity explorer with ten regions, three explicit connection types, five guided paths, and full non-3D navigation; it is not a simulation model and keeps no run history. NEUROCHEM adds a release–clearance–receptor occupancy model with exact per-step integration, six referenced neurotransmitter profiles, and an ionotropic-versus-metabotropic schematic. NEUROPATH, NEUROSCAPE, and NEUROCHEM include reproducibility records, local history, reopening, and comparison.',
  },
  {
    id: 'M5',
    title: 'DISCOVERY & NEUROGUIDE · reproducible research',
    status: 'complete',
    summary:
      'DISCOVERY adds an Experiment Studio over the ten registered models: schema-driven configuration and validation, execution through the existing engines, a separate local library of up to 24 saved experiments, same-model comparison, explicit recomputation, versioned JSON export/import with archived handling for unavailable versions, Markdown reports, and a print-friendly report view. NEUROGUIDE adds curated explanations for all ten registered models and ten laboratories, parameter notes for every schema key, NEUROSCAPE region and connection explanations from the actual anatomy registry, contextual access from workspace headers, and a searchable registry of verified references. Per-laboratory run history remains unchanged.',
  },
  {
    id: 'M6',
    title: 'PARAMETER LAB · controlled parameter sweeps and sensitivity',
    status: 'complete',
    summary:
      'DISCOVERY → Parameter Lab runs one-dimensional sweeps over an explicit allowlist of numeric parameters for all ten registered models. Every point executes the real existing engine adapter with fixed remaining parameters and an explicit fixed or incrementing seed policy, at most 25 points per sweep. Results include actual metric charts and tables, finite-difference sensitivity with stated methods and limits, cancellation, export, and a separate neuroverse.sweeps library (schema 1, up to 24 records).',
  },
  {
    id: 'M7',
    title: 'NEURAL NETWORK PLAYGROUND · interactive network inspection',
    status: 'complete',
    summary:
      'NEUROSYNTH → Network Playground visualises the actual feedforward network architecture, weighted connections, forward activations, prediction, target, loss, gradients, weight updates, and epoch-by-epoch training. Users can edit supported training inputs and compare artificial activations with the spike-based LIF network and rate-versus-timing demonstrations. It adds no new model and writes no history.',
  },
  {
    id: 'M8',
    title: 'NEURAL SIGNAL LAB · synthetic multi-channel analysis',
    status: 'complete',
    summary:
      'WAVES → Signal Lab supports two to four independently configurable synthetic channels with mixing, FFT decomposition, band summaries, spectrogram comparison, zero-phase filtering, seeded noise experiments, and an educational synthetic event-related demonstration. All outputs are labelled synthetic, and the lab explains sampling, Nyquist, resolution, windowing, leakage, filtering, and averaging limits.',
  },
  {
    id: 'M9',
    title: 'NEUROCHALLENGES · guided scientific challenges',
    status: 'complete',
    summary:
      'Eight guided challenges validate actual model outputs through explicit objective functions: Make the Neuron Fire, Discover the STDP Window, Recover the Memory, Decode the Decision, Restore Circuit Balance, Recover the Signal, Explore Neurotransmitter Clearance, and Train the Network. Progress, attempts, reset, and revisit are stored locally in a separate challenge store; solutions unlock after attempts and no leaderboard is fabricated.',
  },
  {
    id: 'M10',
    title: 'EXPERIMENT DESIGNER · hypothesis and protocol builder',
    status: 'complete',
    summary:
      'DISCOVERY → Designer structures a research question, hypothesis, background, allowlisted model variable, range, controlled variables, initial conditions, seed policy, planned analysis, and expected limitations into a versioned protocol (schema 1, neuroverse.protocols, up to 24 local records). A valid protocol can prepopulate Experiment Studio configuration without running a model or copying results, and can be exported as Markdown or JSON.',
  },
  {
    id: 'M11',
    title: 'COMPARISON STUDIO · cross-experiment and sweep analysis',
    status: 'complete',
    summary:
      'DISCOVERY → Compare preserves M5 compatible same-model experiment comparison and adds explicit refusal for incompatible experiments and sweeps. Saved sweeps are compared only for the same model, version, parameter, sampled grid, and metric schema, with configuration, seed, and provenance differences, paired deltas, and range summaries labelled as derived statistics. No cross-model metric is invented.',
  },
  {
    id: 'M12',
    title: 'RESEARCH REPORT STUDIO · structured research documentation',
    status: 'complete',
    summary:
      'DISCOVERY → Report Studio keeps the M5 A–G report as the base and optionally appends H research protocol, I comparison and derived statistics, J related sweeps, and K analyst notes. Original computed, imported, recomputed, and derived values remain distinct, provenance is preserved, Markdown and extended JSON are exported, and the report states it is not peer-reviewed research.',
  },
  {
    id: 'M13',
    title: 'NEUROATLAS ENHANCEMENT · anatomical exploration',
    status: 'complete',
    summary:
      'NEUROSCAPE adds keyboard-accessible region selection, incoming, outgoing, and reciprocal connection grouping, connection-type filters with counts, step-through guided tours, directional arrows, and contextual links to related models, laboratories, DISCOVERY tools, and NEUROGUIDE. Existing ten regions, eighteen connections, three connection classifications, and the non-3D fallback are preserved.',
  },
  {
    id: 'M14+',
    title: 'Proposed future directions (not implemented)',
    status: 'planned',
    summary:
      'Previously listed future ideas such as Jansen–Rit cortical columns, excitatory–inhibitory circuits, Web Worker sweeps, and additional model extensions remain unimplemented proposals. They are not part of NEUROVERSE 1.0 and no results or controls exist for them.',
  },
];
