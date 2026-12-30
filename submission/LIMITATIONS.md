# NEUROVERSE — Limitations

NEUROVERSE is a teaching and research-exploration platform. Its value depends on being clear about what it cannot do. This page lists the limits of the models, the data, the runtime and the validation. The same limits are restated in the application next to results, in exported reports, and in research packages.

## 1. Simplified biological models

Every scientific model is a deliberately narrow teaching implementation:

- **LIF neuron.** A single isopotential compartment with leak, a hard threshold, reset and a refractory clamp. It has no voltage-gated ion channels, no action-potential waveform, no dendrites or axon, no synaptic conductances, no adaptation and no noise. It is not the Hodgkin–Huxley model and cannot reproduce channel kinetics.
- **STDP.** A single pair-based additive rule with all-to-all pairing and hard weight bounds. It does not implement triplet rules, nearest-neighbour pairing, weight-dependent plasticity, calcium dynamics or neuromodulation.
- **Hopfield network.** A fully connected binary network with one-shot Hebbian weights and at most six stored patterns. It uses asynchronous updates; convergence to a stable state is not treated as proof of recalling the target. It is not a model of human memory.
- **Artificial feedforward network.** One hidden layer, sigmoid or tanh activations, full-batch gradient descent, two fixed four-sample teaching sets and a small parameter range. It is not a model of the brain and not a benchmark.
- **Spiking network.** Three input channels drive two LIF output neurons through current-based exponential synapses with fixed weights and a fixed synaptic time constant. There is no plasticity, no conductance-based synapse and no network architecture search.
- **Rate versus timing.** Two constructed 400 ms spike trains and one fixed reference sweep. It does not simulate noisy, correlated or adaptive activity.
- **Drift diffusion model.** One evidence variable between two symmetric bounds, Euler–Maruyama integration, constant parameters within a trial and independent trials. It does not model competing accumulators, urgency, variability across trials or neural population dynamics.

These are established modelling ideas in simplified form. They are not research-grade simulators and must not be used to support original scientific claims. The mathematical definitions and the established concepts behind them are in [SCIENTIFIC_METHODOLOGY.md](SCIENTIFIC_METHODOLOGY.md).

## 2. Synthetic data, not recordings

- WAVES and the Signal Lab generate signals from sinusoids plus seeded Gaussian noise. They are **not EEG, not ERP, not local field potentials and not patient recordings**. The label **Synthetic signal · Educational model · Not clinical EEG** is shown in every WAVES and Signal Lab state.
- Artificial-network teaching sets are fixed and constructed. NeuroChallenges score computed model output, not human performance.
- Drift diffusion trials are simulated, not data from participants. Fitted parameter interpretations are general teaching points, not measurements of any person.
- Cross-correlation between Signal Lab channels is a descriptive similarity measure for synthetic signals. It is not evidence of anatomical or functional connectivity, directed influence or shared neural sources.

## 3. Simplified neurotransmitter dynamics

NEUROCHEM uses a single-compartment approximation: one rectangular release pulse, first-order clearance and equilibrium receptor occupancy, `θ = C / (Kd + C)`, in arbitrary model units. It does not model:

- release probability, vesicle pools, calcium dependence or short-term plasticity;
- reuptake transporters, enzymatic degradation, diffusion, spillover or glial clearance;
- receptor desensitisation, internalisation, co-agonism, allosteric modulation, downstream signalling cascades or receptor subtypes in kinetics;
- doses, pharmacokinetics, drug occupancy, tolerance or withdrawal.

Concentrations, release magnitudes and dissociation constants are **arbitrary units (a.u.)**, not measured concentrations. The six neurotransmitter profiles and the ionotropic/metabotropic guide are qualitative teaching content, not model parameters or medical advice. Nothing in NEUROCHEM is a treatment recommendation.

## 4. Reduced basal ganglia representation

NEUROPATH is a reduced rate model with seven lumped populations and eleven sign-fixed connections. It omits:

- spiking, oscillations, synchrony and conduction delays;
- the full striatal cell-type diversity, pallidal subnuclei, subthalamic microcircuits and thalamocortical loops;
- plasticity, neuromodulator dynamics, motor output circuits and behaviour;
- disease mechanisms and clinical progression.

It is **not a model of Parkinson's disease**, not a diagnostic tool and not fitted to patient data. NEUROPATH's educational presets, including the reduced-dopamine preset, illustrate parameter effects inside this simplified circuit only.

The Circuit Builder uses the same deterministic rectified-rate Euler equation, with at most 10 populations and 24 connections, bounded parameters and at most 20,000 steps. It is a constrained educational network editor, not a general spiking simulator.

## 5. Schematic brain anatomy and connectivity

NEUROSCAPE is a simplified educational schematic:

- It has **10 lumped regions** and **18 curated connections** (14 anatomical, 3 simplified educational pathways, 1 functional association). It is not a whole-brain atlas, connectome, tractography result or scan viewer.
- Shape geometry is procedural display geometry. Regions are coarse volumes, not anatomical parcellations; deep-structure volumes are schematic.
- Display coordinates are **schematic display units**. They are not millimetres and not MNI or Talairach coordinates. The mean display centre shown in region detail describes the drawn shape only.
- Lobe boundaries, hemisphere wording and structure classes are teaching approximations.
- The functional association between the hippocampus and parietal lobe is explicitly labelled as **not a direct anatomical connection**.
- The atlas consistency audit checks internal consistency of the curated data (unique IDs, valid metadata, mirrored bilateral shapes, in-bounds geometry, valid connection endpoints and path references). It does **not** validate anatomy against a stereotaxic atlas or clinical source.
- NEUROSCAPE must not be used for diagnosis, surgery, stimulation planning or any clinical decision.

## 6. Main-thread synchronous computation

All model runs execute synchronously on the browser main thread. There are no Web Workers.

- Most single runs are small and finish quickly, but multi-seed sweeps, two-parameter grids, long DDM runs and circuit runs can pause the interface while a cell or run executes.
- Parameter Lab caps sweeps at 25 points, replicates at 5, and grids at 25 cells. Grid cancellation stops scheduling further cells but cannot interrupt a cell already executing.
- Step limits guard runaway runs (for example, DDM step caps and the circuit's 20,000-step cap), but the runtime cannot pre-empt a single long run.
- Moving heavy computation to Web Workers is a deliberately unimplemented future direction. No cloud execution exists.

## 7. Browser-local persistence

All user state lives in the browser's `localStorage`:

- per-model run history (`neuroverse.history`, schema 1, 12 per model, 36 total);
- experiments (`neuroverse.experiments`, 24), sweeps (`neuroverse.sweeps`, 24), protocols (`neuroverse.protocols`, 24), circuits (`neuroverse.circuits`, 24), research packages (`neuroverse.research-packages`, 16) and challenge progress (`neuroverse.challenges`);
- theme preference (`neuroverse.preferences`).

Consequences:

- Data are **local to one browser profile on one device**. Clearing site data, changing browser or using a private window removes or isolates it.
- **There is no cloud sync, account, server backup or multi-device access.**
- If storage is full, blocked or over quota, the application keeps working in memory for the current session and shows a persistent warning. Changes may be lost on reload or when the browser closes. Export the affected records to keep them.
- Corrupt or incompatible records are dropped during sanitisation. Stored history from a different model version is not migrated. There is no recovery service.
- Export and import cover saved experiments, sweeps, protocols, circuits, research packages, Signal Lab configuration/CSV and Circuit Builder configuration. Per-lab run history has no built-in export.

## 8. No clinical diagnosis or treatment capability

NEUROVERSE is **not a medical device** and has no clinical function:

- No laboratory accepts patient data, medical images or clinical recordings.
- No output is a diagnosis, prognosis, treatment recommendation, dose, or risk score.
- NEUROPATH, NEUROCHEM and NEUROSCAPE are educational models and must not inform clinical decisions.
- The privacy and terms pages are honest drafts, not legal documents.
- The application does not collect, transmit or sell data. It has no analytics or telemetry.

## 9. No claim of peer-reviewed validation

- NEUROVERSE and its models have **not been peer-reviewed**, clinically validated or benchmarked against external research-grade simulators.
- Unit tests check numerical behaviour against analytical results and internal consistency. They do not prove biological validity.
- The 36 references in the reference registry are curated, verified scientific sources that ground the concepts and model assumptions. They are not claims that this implementation reproduces the referenced studies.
- Experiment reports and research packages state explicitly that they are computational learning artifacts, not peer-reviewed research papers.
- Sensitivity rankings, uncertainty bands and marginal means are descriptive summaries of the sampled runs. They are not causal evidence, biological confidence intervals or formal interaction tests.
- The reproducibility guarantee has a scope: seeded runs repeat with the same configuration on the same runtime. Bit-identical output across browsers, platforms, JavaScript engines or app versions is not promised.

## 10. WebGL and browser compatibility

- **The 3D viewer is optional.** NEUROSCAPE's Three.js / React Three Fiber viewer requires WebGL. When WebGL is unavailable or the lazy chunk fails, NEUROSCAPE shows a complete list-based fallback with the region navigator, structure class, hemisphere wording, connection summary and atlas audit. The 3D view adds spatial context; it is not required to use the explorer.
- **Tested browser coverage is Chromium.** Automated browser tests run in Playwright Chromium on the development server and on the production preview build. Firefox, Safari/WebKit and mobile browsers have not been verified in this release.
- **Real hardware was not tested.** Mobile and tablet layouts were verified at 360, 390, 430, 768 and 1280 px in Chromium and by screenshot inspection at 360 px; physical touch devices, high-DPI screens and real GPU drivers were not tested. Touch rotation of the 3D viewer was not verified.
- **Accessibility testing has limits.** Automated axe-core scans cover WCAG 2.2 A/AA rules across public pages, all laboratories and representative interactive states in light and dark themes, with no exclusions or rule suppressions. Automated scans do not certify screen-reader support. Screen readers, browser zoom beyond default, forced-colours mode, switch access and voice control were not tested manually.
- **Dense content on narrow screens.** On a 360 px viewport, wide data tables scroll horizontally inside labelled, keyboard-focusable regions, and long native `<select>` option labels can be visually truncated inside the control. Both are intentional adaptations for dense content, not page-level overflow. Charts have focusable scroll frames and text alternatives for assistive technology where implemented.
- **2D canvas dependency.** The WAVES spectrogram uses a 2D canvas; in browsers without a usable 2D context, the figure shows a text fallback reporting the computed frame and bin counts rather than a drawn spectrogram.
- **Fonts and assets are local.** Fonts are bundled through Fontsource; the application works offline after the build is loaded. It makes no external network calls at runtime.

## 11. Deliberate non-goals

The following were considered and deliberately not built:

- cloud sync, accounts, leaderboards or a backend;
- AI-generated explanations in NEUROGUIDE (content is curated and deterministic);
- additional models such as a Jansen–Rit cortical column, excitatory–inhibitory LIF circuits or learning in spiking networks;
- cross-model comparison or a shared cross-model metric in DISCOVERY;
- clinical EEG, patient data, disease models or diagnostic features;
- a full connectome, scan viewer or surgical planning interface;
- PDF generation in the browser (reports use print styles and the browser print dialog);
- Web Workers and background execution.

These limits are not hidden in a corner. Each laboratory's scientific notes, each experiment report, each research package and each NEUROGUIDE model guide repeat the limitations that apply to the result on screen.
