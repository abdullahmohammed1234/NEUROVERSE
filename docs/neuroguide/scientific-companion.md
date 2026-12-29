# NEUROGUIDE — Scientific Companion

NEUROGUIDE is the M5 grounded scientific explanation environment. It is deterministic, local, and curated. It does not use an AI chatbot, external AI service, network call, API key, or paid model. It never generates answers at runtime from imported content or user text.

Implementation: `src/neuroguide/` (content layer) and `src/laboratories/neuroguide/` (lazy workspace chunk). Entry route: `/labs/neuroguide`.

## Content sources

| Content | Source of truth |
| --- | --- |
| Model IDs, names, versions, descriptions, parameter labels/defaults/ranges/options/units/descriptions, references, limitations | Registered model metadata imported from the ten existing engine modules (`modelId`, `modelName`, `modelVersion`, `parameters`, `references`, `limitations`) |
| Equations, variables, assumptions, numerical method, output interpretation, parameter direction/caveat notes, laboratory contextual questions | Curated structured layer in `src/neuroguide/guides-*.ts` and `src/neuroguide/labGuides.ts`, aligned with `docs/science/` |
| NEUROSCAPE region explanations | `src/research/brainAnatomy.ts`: `BRAIN_REGIONS` (name, group, bilateral representation, location, functions, nuance, references) |
| NEUROSCAPE connection explanations | `src/research/brainAnatomy.ts`: `BRAIN_CONNECTIONS`, `BRAIN_CONNECTION_TYPE_META`, `connectionsForRegion` |
| References, DOI/URL links, bibliographic fields, reference kind | `src/research/referenceRegistry.ts` via `getReference`, `listReferences` |

Curated model-guide content lives in data modules, not hardcoded inside React components. The UI reads structured guides and model metadata; it does not duplicate equations or parameter ranges in JSX. Tests verify that every guide matches the actual model metadata, that every schema key has parameter notes with meaning, increase, decrease, and caveat, that every guide has all required sections, and that every referenced ID resolves in the verified reference registry.

## Model guides (10 registered models)

Each model guide presents:

1. What the model represents (concept) and its biological or computational meaning.
2. Equations in plain monospace text and a variable table with symbols, meanings, and units.
3. Model assumptions, kept distinct from established scientific concepts.
4. Numerical method and its limits.
5. Outputs and model-grounded interpretation rules.
6. Configurable parameters from the actual schema: name, key, unit, default value, valid range/options, scientific meaning, what increasing generally does, what decreasing generally does, and caveats/conditionality.
7. Limitations and what the model does not represent, read from registered metadata.
8. Verified references with journal/book/publisher metadata, kind label, DOI/URL when present, and notes.

NEUROSCAPE is not listed as a model guide because it is an anatomy explorer, not a registered computational model.

## Contextual access

- Every laboratory workspace header includes a **Guide** link to `/labs/neuroguide?lab=<labId>` (hidden for NEUROGUIDE itself), with an accessible label naming the laboratory.
- `/labs/neuroguide?lab=<labId>` opens the laboratory concepts view for any of the ten laboratories. Contextual questions use actual model terminology and implementation details (for example membrane time constant in NEUROGENESIS, STDP potentiation/depression, rate versus spike timing in NEUROSYNTH, drift rate and timeouts in COGNITION, direct/indirect pathways in NEUROPATH, power spectral density and bands in WAVES, receptor occupancy and clearance in NEUROCHEM, and configuration/library/import/compare reproducibility in DISCOVERY).
- `/labs/neuroguide?model=<modelId>` opens a specific model guide. DISCOVERY parameter panels link to the selected model guide, and reports link to the model note.
- `/labs/neuroguide?region=<regionId>` and `/labs/neuroguide?connection=<connectionId>` open actual NEUROSCAPE records. The NEUROSCAPE atlas view lists all ten regions and all registry connections, supports search, and shows each record’s description, functions, nuance, type definition, endpoints, direction, incident connections, and verified references.
- A laboratory guide for NEUROSCAPE links to the atlas rather than inventing simulation parameters. DISCOVERY and NEUROGUIDE laboratory guides explain their workflow and provenance without pretending to be scientific models.

## Parameter interpretation caveats

Directional statements (“increasing X generally…”) describe the implemented simplified model, not a universal biological law. Every parameter note states conditionality or scope. For example, Hopfield seed and WAVES seed are reproducibility controls with no monotonic scientific direction; DDM parameters interact; basal ganglia gains interact with dopamine modulation and rectified activation; LIF refractory period limits maximum firing independently of input.

## Results interpretation

NEUROGUIDE does not have a live result box of its own; results interpretation happens where actual results exist:

- DISCOVERY’s studio result preview and saved report use the model adapter’s `interpret(summary, output, params, settings, initialConditions)` on actual stored values only.
- Model guide “Outputs and how to read them” explains the same model-specific rules.
- DISCOVERY guides state the reproducibility boundaries explicitly.
- If data do not support a statistic (for example mean ISI with fewer than two spikes, mean decision time with only timeouts, or half-recovery not reached in the window), the value is shown as unavailable/not reached rather than invented.

## References policy

References come only from the repository registry (36 verified entries in M5). NEUROGUIDE shows author, year, title, source, volume/issue/pages/edition when recorded, kind label, DOI link (`https://doi.org/...`) or verified URL when recorded, and notes. Missing fields are not fabricated. Journal articles, preprints, and reports are grouped as research literature; books and book chapters are grouped as books and reference texts for educational/background use. Unresolved reference IDs are displayed as unresolved, never as verified sources.

## Scope and integrity

NEUROGUIDE summarizes simplified models and never replaces primary literature. It makes no medical, diagnostic, or treatment claims, and its guides state each model’s limits. It is explanatory teaching material, not a validated clinical or research instrument.
