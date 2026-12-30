# NEUROVERSE — Screenshot Guide

All screenshots in `screenshots/` are genuine captures of the NEUROVERSE production build. They were taken with Playwright (Chromium) against the production preview server (`npm run build` then `npm run preview`) at a **1440 × 1000** viewport, browser zoom 100 %, in the **light theme**, using real application controls and real model runs. No mockups, placeholder charts, developer tools, debug overlays, personal information or credentials appear in any image.

The screenshot collection uses consistent demonstration titles ("Cortical drive and LIF firing rate", "Cortical drive and the basal ganglia loop") and default or explicitly entered model parameters. All metrics, plots and tables are actual outputs computed by the models during capture. Every one of the 16 screenshots was opened and visually inspected for correct state, clipping, overlap, rendered charts and legibility; five images (08, 11, 12, 13, 15 in the repository capture pass) were recaptured at a better scroll position and then re-inspected. The 360 px responsive screenshots used for the responsive quality check are not part of this gallery.

The architecture diagram in `assets/architecture-diagram.png` is a layout-rendered figure built from the documented architecture; it is not an application screenshot.

## Index

| # | File | Laboratory / feature | What is visible | Capability demonstrated |
|---|---|---|---|---|
| 01 | `screenshots/01-landing-page.png` | Landing page | The NEUROVERSE identity, tagline "The Science of Intelligence, Explored.", introduction, calls to action ("Explore the Laboratories", "Discover the Science"), and the interactive neural-field centrepiece with feature markers for STDP, Hopfield memory and drift diffusion. | Product identity and presentation; browser-local, no-account positioning. |
| 02 | `screenshots/02-neurogenesis.png` | NEUROGENESIS | The LIF workspace after **Run**: the computed membrane-potential trace with threshold crossings, the parameter panel (current protocol, amplitude, onset and duration, membrane and threshold values), and the injected-current and spike-activity figures below. | Interactive neuron simulation with real LIF integration, computed plots and editable parameters. |
| 03 | `screenshots/03-memora-stdp.png` | MEMORA — STDP | The pair-rule learning window with potentiation and depression branches, the live single-pair readout (Δt = +10 ms, Δw = +0.0303, weight after 0.5303, "Potentiation"), the STDP parameter panel, and the "Protocol recorded" status after running the all-to-all protocol. | Synaptic plasticity and timing-dependent learning, shown as a live rule before and after a recorded protocol run. |
| 04 | `screenshots/04-memora-hopfield.png` | MEMORA — Hopfield | The associative-memory workspace after retrieval: target pattern, corrupted cue (20 % bit flips, p = 0.2, seed 1) and retrieved pattern grids, plus the network controls (grid size, stored patterns, flip probability, noise seed). | Associative memory, seeded cue corruption and pattern recall in a Hopfield network. |
| 05 | `screenshots/05-neurosynth.png` | NEUROSYNTH | The artificial feedforward network workspace after training the default 2–4–1 tanh XOR network: the computed training-loss curve over 800 epochs, metric cards and the section switcher for artificial, spiking and rate-versus-timing views. | Artificial and biological neural network comparison, beginning with a real trained feedforward network and its learning curve. |
| 06 | `screenshots/06-cognition.png` | COGNITION | The drift diffusion workspace after a multi-trial run: the evidence-trajectory figure with decision bounds, and the parameter panel (drift rate, noise, boundary separation, starting point, non-decision time, trials, timestep, duration, seed). | Evidence accumulation and decision-making with a seeded Euler–Maruyama diffusion model. |
| 07 | `screenshots/07-neuropath.png` | NEUROPATH | The reduced basal ganglia workspace after **Run simulation**: the population-activity plot with seven population traces and legend, the preset buttons, the parameter panel (cortical input, direct/indirect gain, STN drive, effective dopamine modulation, timestep, duration) and the start of the results section. | Basal ganglia circuit activity from a real 7-population, 11-connection rate model. |
| 08 | `screenshots/08-neuroscape.png` | NEUROSCAPE | The 3D schematic brain rendered with WebGL, the hippocampus selected and highlighted with connected structures, viewer controls (zoom, reset view), the schematic caveat, the region navigator with Hippocampus selected, and the guided-exploration path buttons. | Interactive 3D brain anatomy and connectivity exploration, with schematic-coordinate transparency. |
| 09 | `screenshots/09-waves.png` | WAVES | The synthetic-signal workspace after **Run**: the time-domain plot of the generated 6 / 10 / 25 Hz mixture, the amplitude spectrum with detected peaks, and the parameter panel (components, sample rate, duration, window, filter, noise level and seed). | Neural signal generation and spectral analysis with FFT-based peaks, bands and windows. |
| 10 | `screenshots/10-neurochem.png` | NEUROCHEM | The release–clearance–occupancy workspace after **Run simulation**: release, concentration and receptor-occupancy panels over time with pulse guides, presets (Baseline, Brief high release, Slow clearance, Fast clearance, Lower receptor affinity) and the parameter panel. | Neurotransmitter dynamics with exact exponential integration and receptor-occupancy readout. |
| 11 | `screenshots/11-discovery.png` | DISCOVERY | The Experiment Studio results section for "Cortical drive and LIF firing rate": computed summary metrics (spike count 22, firing rate 44 Hz), membrane-potential and injected-current figures, the engine-output label and the "Saved to library" status. | Experiment configuration and execution through DISCOVERY's typed adapters over the real LIF engine. |
| 12 | `screenshots/12-parameter-lab.png` | Parameter Lab (DISCOVERY) | The 1-D sweep results for the Hopfield cue-flip-probability sweep with three points and three seeded replicates: summary figures, a response chart with labelled 95 % t-interval uncertainty bands, and a second sensitivity chart. | Parameter sweeps and sensitivity with multi-seed replicates and uncertainty bands. |
| 13 | `screenshots/13-signal-lab.png` | Signal Lab (WAVES) | The multichannel analysis results for four synthetic channels labelled as synthetic proxies: the analysis summary, plot-visibility controls, window/display controls and the multichannel waveform figure. | Multichannel signal analysis with channel metadata, seeded synthetic data and computed summaries. |
| 14 | `screenshots/14-circuit-builder.png` | Circuit Builder (NEUROPATH) | The editable circuit graph for "Cortical drive and the basal ganglia loop" with seven populations and signed connections, the selected Cortex population inspector (τ, input, initial activity, bounds), preset buttons and the run controls. | Interactive circuit construction with a selectable graph, validated edits and a real rate-network engine. |
| 15 | `screenshots/15-research-packages.png` | Research Packages (DISCOVERY) | The package inspector for "Cortical drive and LIF firing rate": provenance badge "Original stored results", package ID, subject and model metadata, configuration hash, research question and hypothesis, stored summary and package actions (explicit recompute, download JSON, download Markdown). | Reproducible research management with provenance, hashing and portable packages. |
| 16 | `screenshots/16-neuroguide.png` | NEUROGUIDE | The Scientific Companion with the Hopfield model guide selected: the model-guide index and search, the guide's Concept, Mathematical formulation and variables, and Model assumptions sections, with equations and caveats. | Scientific explanations and documentation grounded in real model metadata and verified references. |

## Architecture diagram

| File | What is visible | Purpose |
|---|---|---|
| `assets/architecture-diagram.png` | A 3200 × 2200 scientific-editorial diagram of the four separated layers (application and UI, scientific engine, research and curated content, visualization), the ten registered models, the two-way data flow, and side panels for local persistence, lazy 3D, grounding rules and the browser platform. | A one-page, accurate overview of the architecture for reviewers. It is rendered from the documented architecture, not captured from the application. |

## Themes and viewports

- The gallery uses the light theme for visual consistency. NEUROVERSE also ships a separately designed dark theme; both themes were checked during the final audit.
- All gallery images are 1440 × 1000 PNG viewport captures. Where a workspace is longer than the viewport, the capture is scrolled to the section that best demonstrates the stated capability, so some pages show a section further down rather than the page header.
- The 360 px responsive audit (Research Packages, Parameter Lab, Signal Lab, Circuit Builder and NEUROSCAPE in light and dark) was captured separately and inspected during the final quality check. It is documented in the repository verification notes and is not duplicated here.

## Reproducing the screenshots

1. Build and serve the production bundle:
   ```bash
   npm install
   npm run build
   npm run preview -- --host 127.0.0.1 --port 4173
   ```
2. Open `http://127.0.0.1:4173` in Chromium at a 1440 × 1000 viewport with the light theme.
3. Use the states described in the index above: run each laboratory with its default settings (Hippocampus selected in NEUROSCAPE; the 3-point, 3-replicate Hopfield cue-flip-probability sweep with three points for Parameter Lab; four channels in Signal Lab; the basal ganglia preset with the Cortex population selected and the circuit named in Circuit Builder; one saved LIF experiment packaged in Research Packages; the Hopfield guide selected in NEUROGUIDE).
4. The images in this folder were captured from the built production bundle in a clean browser profile with no console errors.
