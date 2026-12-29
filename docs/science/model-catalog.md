# Registered model catalog

NEUROVERSE registers ten scientific/computational models across eight laboratories. NEUROSCAPE is an anatomy explorer and is not a registered model. NEUROGUIDE explains every model below from its registered metadata and actual parameter schema; DISCOVERY runs the existing engines without changing equations, versions, schemas, or summaries.

| Model ID | Model | Version | Laboratory | Source note |
| --- | --- | --- | --- | --- |
| `neurogenesis-lif` | Leaky Integrate-and-Fire Neuron | 1.0.0 | NEUROGENESIS | `docs/science/lif-neuron-model.md` |
| `memora-stdp` | Spike-Timing-Dependent Plasticity | 1.0.0 | MEMORA | `docs/science/stdp-model.md` |
| `memora-hopfield` | Hebbian associative memory (Hopfield network) | 1.0.0 | MEMORA | `docs/science/associative-memory.md` |
| `neurosynth-artificial-network` | Artificial Feedforward Network | 1.0.0 | NEUROSYNTH | `docs/science/neurosynth-artificial-network.md` |
| `neurosynth-spiking-network` | Current-Based Spiking Network | 1.0.0 | NEUROSYNTH | `docs/science/neurosynth-spiking-network.md` |
| `neurosynth-rate-vs-timing` | Rate vs Spike-Timing Coding | 1.0.0 | NEUROSYNTH | `docs/science/rate-vs-spike-coding.md` |
| `cognition-ddm` | Drift Diffusion Decision Model | 1.0.0 | COGNITION | `docs/science/drift-diffusion-model.md` |
| `waves-synthetic-spectrum` | Synthetic Neural Signals & Spectral Analysis | 1.0.0 | WAVES | `docs/science/synthetic-neural-signals.md` |
| `neuropath-basal-ganglia` | Reduced Basal Ganglia Rate Circuit | 1.0.0 | NEUROPATH | `docs/science/basal-ganglia-rate-model.md` |
| `neurochem-release-occupancy` | Neurotransmitter Release, Clearance & Receptor Occupancy | 1.0.0 | NEUROCHEM | `docs/science/neurotransmission-model.md` |

Model versions above are read from the engine modules at build/test time by NEUROGUIDE metadata tests rather than duplicated in runtime code. The catalog table is documentation; the code registry (`src/engine/registry.ts`) and the per-lab registration modules are the runtime source of truth, and `src/experiments/catalog.ts` exposes DISCOVERY adapters for the same ten IDs.

## Scope reminders by laboratory

- **NEUROGENESIS, MEMORA, NEUROSYNTH, COGNITION, WAVES:** simplified scientific teaching models with explicit equations and limits. WAVES signals are synthetic; artificial networks are not brain models; DDM trials are simulated, not participant data.
- **NEUROPATH:** educational reduced rate circuit only; no diagnosis, prognosis, treatment, or Parkinson’s disease model claim.
- **NEUROSCAPE:** curated anatomy and connectivity explorer with 10 regions and curated connections; not a simulation model and not a radiological, surgical, or connectomic reference.
- **NEUROCHEM:** single-compartment release–clearance–occupancy approximation in arbitrary units; not drug- or patient-specific and not medical advice.
- **DISCOVERY:** workflow layer over the ten models; no new scientific models, with a separate experiment library (`neuroverse.experiments`, schema 1, 24 cap) and unchanged run history (`neuroverse.history`, schema 1, 12 per model / 36 total).
- **NEUROGUIDE:** curated explanation and reference companion grounded in model metadata, science documentation, anatomy registry, and verified reference registry; no AI service or network access.

## Reproducibility conventions

All models preserve their M0–M4 IDs, versions, equations, parameter schemas, summary functions, and limitations. Seeded randomness is exposed through the model’s own seed parameter where it exists (`seed`, `initSeed`); models with no randomness record seed `0` and `deterministic`. DISCOVERY executes via existing runners, and saved experiment records store the model version and actual engine output. See `docs/experiments/experiment-schema.md` and `docs/experiments/reproducibility.md`.
