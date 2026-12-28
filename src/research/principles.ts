export interface ScientificPrinciple {
  readonly title: string;
  readonly body: string;
}

/** Commitments shown on the landing page and the science page. */
export const SCIENTIFIC_PRINCIPLES: readonly ScientificPrinciple[] = [
  {
    title: 'Experiment before assertion',
    body: 'Claims come from runs with visible settings, not from authority. Every model states what it computes and what it leaves out.',
  },
  {
    title: 'Reproducible by construction',
    body: 'Each experiment records its model version, parameters, initial conditions, and random seed, so a result can be rebuilt and checked.',
  },
  {
    title: 'Honest about limits',
    body: 'Simulations are simplified models. Synthetic signals are not patient recordings. Educational models are not diagnostic tools.',
  },
  {
    title: 'Evidence over decoration',
    body: 'Every model cites checked primary literature. Results are never fabricated, and unfinished tools are never dressed up as finished ones.',
  },
];

/** Six integrity rules that apply to every laboratory. */
export const INTEGRITY_RULES: readonly string[] = [
  'Simulations are simplified models of biological systems, never copies of them.',
  'Synthetic signals, including simulated EEG, are not recordings from people.',
  'Educational models of neurological conditions are not diagnostic or treatment tools.',
  'Every model documents its assumptions and known limitations next to its results.',
  'Scientific claims require credible references that have been checked before they are listed.',
  'Results are never fabricated, rounded up, or shown before a model has produced them.',
];
