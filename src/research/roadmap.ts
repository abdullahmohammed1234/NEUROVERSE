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
    title: 'NEUPATH · NEUROPATH, NEUROSCAPE & NEUROCHEM',
    status: 'complete',
    summary:
      'NEUROPATH adds a deterministic reduced basal ganglia firing-rate circuit with pathway controls, presets, effective-weight connectivity, and educational pathway notes (not a clinical model). NEUROSCAPE adds an interactive 3D brain anatomy and connectivity explorer with ten regions, three explicit connection types, five guided paths, and full non-3D navigation; it is not a simulation model and keeps no run history. NEUROCHEM adds a release–clearance–receptor occupancy model with exact per-step integration, six referenced neurotransmitter profiles, and an ionotropic-versus-metabotropic schematic. NEUPATH laboratories include reproducibility records, local history, reopening, and comparison.',
  },
  {
    id: 'M5',
    title: 'DISCOVERY & NEUROGUIDE · reproducible research',
    status: 'planned',
    summary:
      'Experiment designer, reproducibility export, model notes library, and guided interpretation of results.',
  },
  {
    id: 'M6',
    title: 'Extended models · circuits, columns, and capacity',
    status: 'planned',
    summary:
      'Excitatory–inhibitory balance and small recurrent spiking circuits in NEUROGENESIS, the Jansen–Rit cortical column and alpha-rhythm model in WAVES, pattern-capacity and interference sweeps in MEMORA, spiking-network learning and coding-efficiency sweeps in NEUROSYNTH, and competing evidence accumulators and attention gain models in COGNITION.',
  },
];
