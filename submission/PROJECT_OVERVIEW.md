# NEUROVERSE — Project Overview

**The Science of Intelligence, Explored.**
An interactive computational neuroscience laboratory that runs entirely in the browser.

## What NEUROVERSE is

NEUROVERSE is a single, integrated computational neuroscience laboratory. It brings ten linked laboratories, a shared scientific engine, interactive visualizations, reproducible experiment records, research packages and a curated scientific companion into one workspace.

It is built for a NeuroQuest project on **Exploring the Science of the Mind**. The ten laboratories cover scales of the mind from molecules to behaviour:

- **NEUROGENESIS** — a leaky integrate-and-fire neuron.
- **MEMORA** — spike-timing-dependent plasticity and Hopfield associative memory.
- **NEUROSYNTH** — an artificial feedforward network, a current-based spiking network, and a rate-versus-timing comparison.
- **COGNITION** — a drift diffusion model of two-choice decisions.
- **NEUROPATH** — a reduced basal ganglia rate circuit and a general neural circuit builder.
- **NEUROSCAPE** — a 3D schematic brain anatomy and connectivity explorer.
- **WAVES** — synthetic neural-like signals and spectral analysis, plus a multichannel Signal Lab.
- **NEUROCHEM** — neurotransmitter release, clearance and receptor occupancy.
- **DISCOVERY** — Experiment Studio, experiment library, Parameter Lab, research packages, Designer, comparison and report tools.
- **NEUROGUIDE** — deterministic, curated explanations for every model and laboratory, plus verified references.

NEUROVERSE is **not** a collection of unrelated demonstrations. Every runnable laboratory registers its model in one model registry, uses one engine contract, one history policy and one visual language. DISCOVERY runs the same ten engines through typed adapters; NEUROGUIDE explains the same registered models from their real metadata and parameter schemas; NEUROSCAPE and NEUROGUIDE share one curated anatomy registry. A result produced in one place can be inspected, reproduced, packaged and explained in another.

## The problem it addresses

Neuroscience learners usually meet models in fragments. An equation appears in a lecture slide, a diagram appears in a textbook, a claim about memory or decision-making appears in an article, and a dataset appears in a separate exercise. These pieces are rarely connected in a way that lets a learner:

- change an assumption and see what happens;
- check an output against the model's own math;
- compare two configurations of the same model;
- find out what the model does **not** represent;
- keep a record that another person can inspect and re-run.

This gap matters for the science of the mind. Memory, decision-making, neural signals and artificial intelligence are often discussed with little explicit separation between established findings, simplified analogies and speculation. NEUROVERSE addresses the gap by making the model, its validation, its computed output, its provenance and its limitations appear together. It never draws a curve before a run, never imputes a failed result, and never hides an outdated result.

## Why interactive computational neuroscience exploration matters

Computational models are compressed statements about mechanism. When a learner changes one parameter and watches a real output change, several things happen that reading a static paragraph cannot provide:

1. **The claim becomes testable.** "More input current raises the firing rate" becomes a sweep with actual numbers and an explicit seed policy.
2. **Assumptions become visible.** A Hopfield network converges to a stable pattern; that does not mean it "remembers" the way a person does.
3. **Scale relationships become concrete.** A spike in the LIF neuron, a decision trajectory in the drift diffusion model and a release pulse in NEUROCHEM live in different units; using them side by side teaches the difference between levels of description.
4. **Uncertainty becomes honest.** Multi-seed replicates, timeout counts and failed grid cells remain visible instead of being smoothed away.
5. **Reproducibility becomes a habit.** Configuration hashes, seeds, engine versions, provenance labels and explicit recomputation show what it takes for a result to be inspectable.

Interactive exploration is not a substitute for primary literature or laboratory work. It is a way to make the reasoning behind a model inspectable and discussable.

## Intended audience

- **Students** in neuroscience, cognitive science, psychology, biomedical engineering and computer science who want to work with models rather than only read about them.
- **Educators** who need a ready-made, browser-local teaching environment for demonstrations, assignments and guided challenges.
- **Researchers and interested readers** who want a transparent sandbox to explore simplified models, inspect assumptions and compare reference implementations with their own.
- **Hackathon judges and reviewers** who need a self-contained project they can run, inspect and test locally without accounts, servers or data downloads.

NEUROVERSE does not require installed scientific software, a Python environment or an internet connection at runtime. It runs from a static build in a modern browser.

## Educational and research-exploration use cases

- **Classroom demonstrations.** Open NEUROGENESIS, change the current amplitude and watch the spike count and membrane trace change. Switch to the pulse protocol and compare both runs from the history panel.
- **Guided inquiry.** A student starts with a research question in DISCOVERY, writes a hypothesis in the Experiment Designer, runs the experiment, saves it, opens a report, and packages the result for a classmate to import and inspect.
- **Reproducibility exercises.** Import a research package with a deliberately altered configuration hash, or an imported package that claims to have been recomputed elsewhere. The import fails or relabels the claim; the learner has to run the model again.
- **Model comparisons.** Explore how the same rate-versus-timing idea is implemented by a spiking network, a rate-coding comparison and an artificial feedforward network, and read why those descriptions are complementary rather than equivalent.
- **Anatomy and function.** In NEUROSCAPE, trace the cortico–basal ganglia–thalamo–cortical loop, read the caution that the pathway is simplified, then look up the same region and connection in NEUROGUIDE.
- **Signal analysis.** Generate a synthetic multi-channel signal with known components, add noise, inspect peaks, bands and cross-correlation, and state clearly what cannot be concluded from a synthetic proxy.
- **Challenge-based practice.** NeuroChallenges validate actual model output against explicit objectives, so a learner can test whether a neuron really fired or a signal really recovered.

## How the ten laboratories work together

| Laboratory | Role in the integrated platform | Shared connections |
|---|---|---|
| NEUROGENESIS | Runs the LIF neuron. | Registers `neurogenesis-lif` for DISCOVERY; the spiking network in NEUROSYNTH reuses the LIF engine; NEUROGUIDE explains it; the spatial reference view is a lazy 3D companion. |
| MEMORA | Runs pair-based STDP and Hopfield associative memory, with research notes. | Registers `memora-stdp` and `memora-hopfield`; both are available in DISCOVERY sweeps and experiments; NEUROGUIDE provides equations and caveats. |
| NEUROSYNTH | Compares artificial and biological networks across three sections. | Registers three models; the Network Playground inspects the actual artificial network; all three sections feed DISCOVERY and NEUROGUIDE. |
| COGNITION | Simulates two-choice evidence accumulation. | Registers `cognition-ddm`; single-trial and multi-trial runs are available in DISCOVERY and explained in NEUROGUIDE. |
| NEUROPATH | Runs the reduced basal ganglia rate circuit and opens the Circuit Builder. | Registers `neuropath-basal-ganglia`; the builder's baseline preset reproduces the fixed model; builder runs can be saved, exported and packaged; NEUROSCAPE and NEUROGUIDE link the anatomy. |
| NEUROSCAPE | Explores schematic anatomy and connectivity. | Not a simulation and stores no history; shares its region and connection registry with NEUROGUIDE and provides region detail and audit transparency. |
| WAVES | Generates synthetic signals and analyses spectra, with the Signal Lab. | Registers `waves-synthetic-spectrum`; Signal Lab exports JSON/CSV and research packages; NEUROGUIDE explains the FFT, windowing and band definitions. |
| NEUROCHEM | Runs release–clearance–occupancy and teaches neurotransmitter profiles and receptor modes. | Registers `neurochem-release-occupancy`; DISCOVERY and NEUROGUIDE reuse its parameters and profiles. |
| DISCOVERY | Connects the models through a research workflow. | Runs the ten registered engines unchanged; keeps separate libraries; Package creation links experiments, Signal Lab and Circuit Builder; reports link back to NEUROGUIDE; NeuroChallenges validate real outputs. |
| NEUROGUIDE | Explains everything and cites verified sources. | Reads model metadata, parameter schemas, the anatomy registry and the 36-entry verified reference registry; makes no network calls and uses no AI service. |

Two platform-wide layers tie the laboratories together:

- **One history and provenance policy.** Per-model run history is validated by each model's own codec, and separate libraries hold experiments, sweeps, protocols, circuits and research packages. No tool silently writes into another tool's store.
- **One visual and accessibility language.** All workspaces share the Scientific Editorialism design system, light and dark themes, keyboard-reachable controls, focus-managed confirmation dialogs, reduced-motion support and labelled, focusable scroll regions for wide charts and tables.

## Biological intelligence and artificial neural networks

NEUROVERSE treats the relationship between biological and artificial intelligence as a central teaching question, not a slogan.

- **Where the analogy is real.** The artificial feedforward network uses units, weighted connections, activations, a loss function, gradients and gradient-descent learning. It shares mathematical ancestry with models of learning in nervous systems. NEUROSYNTH makes this concrete in the Network Playground, where every activation, gradient and weight update can be inspected.
- **Where the analogy breaks.** The artificial network has one hidden layer, fixed noise-free teaching sets and no spikes, no time, no neuromodulation, no anatomy and no metabolism. The spiking network adds time and LIF dynamics but fixes its synapses; STDP adds a timing-based plasticity rule to a pair of neurons, not to a brain. COGNITION models a decision variable, not a person's judgement. NEUROSCAPE is a schematic, not a connectome.
- **Why the differences are shown next to the results.** Every laboratory states its assumptions and limitations in its scientific notes. NEUROGUIDE repeats them in each model guide. DISCOVERY and research packages carry them into exported records. The aim is a reader who can say precisely which claims a model supports and which it does not.
- **What connects the levels.** Rate versus timing shows that a single firing-rate number can hide different temporal codes. NEUROCHEM and NEUROSCAPE provide molecular and anatomical context. MEMORA shows learning rules that depend on spike timing, not only on co-activation. Together they give a learner a layered picture: molecules, synapses, neurons, circuits, decisions, signals and artificial networks are different scales of one inquiry, each with its own valid simplifications.

## What makes the project judge-ready

- **Complete ten-laboratory platform.** All ten laboratories are open and functional.
- **Genuine computation.** Every curve, metric and table is produced by the model's own TypeScript code from the displayed configuration. There are no placeholder charts or fabricated values.
- **Reproducibility as a feature.** Seeds, engine versions, configuration hashes, origin labels, explicit recomputation and strict import validation are implemented end to end.
- **Scientific honesty.** Synthetic signals are labelled; functional brain associations are marked as not anatomical; simplified models state their limits; references come from a checked registry.
- **Accessibility and responsiveness.** Light and dark themes, keyboard operation, focus management, reduced motion, automated WCAG 2.2 A/AA scans without exclusions or suppressions, and verified layouts from 360 px to 1440 px.
- **Zero-backend operation.** No accounts, no database, no cloud sync, no telemetry, no API keys and no external AI service. The production build is a static bundle.

See [FEATURES.md](FEATURES.md) for the complete capability list, [SCIENTIFIC_METHODOLOGY.md](SCIENTIFIC_METHODOLOGY.md) for the equations and assumptions, and [LIMITATIONS.md](LIMITATIONS.md) for an explicit account of what NEUROVERSE does not do.
