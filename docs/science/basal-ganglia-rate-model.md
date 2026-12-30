# Reduced basal ganglia rate model (NEUROPATH)

Model ID: `neuropath-basal-ganglia` · version `1.0.0` · experiment `neuropath-n01-basal-ganglia` · workspace `/labs/neuropath` · laboratory NEUROPATH · implementation `src/engine/networks/basal-ganglia/`.

> Educational reduced circuit model. It is **not** a model of Parkinson's disease, does not reproduce any patient's physiology, and must not be used for diagnosis, prognosis, treatment, or any clinical decision.

## 1. Purpose

NEUROPATH shows how a small, deterministic firing-rate circuit of the basal ganglia–thalamocortical loop responds to cortical drive, pathway gains, subthalamic drive, and one effective dopamine-modulation parameter. The classic direct, indirect, and hyperdirect pathway framework (Albin et al., 1989; DeLong, 1990; Gerfen & Surmeier, 2011) is compressed into seven lumped populations so that every weight, parameter, and trajectory can be read and reproduced in the browser.

The goal is mechanistic literacy about this reduced circuit: which connection is excitatory or inhibitory, how gain changes propagate around the loop, and why a rate model cannot speak to oscillations, spiking, or clinical states.

## 2. Formulation and representation

Seven populations: cortex (Ctx), direct striatum (D1), indirect striatum (D2), external globus pallidus (GPe), subthalamic nucleus (STN), output nuclei GPi/SNr, and thalamus (Thal). Each population has a normalised activity \\(r_i(t) \\ge 0\\) in arbitrary units.

\\[
\\tau_i \\frac{dr_i}{dt} = -r_i + \\varphi\\!\\left(\\sum_j w_{ij} r_j + I_i\\right), \\qquad \\varphi(x) = \\max(0, x)
\\]

Discrete update (explicit Euler, applied synchronously from the previous state):

\\[
r_i \\leftarrow r_i + \\frac{\\Delta t}{\\tau_i}\\left(\\varphi(\\text{net}_i) - r_i\\right)
\\]

\net input\\(\\text{net}_i = I_i + \\sum_j w_{ij} r_j\\), where \\(w_{ij}\\) is the weight from presynaptic population \\(j\\) to postsynaptic population \\(i\\) (positive = excitatory, negative = inhibitory).

### Connections (11)

| ID | From → To | Sign | Base weight \\(w\\) | Scaling with parameters |
|---|---|---|---|---|
| `cortex-to-direct` | Cortex → direct striatum | excitatory | +0.70 | \\(\\times\\,g_{D1} \\cdot d\\) |
| `cortex-to-indirect` | Cortex → indirect striatum | excitatory | +0.70 | \\(\\times\\,g_{D2} \\cdot (1.5 - 0.5d)\\) |
| `cortex-to-stn` | Cortex → STN | excitatory | +0.60 | \\(\\times\\,g_{STN}\\) |
| `direct-to-output` | Direct striatum → GPi/SNr | inhibitory | −1.00 | fixed |
| `indirect-to-gpe` | Indirect striatum → GPe | inhibitory | −0.80 | fixed |
| `gpe-to-indirect` | GPe → indirect striatum | inhibitory | −0.40 | fixed |
| `gpe-to-stn` | GPe → STN | inhibitory | −0.50 | fixed |
| `stn-to-gpe` | STN → GPe | excitatory | +0.80 | fixed |
| `stn-to-output` | STN → GPi/SNr | excitatory | +1.40 | fixed |
| `output-to-thalamus` | GPi/SNr → thalamus | inhibitory | −0.80 | fixed |
| `thalamus-to-cortex` | Thalamus → cortex | excitatory | +0.50 | fixed |

Dopamine enters only through two pathway factors, \\(d\\) (D1-like, multiplying cortical drive to the direct pathway) and \\(1.5 - 0.5d\\) (D2-like, multiplying cortical drive to the indirect pathway). This is one effective modulation parameter, not a dopamine concentration and not a receptor model.

### External inputs

| Population | External input \\(I_i\\) |
|---|---|
| Cortex | \\(u\\) (cortical input) |
| Thalamus | 1.0 (tonic) |
| GPi/SNr | 0.3 (tonic) |
| GPe | 0.3 (tonic) |
| STN | \\(0.2 \\cdot g_{STN}\\) |
| Direct striatum | 0 |
| Indirect striatum | 0 |

### Time constants \\(\\tau_i\\) (ms)

Cortex 10, direct striatum 15, indirect striatum 15, GPe 20, STN 10, GPi/SNr 15, thalamus 10.

## 3. Parameters and units

| Parameter | Symbol | Unit | Range | Meaning |
|---|---|---|---|---|
| Cortical input | \\(u\\) | a.u. | 0–2 | Normalised excitatory drive to cortex |
| Direct-pathway gain | \\(g_{D1}\\) | × (dimensionless) | 0–2 | Multiplier on cortex → direct weight |
| Indirect-pathway gain | \\(g_{D2}\\) | × (dimensionless) | 0–2 | Multiplier on cortex → indirect weight |
| STN drive | \\(g_{STN}\\) | × (dimensionless) | 0–2 | Multiplier on cortex → STN weight and tonic STN input |
| Effective dopamine modulation | \\(d\\) | a.u. | 0–1.5 | Scales D1-like (\\(d\\)) and D2-like (\\(1.5-0.5d\\)) cortical drive |
| Timestep | \\(\\Delta t\\) | ms | 0.25–2 | Explicit Euler step; duration / Δt must be an integer |
| Duration | \\(T\\) | ms | 100–5000 | Simulated time from \\(t = 0\\) |
| Step limit | — | steps | ≤ 20,000 | Enforced by validation (\\(T/\\Delta t \\le 20{,}000\\); the range bounds reach exactly 20,000 at Δt = 0.25 ms, T = 5000 ms) |

Units: time in ms, activities \\(r_i\\) and inputs \\(I_i\\) in normalised arbitrary units (a.u.), weights in a.u. per a.u. of presynaptic activity. Parameters are dimensionless multipliers or model units; none is a measured physiological quantity.

## 4. Defaults and presets

Defaults: \\(u = 1\\), \\(g_{D1} = 1\\), \\(g_{D2} = 1\\), \\(g_{STN} = 1\\), \\(d = 1\\), \\(\\Delta t = 1\\) ms, duration 1000 ms (1000 Euler steps), initial state \\(r_i(0) = 0\\).

| Preset ID | Label | Change from defaults |
|---|---|---|
| `baseline` | Baseline | Defaults (all 1) |
| `reduced-dopamine` | Reduced dopamine modulation | \\(d = 0.35\\) |
| `stronger-direct` | Stronger direct-pathway drive | \\(g_{D1} = 1.6\\) |
| `weaker-direct` | Weaker direct-pathway drive | \\(g_{D1} = 0.5\\) |
| `stronger-indirect` | Stronger indirect-pathway drive | \\(g_{D2} = 1.6\\) |

The "reduced dopamine modulation" preset is a manipulation of this circuit's effective parameter. It is not a disease state and is not a model of Parkinson's disease.

## 5. Numerical and visualization method

- **Integration:** explicit (forward) Euler with fixed step \\(\\Delta t\\). Because \\(\\Delta t / \\tau_i \\le 2/10 = 0.2\\) over the supported ranges, the update factor \\(1 - \\Delta t/\\tau_i\\) is nonnegative; together with \\(\\varphi \\ge 0\\) and the clamping at zero this keeps activities finite and nonnegative. Euler is first-order accurate: halving \\(\\Delta t\\) reduces the discretisation error of transients, and the model has no adaptive step or implicit solver.
- **Sampling:** samples are recorded at \\(t = 0, \\Delta t, 2\\Delta t, \\dots, T\\); \\(T/\\Delta t\\) must be an integer. Overall runtime is O(steps × connections).
- **Fig. P-01 (population activity):** seven line series \\(r_i(t)\\) over time; the selected population is drawn at full weight, the others dimmed. Legend buttons select the highlighted population; axes are time (ms) and activity (a.u.).
- **Fig. P-02 (effective connectivity):** directed graph of the seven populations. Each edge shows the effective weight \\(w_{ij}\\) computed from the run's parameters: jade positive (excitatory, +) and orange negative (inhibitory, −); line weight scales with |w|; incident edges of the selected population are highlighted.
- **Fig. P-03 (selected population):** single-population time course with peak marker, dashed time average over all samples including \\(t = 0\\), and final/mean/peak/time-of-peak tiles.
- **Results:** summary metrics and a table of final, mean, and peak activity for all seven populations, taken from the displayed run. Changing any control marks the displayed result **outdated** (dimmed, labelled "Previous simulation") until Run is pressed again.
- **Nothing is precomputed:** before Run, the workspace shows an empty state; no placeholder curve is drawn.

## 6. Initialization and reproducibility

- Initial condition: \\(r_i(0) = 0\\) for all seven populations (`restingActivity: 0`).
- Randomness: none. The model is deterministic; the seed field is 0 and is stored for schema uniformity only (`randomness: 'deterministic'`).
- Every Run creates a reproducibility record (schema v1) containing the experiment and model IDs, model version, app version, all five parameters, initial condition, seed, randomness mode, settings (\\(\\Delta t\\), duration, unit), the compact summary (parameter values, \\(\\Delta t\\), duration, step count, and final/mean/peak activity arrays in population order), references, limitations, and timestamp. The record is stored in local history (`localStorage['neuroverse.history']`, 12 entries per model, 36 total).
- **Reopen** recomputes the run from the stored record and compares the recomputed summary with the stored summary; a match is reported ("Reopened · matches record"). Records that fail validation or whose parameters, settings, initial condition, randomness, seed, or summary are inconsistent are dropped on load.
- **Compare** places two runs of this model side by side: seven final-activity metrics and a table of differing parameters and settings.

## 7. Validation rules

Model parameters (all required to be finite):

- \\(u \\in [0, 2]\\), \\(g_{D1} \\in [0, 2]\\), \\(g_{D2} \\in [0, 2]\\), \\(g_{STN} \\in [0, 2]\\), \\(d \\in [0, 1.5]\\).

Settings:

- unit must be `ms`; \\(\\Delta t \\in [0.25, 2]\\) ms; duration \\(\\in [100, 5000]\\) ms; duration / Δt must be an integer number of steps (within 1e-9); steps ≤ 20,000.
- `runBasalGangliaSimulation` throws `Invalid NEUROPATH configuration` for any invalid configuration. The workspace disables **Run simulation** and shows field errors while invalid.

History codec guards (on load): laboratory must be `neuropath`, model ID `neuropath-basal-ganglia` (the recorded model version must be a non-empty string; the current version is 1.0.0 and is not pinned on load), experiment `neuropath-n01-basal-ganglia`, randomness `deterministic`, seed 0, initial condition \\(\\{restingActivity: 0\\}\\), parameters in range, settings valid, summary consistent with parameters/settings (step count = duration / Δt, seven finite nonnegative arrays with mean ≤ peak and final ≤ peak, within the maximum of the stored series) and with the record output.

## 8. Expected qualitative behaviour

These are consequences of the equations for this reduced circuit, not claims about patients or the brain. Verified values are from deterministic Euler runs (\\(\\Delta t = 1\\) ms, 3000 ms; the 1000 ms default run is already at the same settled state to three decimals).

- **Baseline (\\(d = 1\\)):** settled activities ≈ cortex 1.288, direct striatum 0.902, indirect striatum 0.770, GPe 0.330, STN 0.808, GPi/SNr 0.529, thalamus 0.577. All seven populations are active and the derivatives are close to zero (fixed point).
- **Reduced dopamine modulation (\\(d = 0.35\\)):** weaker cortical drive to direct striatum (×0.35), stronger drive to indirect striatum (×1.325). Direct falls, indirect rises, GPe falls, GPi/SNr output rises (≈ 1.094), thalamus falls (≈ 0.125), and cortex falls.
- **Stronger direct pathway (\\(g_{D1} = 1.6\\)):** direct striatum rises, GPi/SNr output falls to 0 (silent output), thalamus rises to its drive-limited ceiling (≈ 1.0), cortex rises.
- **Weaker direct pathway (\\(g_{D1} = 0.5\\)):** direct striatum falls, GPi/SNr output rises (≈ 0.900), thalamus falls (≈ 0.280).
- **Stronger indirect pathway (\\(g_{D2} = 1.6\\)):** indirect striatum rises, GPe falls to 0, STN rises, GPi/SNr output rises (≈ 0.748), thalamus falls (≈ 0.402).
- **Higher STN drive (\\(g_{STN} = 1.6\\)):** STN rises, GPi/SNr output rises, thalamus falls.
- **Combined manipulation (d = 0.35 with gSTN = 1.6):** a valid custom configuration obtained by applying the reduced-dopamine preset and then raising STN drive to 1.6. GPi/SNr output settles at ≈ 1.470 and thalamus at 0; the shared-history label reads "GPi 1.47". The reduced-dopamine preset alone gives ≈ 1.094 and the label "GPi 1.09". Both values come from the same model at different valid settings.
- **Dopamine direction:** within this model, raising \\(d\\) from 0.35 to 1.4 lowers GPi/SNr output and raises thalamus relative to baseline.
- **Higher cortical input \\(u\\):** cortex, direct striatum, and indirect striatum all rise; the net change in GPi/SNr output depends on how gains and modulation combine.
- **Timestep:** a smaller \\(\\Delta t\\) converges toward the continuous-time trajectory; at \\(\\Delta t = 2\\) ms the transient error is larger but the settled state is close to the \\(\\Delta t = 0.25\\) ms result.

## 8.1 Circuit Builder (Phase 2)

The default NEUROPATH workspace and model contract are unchanged. A separate constrained **Circuit Builder** (opened from the NEUROPATH workspace) edits general deterministic rate networks using the same equation and explicit-Euler update:

`r_i ← r_i + (Δt / τ_i) · (max(0, Σ_j w_ij r_j + I_i) − r_i)`

Each connection stores a positive weight magnitude and an excitatory (+w) or inhibitory (−w) sign. Activity is clamped at zero after each step.

- **Presets:** the basal ganglia baseline preset (7 populations, 11 connections) reproduces `runBasalGangliaSimulation` exactly at baseline parameters; two smaller educational presets are the cortico-thalamic relay loop (4 populations, 5 connections) and the reciprocal cortex–thalamus loop (2 populations, 2 connections). Applying a preset replaces the graph, adds an undo step, and never runs the engine.
- **Limits and validation:** at most 10 populations and 24 connections; supported population types only; unique IDs and names; distinct endpoints; no duplicate directed connections or self-connections; weight magnitude 0.05–2; time constant 5–50 ms; external input 0–2 a.u.; initial activity 0–2 a.u.; allowed Δt and duration values with at most 20,000 steps. Every add, edit, removal, or import is validated before it is applied; an invalid proposal is rejected with a visible reason and the circuit stays unchanged. The engine never receives an invalid circuit.
- **Editor:** selectable SVG graph (keyboard focusable nodes and edges with ARIA labels), inspector for the selected population or connection, add/remove forms, undo/redo, reset, run with actual activity plot and population results table (final, mean, peak in a.u.), effective signed weights, and outdated marking after edits. Runs are deterministic (seed 0, no randomness) and never write per-lab history.
- **Storage and transfer:** circuit records (configuration, settings, description, compact results, provenance) are saved to `localStorage['neuroverse.circuits']` (schema 1, up to 24) and reopened without execution; delete asks for confirmation. JSON export uses a versioned circuit record envelope and import validates as data only. Research packages from the builder capture the configuration, settings, hash, compact activity series, provenance, methods, limitations, and report; package creation explicitly runs the integrator once.
- **Scope:** educational rate network only. It is not fitted physiology, not a model of Parkinson's disease, and not a clinical or predictive tool. General circuits do not carry the fixed model's parameter-dependent weights; the baseline preset matches them only at baseline parameter values.

## 9. Verification tests

Unit tests (`tests/unit/basal-ganglia.test.ts`, 12 tests):

1. Topology: seven unique population IDs, eleven unique connections, valid endpoints, no self-loops, excitatory weights positive, inhibitory weights negative, every population involved.
2. Sign preservation: no connection reverses sign across parameter corners (including zero gains).
3. Formulas: `dopamineFactors`, effective weights, external inputs; baseline effective weights equal base weights.
4. Hand-computed Euler steps from \\(r(0) = 0\\) (first step: cortex 0.1, GPe 0.015, STN 0.02, output 0.02, thalamus 0.1; second step cortex 0.195, direct 0.07/15, output 0.0405333…) and agreement with `basalGangliaDerivatives`.
5. Time grid: 2001 samples for 1000 ms at Δt 0.5, first sample 0, last sample equals final state, summary arrays length 7 with peak ≥ mean and peak ≥ final.
6. Determinism and pure `SimulationModel` contract (`initialize`, `step`, `getResults`; invalid Δt throws).
7. Finite, nonnegative, bounded activity across all presets, parameter extremes, Δt 0.25/0.5/1/2 ms, and durations up to 5000 ms (20,000 steps).
8. Parameter corners: all 32 min/max corners of the supported parameter box (u, gD1, gD2, gSTN each 0 or 2; d 0 or 1.5) at Δt = 2 ms over 5000 ms stay finite, nonnegative, and below 10 a.u. (measured maximum ≈ 5.25 a.u.).
9. Fixed point at baseline (|dr/dt| < 1e-3 at 3000 ms) and timestep convergence (Δt 0.5 vs 0.25 differ by < 0.02 in L1; Δt 2 error larger but < 0.4).
10. Qualitative differences for every preset, STN drive, dopamine direction, and cortical-input direction listed in section 8.
11. Validation: parameter ranges, non-finite values, unit, timestep, duration, non-integer step counts, boundary acceptance (including 5000 ms at 0.25 ms), and thrown errors.
12. Presets validate, metadata (IDs, version, parameter specs, references, limitations) is complete, and every cited reference resolves in the reference registry.

Circuit builder unit tests (`tests/unit/circuit-builder.test.ts`, 9 tests) cover the general rate equation, basal ganglia baseline equivalence, presets, edit and validation rules (IDs, endpoints, ranges, sign/weight, types, maximum counts), undo/redo history helpers, JSON serialization/import validation, circuit library sanitization, and research-package content. Integration tests (`tests/integration/circuit-builder.test.tsx`) cover opening the builder, editing, undo/redo, rejected edits, presets, reset, running, outdated marking, save/reopen/delete, import rejection, research-package creation, and returning to the workspace. Integration tests (`tests/integration/neuropath-workspace.test.tsx`, 5 tests) cover the empty state, baseline run and plots, legend/circuit selection, outdated marking, presets, custom configurations, reopening, comparison, validation, and exact stored history records. History codec tests (`tests/unit/history-m4.test.ts`) cover round-trip, recomputation match, tamper rejection, the 12-per-model cap, and the history-label check for the reduced-dopamine preset (`GPi 1.09`) versus the combined d = 0.35 / gSTN = 1.6 run (`GPi 1.47`). End-to-end coverage is in `tests/e2e/smoke.spec.ts` (tests 12, 13, mobile, and responsive matrices).

## 10. References

- `albin-1989` — Albin, R. L., Young, A. B., & Penney, J. B. (1989). The functional anatomy of basal ganglia disorders. *Trends in Neurosciences*, 12(10), 366–375. doi:10.1016/0166-2236(89)90074-X.
- `delong-1990` — DeLong, M. R. (1990). Primate models of movement disorders of basal ganglia origin. *Trends in Neurosciences*, 13(7), 281–285. doi:10.1016/0166-2236(90)90110-V.
- `gerfen-surmeier-2011` — Gerfen, C. R., & Surmeier, D. J. (2011). Modulation of striatal projection systems by dopamine. *Annual Review of Neuroscience*, 34, 441–466. doi:10.1146/annurev-neuro-061010-113641.
- `kandel-2021` — Kandel, E. R., Koester, J. D., Mack, S. H., & Siegelbaum, S. A. (2021). *Principles of Neural Science* (6th ed.). McGraw Hill.
- `purves-neuroscience` — Purves, D., Augustine, G. J., Fitzpatrick, D., Hall, W. C., LaMantia, A.-S., Mooney, R. D., Platt, M. L., & White, L. E. (2018). *Neuroscience* (6th ed.). Oxford University Press (Sinauer Associates). ISBN 978-1-60535-380-7.

All five are attached to the model, shown in the workspace, stored in every record, and validated by the reference registry tests.

## 11. Assumptions

- Populations are lumped: each represents many neurons with one average firing rate; there is no spiking, synchrony, or spatial structure.
- Rate dynamics are first-order and linear after a rectifying threshold; there is no saturation, adaptation, or short-term plasticity.
- Connectivity is hard-wired and sign-fixed; the direct/indirect/hyperdirect framework is simplified (e.g. GPe–STN and GPe–indirect feedback are included as fixed weights; the indirect pathway is compressed into three connections).
- Dopamine acts through one effective parameter scaling cortical drive to D1-like and D2-like populations in opposite directions. Real dopamine signalling depends on receptor subtype, cell type, phasic versus tonic release, and plasticity; none of that is represented.
- Time constants and external drives are fixed display/model constants, not fitted to data.
- The model's output is fully determined by its five parameters, two settings, and zero initial state.

## 12. Limitations

- **Not a clinical or disease model.** It is not a model of Parkinson's disease, Huntington's disease, or any other condition; it has no clinical or predictive validity and must not be used for diagnosis, prognosis, treatment, or care decisions.
- **No oscillations or spiking.** It cannot represent beta-band oscillations, burst firing, or stimulation effects; the "rhythmic loop" experiment is a later planned milestone.
- **Circuit Builder scope (Phase 2).** The general editor is a deterministic first-order rate network with at most 10 populations and 24 connections, fixed model weights that do not vary with dopamine or other parameters, and synchronous explicit Euler steps. It is a teaching tool for connectivity and parameter effects, not a data-fitting or clinical tool. Saved circuits and packages are local data; the fixed NEUROPATH history, presets, and model record are not modified by builder activity.
- **No plasticity or learning.** Weights do not change within a run.
- **No anatomy or patient data.** Populations are abstract units without spatial or physiological calibration.
- **Explicit Euler only.** First-order error; short runs include the transient from \\(r(0) = 0\\); large \\(\\Delta t\\) visibly shifts transient timing.
- **Interpretation of \\(d\\) and gating.** "Reduced dopamine modulation" is a manipulation inside this model, not a description of a dopamine-depleted brain; qualifiers in the workspace repeat this caution.
- **Parameter ranges are design choices**, keeping \\(\\Delta t / \\tau_i \\le 0.2\\) and weights moderate, not fitted bounds.
