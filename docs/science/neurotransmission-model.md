# Release–clearance–receptor occupancy model (NEUROCHEM)

Model ID: `neurochem-release-occupancy` · version `1.0.0` · experiment `neurochem-n01-release-occupancy` · workspace `/labs/neurochem` · laboratory NEUROCHEM · implementation `src/engine/synapses/neurochem/`.

> Simplified educational model. All concentrations and constants use arbitrary model units (a.u.), not measured concentrations. It does not describe any specific drug, therapy, or clinical condition, and it does not provide medical advice.

## 1. Purpose

NEUROCHEM illustrates three linked ideas about chemical synaptic transmission in the simplest quantitative form that still shows the essential behaviour:

1. **Release** — a brief pulse of transmitter enters the extracellular space.
2. **Clearance** — concentration decays at a first-order rate when release stops.
3. **Receptor occupancy** — at equilibrium, fractional occupancy depends monotonically on concentration and on the dissociation constant \\(K_d\\), and equals 0.5 exactly when \\(C = K_d\\).

The same equations are used for every neurotransmitter. The six educational neurotransmitter profiles (dopamine, serotonin, acetylcholine, GABA, glutamate, norepinephrine) and the ionotropic-versus-metabotropic comparison are separate teaching content; they are not parameter sets for this model.

## 2. Formulation

Model variables: extracellular transmitter concentration \\(C(t)\\) in a.u. and fractional receptor occupancy \\(\\theta(t) \\in [0, 1)\\).

\\[
\\frac{dC}{dt} = R(t) - k_c\\,C, \\qquad C(0) = 0
\\]

\\[
R(t) = \\begin{cases} R, & t \\in [t_{on},\\; t_{on} + T_p) \\\\ 0, & \\text{otherwise} \\end{cases}
\\]

\\[
\\theta(t) = \\frac{C(t)}{K_d + C(t)}
\\]

- The release pulse is **half-open**: on for \\(t_{on} \\le t < t_{on} + T_p\\), off from \\(t_{on} + T_p\\). A pulse of zero duration is not allowed (minimum 5 ms); \\(R = 0\\) is allowed and gives identically zero concentration and occupancy.
- \\(k_c\\) is a first-order clearance rate constant (unit 1/s); its time constant is \\(1/k_c\\) seconds (\\(1000/k_c\\) ms).
- \\(K_d\\) is an equilibrium dissociation constant in a.u. Lower \\(K_d\\) means higher affinity. Occupancy is the single-site Langmuir / Hill (\\(n = 1\\)) equilibrium binding fraction. It does not depend on time history, only on the current concentration.
- Continuous release solution for a constant rate \\(R\\) over an interval of length \\(\\Delta\\) (seconds):
  \\[
  C(t + \\Delta) = C(t)\\,e^{-k_c \\Delta} + \\frac{R}{k_c}\\left(1 - e^{-k_c \\Delta}\\right), \\qquad R(t)=R
  \\]
  and for \\(R(t) = 0\\): \\(C(t+\\Delta) = C(t)\\,e^{-k_c \\Delta}\\).

Closed-form peak for a pulse that starts at zero concentration: \\(C_{peak} = \\frac{R}{k_c}(1 - e^{-k_c T_p})\\) (in seconds for \\(T_p\\)) at time \\(t_{on} + T_p\\) if the pulse duration in samples allows; after the pulse, \\(C(t) = C_{peak} e^{-k_c (t - (t_{on}+T_p))}\\). If \\(T_p\\) is long relative to \\(1/k_c\\), the concentration approaches the steady level \\(R/k_c\\) during the pulse.

## 3. Parameters and units

| Parameter | Symbol | Unit | Range | Default | Meaning |
|---|---|---|---|---|---|
| Release magnitude | \\(R\\) | a.u./s | 0–10 | 2 | Constant release rate while the pulse is on |
| Release start | \\(t_{on}\\) | ms | ≥ 0 | 100 | Pulse onset; must satisfy \\(t_{on} + T_p \\le \\) duration |
| Release duration | \\(T_p\\) | ms | 5–500 | 50 | Pulse width |
| Clearance rate | \\(k_c\\) | 1/s | 0.1–20 | 2 | First-order clearance rate constant; time constant \\(1/k_c\\) s |
| Receptor \\(K_d\\) | \\(K_d\\) | a.u. | 0.05–5 | 0.5 | Dissociation constant for equilibrium occupancy (lower = higher affinity) |
| Time resolution | \\(\\Delta t\\) | ms | 0.1–2 | 1 | Output sampling step; integration is exact per step |
| Duration | \\(T\\) | ms | 100–5000 | 2000 | Total simulated time |
| Step limit | — | steps | ≤ 25,000 | 2000 | \\(T/\\Delta t\\) must be an integer; \\(T/\\Delta t \\le 25{,}000\\) |

Time and pulse timings are in ms; concentration \\(C\\), \\(K_d\\), and the integrated release \\(R \\cdot T_p\\) use arbitrary model units (a.u.); occupancy \\(\\theta\\) is dimensionless. The integrated release \\(R\\,T_p/1000\\) shown in the workspace is in a.u. (sum of release over the pulse). Ranges are design choices to keep the model numerically well behaved and readable; none is a measured physiological value.

Derived read-outs:

- **Peak concentration** \\(C_{max}\\): maximum over the stored samples; **time to peak**: first sample index where \\(C_{max}\\) occurs (resolved to the sampling grid).
- **Peak occupancy** \\(\\theta_{max} = C_{max} / (K_d + C_{max})\\).
- **Half-recovery**: first sample after the peak with \\(C \\le 0.5\\,C_{max}\\), in ms; `null` ("not reached", shown as "—") if it never happens within the simulated duration or if the peak is zero.
- **Final concentration and occupancy**: values at \\(t = T\\).

## 4. Defaults and presets

Defaults: \\(R = 2\\) a.u./s, \\(t_{on} = 100\\) ms, \\(T_p = 50\\) ms, \\(k_c = 2\\) /s, \\(K_d = 0.5\\) a.u., \\(\\Delta t = 1\\) ms, duration 2000 ms (2000 steps), \\(C(0) = 0\\).

| Preset ID | Label | Change from defaults |
|---|---|---|
| `baseline` | Baseline | Defaults |
| `brief-pulse` | Brief high release | \\(R = 4\\) a.u./s, \\(T_p = 20\\) ms |
| `slow-clearance` | Slow clearance | \\(k_c = 0.6\\) /s |
| `fast-clearance` | Fast clearance | \\(k_c = 6\\) /s |
| `lower-affinity` | Lower receptor affinity | \\(K_d = 2\\) a.u. |

Baseline expected values (analytic and reproduced by the engine): peak concentration 0.0951626 a.u. at 150 ms; peak occupancy 0.15989 (15.99%); half-recovery 497 ms; final concentration at 2000 ms 0.00235275 a.u. (final occupancy 0.47%).

## 5. Numerical and visualization method

- **Exact exponential step:** each step or partial interval of length \\(\\Delta\\) (ms) uses the closed-form update above. Because \\(e^{-k_c \\Delta}\\) is computed directly, concentration values at shared sample times do not depend on \\(\\Delta t\\).
- **Pulse-edge splitting:** intervals that contain a pulse boundary are split at the boundary, so the pulse start and end are honoured exactly even when they fall between grid samples (for example \\(t_{on} = 100.5\\) ms, \\(T_p = 5.25\\) ms). Leftover sub-intervals are integrated exactly; no discretisation error accumulates in \\(C(t)\\).
- **Sampling:** samples are recorded at \\(t = 0, \\Delta t, 2\\Delta t, \\dots, T\\). Peak, time-to-peak, and half-recovery are resolved only to this grid; a finer \\(\\Delta t\\) can shift the reported times by up to one sample step without changing concentrations at shared times.
- **Fig. NC-01 (release, concentration, occupancy):** three vertically aligned panels sharing the time axis: top, release input \\(R(t)\\) (rectangular pulse) in a.u./s; middle, modelled concentration \\(C(t)\\) in a.u. from \\(dC/dt = R(t) - k_c C\\); bottom, occupancy \\(\\theta(t)\\) with a dashed guide at \\(\\theta = 0.5\\) (reached at \\(C = K_d\\)). Dashed vertical guides mark pulse start and end in every panel.
- **Fig. NC-02 (recovery after peak):** \\(C(t)/C_{max}\\) in percent over the whole duration with a horizontal guide at 50% and a marker at the half-recovery sample when reached. When \\(R = 0\\) the plot states that concentration is zero throughout and no decay curve is defined.
- **Results:** tiles for peak concentration, peak occupancy, time to peak, and half-recovery (or "—" with the reason); derived quantities (release window, integrated release \\(R\\cdot T_p\\), clearance time constant \\(1/k_c\\), \\(K_d\\), final concentration/occupancy, exact-per-step integration note, time resolution).
- **Outdated results:** changing any control or preset marks the displayed run outdated (dimmed, "Previous simulation"); Run recomputes and records it.
- **Nothing is precomputed:** before Run, an empty state is shown instead of placeholder curves.

## 6. Initialization and reproducibility

- Initial condition: \\(C(0) = 0\\) a.u. (`initialConcentration: 0`).
- Randomness: none. Deterministic; seed field is 0 (`randomness: 'deterministic'`).
- Every Run stores a schema-v1 reproducibility record: experiment/model IDs, model version, app version, parameters, initial condition, seed, randomness, settings (\\(\\Delta t\\), duration, unit), compact summary (parameters, release window, \\(\\Delta t\\), duration, step count, peak concentration, time to peak, peak occupancy, half-recovery or null, final concentration and occupancy), references, limitations, and timestamp. Local history: `localStorage['neuroverse.history']`, 12 entries per model, 36 total.
- **Reopen** recomputes from the stored record and compares summaries; deterministic recomputation must match. Tampered or inconsistent records (randomness, seed, initial condition, \\(K_d\\)/release window, step count, window vs parameters, half-recovery before the peak, occupancy out of [0, 1), release end mismatch, entry-summary vs record mismatch) are dropped on load.
- **Compare** shows two runs side by side (peak concentration, peak occupancy, time to peak, half-recovery, final concentration, final occupancy) and lists differing parameters and settings.

## 7. Validation rules

Parameters (finite required):

- \\(R \\in [0, 10]\\) a.u./s; \\(t_{on} \\ge 0\\); \\(T_p \\in [5, 500]\\) ms; \\(k_c \\in [0.1, 20]\\) /s; \\(K_d \\in [0.05, 5]\\) a.u.

Settings and cross-field rules:

- unit must be `ms`; \\(\\Delta t \\in [0.1, 2]\\) ms; duration \\(\\in [100, 5000]\\) ms; \\(T / \\Delta t\\) integer (within 1e-9); steps ≤ 25,000.
- The release pulse must fit inside the window: \\(t_{on} + T_p \\le T\\) (tolerance 1e-9). Violations are reported on `releaseStartMs` (so the release start field is highlighted).
- `runNeurochemSimulation` throws `Invalid NEUROCHEM configuration` for invalid configurations; the workspace disables **Run simulation** and shows field errors.
- History codec guards: laboratory `neurochem`, model ID `neurochem-release-occupancy` (the recorded model version must be a non-empty string; the current version is 1.0.0 and is not pinned on load), experiment `neurochem-n01-release-occupancy`, deterministic, seed 0, `{initialConcentration: 0}`, parameters and settings valid, summary consistent (step count, release window, nonnegative finite concentrations, peak ≥ final, time-to-peak within duration, occupancy equal to the closed-form \\(C/(K_d+C)\\) at peak and final and within [0, 1), half-recovery null iff no sample after the peak reaches 50% of peak (and peak zero → half-recovery null), entry summary equals parsed record summary).

## 8. Expected qualitative behaviour

All verified by deterministic runs and analytic checks:

- **Zero release (\\(R = 0\\)):** \\(C(t) = 0\\) and \\(\\theta(t) = 0\\) throughout; peak 0, time to peak 0, half-recovery `null` ("—", "No release: concentration stays zero"), final 0.
- **Baseline:** concentration rises during the pulse and peaks at the first sample after release ends (150 ms), \\(C_{max} = (R/k_c)(1 - e^{-k_c T_p}) = 0.0951626\\) a.u., \\(\\theta_{max} = 0.15989\\). After the pulse, \\(C(t) = C_{max} e^{-k_c (t - 150\\,\\text{ms})}\\); it falls to half its peak at 497 ms and to 0.00235275 a.u. at 2000 ms. Occupancy follows concentration instantaneously.
- **Long pulse (steady-state approach):** with \\(R = 2\\), \\(k_c = 2\\) /s, \\(T_p = 500\\) ms starting at 0, the concentration at 500 ms is \\(1 - e^{-1} = 0.63212\\) a.u. and the peak time is 500 ms (pulse truncated at the window edge).
- **Clearance rate \\(k_c \\uparrow\\):** faster clearance lowers peak concentration and occupancy, steepens decay, and shortens half-recovery (fast-clearance 6 /s: lower peak, half-recovery ≈ 266 ms; slow-clearance 0.6 /s: higher peak, half-recovery ≈ 1306 ms). At low \\(k_c\\) and short duration the concentration may not fall to 50% of peak within the window, giving half-recovery `null`.
- **Affinity \\(K_d \\uparrow\\):** concentration is unchanged (identical curve and peak); occupancy at every concentration falls, so peak occupancy falls (lower-affinity \\(K_d = 2\\): peak occupancy ≈ 4.54% instead of 15.99%).
- **Release magnitude \\(R \\uparrow\\):** concentration at every time rises, so peak concentration and peak occupancy rise. With zero release everything stays zero.
- **Release duration \\(T_p \\uparrow\\):** more transmitter is released and clearance begins to balance release later, so the peak is higher (at baseline \\(k_c\\)); the peak time moves to the end of the pulse. For a very brief pulse the peak is lower.
- **Release timing \\(t_{on} \\uparrow\\):** the whole response shifts later without changing shape, peak value, or the recovery time measured from the peak; half-recovery shifts by the same amount as \\(t_{on}\\) (when the pulse still fits and recovery is still reached inside the window).
- **Time resolution:** concentrations at shared sample times are identical for \\(\\Delta t = 0.5\\) ms and 2 ms; only sampled event times can differ by up to one sample step.
- **Occupancy:** always in [0, 1); 0 at \\(C = 0\\); 0.5 when \\(C = K_d\\); strictly increasing in \\(C\\) for fixed \\(K_d\\); decreases with \\(K_d\\) for fixed \\(C\\); depends only on the ratio \\(C/K_d\\).

## 9. Verification tests

Unit tests (`tests/unit/neurochem.test.ts`, 10 tests):

1. Zero release: all concentrations/occupancies zero, peak 0, time to peak 0, half-recovery null, metadata.
2. Default analytic pulse: step count 2001 samples for 2000 ms, half-open release rate at 99/100/149/150 ms, every sample equals the closed-form solution (1e-11), peak 0.09516258 at 150 ms, occupancy identity, exponential decay after the pulse, half-recovery index 497, final values.
3. Exact update: clearance-only decay \\(C e^{-k\\Delta}\\), constant-release rise to steady state, zero-length interval, monotone rise during a 500 ms pulse ending at \\(1 - e^{-1}\\).
4. Fractional pulse edges (start 100.5 ms, duration 5.25 ms, Δt 0.5 ms): every sample equals the analytic solution; direct interval integration across pulse edges; identical concentrations at shared sample times for Δt 0.5 ms and Δt 2 ms (pulse 101–108 ms).
5. Qualitative effects: fast/slow clearance peak and half-recovery ordering, \\(K_d\\) changes occupancy only, release magnitude, timing shift, longer pulse, and half-recovery null for slow clearance in a short window.
6. Occupancy bounds and monotonicity: [0, 1), strictly increasing in \\(C\\), \\(\\theta(K_d)=0.5\\), dependence on \\(C/K_d\\), inverse formula, and every sample of the baseline run within [0, 1).
7. Determinism and pure `SimulationModel` contract (invalid Δt throws), summary fields.
8. Finite nonnegative concentrations and bounded occupancies across all presets and parameter corners (including Δt 0.1/0.2/2 ms, duration up to 5000 ms at the 25,000-step limit), peak bound on every sample.
9. Validation: parameter ranges, non-finite values, unit, timestep, duration, non-integer step counts, maximum steps (0.1 ms × 5000 ms rejected; 0.2 ms × 5000 ms accepted), pulse-window violations attached to `releaseStartMs`, exact-fit pulses accepted, thrown errors.
10. Presets validate, metadata (IDs, version, parameter specs, references, limitations) complete and cited references resolve.

Integration tests (`tests/integration/neurochem-workspace.test.tsx`, 5 tests) cover empty state and defaults, baseline run and derived quantities, presets and zero release, reopening, comparison, validation, tab keyboard navigation, profiles, and receptor sections. History codec tests (`tests/unit/history-m4.test.ts`) cover round-trip, recomputation match, tamper rejection, and the 12-per-model cap. End-to-end coverage is in `tests/e2e/smoke.spec.ts` (tests 12, 14, mobile, responsive matrices).

## 10. References

- `kandel-2021` — Kandel, E. R., Koester, J. D., Mack, S. H., & Siegelbaum, S. A. (2021). *Principles of Neural Science* (6th ed.). McGraw Hill.
- `purves-neuroscience` — Purves, D., Augustine, G. J., Fitzpatrick, D., Hall, W. C., LaMantia, A.-S., Mooney, R. D., Platt, M. L., & White, L. E. (2018). *Neuroscience* (6th ed.). Oxford University Press (Sinauer Associates). ISBN 978-1-60535-380-7.
- `destexhe-1994` — Destexhe, A., Mainen, Z. F., & Sejnowski, T. J. (1994). An efficient method for computing synaptic conductances based on a kinetic model of receptor binding. *Neural Computation*, 6(1), 14–18. doi:10.1162/neco.1994.6.1.14.

Neurotransmitter profiles and receptor-mode summaries additionally cite `gerfen-surmeier-2011` (dopamine modulation of striatal projection systems), `kandel-2021`, and `purves-neuroscience`. All cited IDs are validated in the reference registry and tagged `neurochem`.

## 11. Neurotransmitter profile and receptor assumptions

- **Profiles are teaching summaries, not parameter sets or calibrated models.** The same \\(R\\), \\(k_c\\), and \\(K_d\\) equations are used regardless of neurotransmitter; the profiles describe synthesis, clearance, broad physiological roles, receptor families with signalling mode (ionotropic or metabotropic), selected circuit associations, nuance, and references.
- **Six profiles** (`src/research/neurotransmitterProfiles.ts`), in order: dopamine, serotonin, acetylcholine, GABA, glutamate, norepinephrine. Each has ≥ 3 roles, ≥ 2 receptor families, ≥ 2 circuit associations, ≥ 3 nuance notes, and ≥ 2 resolving references tagged `neurochem`.
- **Receptor mode assignments:** dopamine — all families metabotropic (D1-like, D2-like); serotonin — 5-HT3 is the only ionotropic family, the rest metabotropic; acetylcholine — nicotinic ionotropic and muscarinic metabotropic; GABA — GABA<sub>A</sub> ionotropic and GABA<sub>B</sub> metabotropic; glutamate — AMPA, kainate, and NMDA ionotropic plus metabotropic mGlu receptors; norepinephrine — all adrenergic receptors (\\(\\alpha_1, \\alpha_2, \\beta\\)) metabotropic, with no ionotropic norepinephrine receptors.
- **Cautious framing:** dopamine is "not simply a 'pleasure chemical'" (reward prediction error, motivation, movement, learning dependent on receptor and cell type); serotonin is "not simply a 'happiness chemical'" (SSRIs act on serotonin signalling but mood depends on many systems); acetylcholine is not only a "memory chemical" (nicotinic and muscarinic actions, neuromuscular junction, autonomic functions); GABA can depolarise developing neurons, and inhibition can produce disinhibition; glutamate is not inherently harmful (excitotoxicity is a dysregulated excess); norepinephrine is both a neurotransmitter and a hormone, not simply the "fight-or-flight chemical".
- **Ionotropic vs metabotropic guide** (`RECEPTOR_MODE_GUIDE`): ionotropic receptors are ligand-gated ion channels that open a pore directly and act on a millisecond timescale (examples: nicotinic, GABA<sub>A</sub>, AMPA, kainate, NMDA, 5-HT3); metabotropic receptors are G-protein-coupled receptors that act through intracellular G proteins and downstream effectors on a slower timescale of seconds to minutes or longer (examples: dopamine, muscarinic, GABA<sub>B</sub>, mGlu, adrenergic). The caution notes state that GABA<sub>A</sub> is ionotropic, that metabotropic signalling involves many steps not simulated here, and that this is an educational schematic, not a molecular model.
- The receptor schematic (`nc-receptor-schematic`) is a qualitative two-panel drawing of a ligand-gated ion channel and a G-protein-coupled receptor in a membrane; its caption says that intermediate steps are omitted.
- The workspace and profile caution state that effects depend on receptor subtype, location, cell type, circuit context, concentration, and timing; no profile is a complete account; nothing there or in the model is medical advice.

## 12. Assumptions and limitations

- **Single rectangular release pulse.** No action-potential-triggered multivesicular release, spillover from neighbouring synapses, or trains of pulses.
- **First-order clearance only.** Diffusion, uptake transporters, enzymatic degradation (e.g. acetylcholinesterase, MAO, COMT), and glial clearance are lumped into one rate constant \\(k_c\\).
- **Equilibrium occupancy approximation.** \\(\\theta = C/(K_d + C)\\) assumes single-site binding at equilibrium; binding and unbinding kinetics, desensitisation, internalisation, co-agonists, allosteric modulation, spare receptors, and receptor reserve are not modelled. Occupancy is not a postsynaptic current, a change in firing, or a mood or behaviour.
- **No receptor signalling.** Ionotropic channel gating and metabotropic second-messenger cascades are explained for orientation only and are not simulated.
- **Arbitrary units.** Concentrations, \\(K_d\\), and release magnitudes are in a.u.; they are not measured concentrations and must not be compared across neurotransmitters, converted to molar units, or interpreted as physiological values.
- **Profiles simplify biology.** Neurotransmitters act through multiple receptor subtypes with different locations and effects; profiles omit many roles and circuits and should be read with the nuance notes and references.
- **No clinical or therapeutic claims.** The model does not describe any specific drug, therapy, or condition and is not medical advice.
- **Grid-limited event times.** Time-to-peak and half-recovery are sample-grid quantities; a coarser \\(\\Delta t\\) can report later times by up to one step. When the concentration does not fall to half its peak inside the window, or when release is zero, half-recovery is reported as absent rather than extrapolated.
