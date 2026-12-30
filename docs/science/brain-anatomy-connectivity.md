# Brain anatomy and curated connectivity (NEUROSCAPE)

Workspace `/labs/neuroscape` · laboratory NEUROSCAPE · data `src/research/brainAnatomy.ts` · viewer `src/laboratories/neuroscape/BrainViewer3D.tsx` (lazy) · explorer `src/laboratories/neuroscape/NeuroscapeWorkspace.tsx`.

> NEUROSCAPE is a simplified educational schematic explorer for orientation and study. It is **not** a simulation model, **not** a radiological image, anatomical atlas, connectome, or surgical reference, and must **not** be used for diagnosis, surgery, or any clinical decision. It has no model-registry entry and keeps no experiment history.

## 1. Purpose

NEUROSCAPE lets a learner explore ten major brain regions in a simplified interactive 3D schematic and trace a small curated set of connections between them. Its purpose is orientation: which large structures exist, roughly where they sit relative to each other, which functions they are broadly associated with, and what kinds of claims the explorer is — and is not — making.

A second purpose is representational honesty. Rather than drawing every pair of co-active regions as a line, NEUROSCAPE labels each of its 18 connection entries with one of three explicit types — 14 anatomical connections, 3 simplified educational pathways, and 1 functional association — and it draws only entries that have a curated description and verified references:

- **Anatomical connection** — a direct or well-established projection or fibre tract, simplified to one schematic edge (for example thalamus → frontal lobe, cerebellum → thalamus, amygdala ↔ hippocampus, and frontal lobe → brainstem). Several anatomical entries stand for multi-synapse or polysynaptic routes or compressed fibre bundles: brainstem → cerebellum is the pontocerebellar relay (pontine nuclei relaying cortical input) marked "Simplified to one edge"; thalamus → parietal and thalamus → temporal are marked "Simplified to one edge"; occipital → parietal and occipital → temporal stand for cortico-cortical association fibre bundles simplified to one edge; and frontal → basal ganglia simplifies corticostriatal input from all cortical areas to the frontal lobe. Each entry states its simplification in its description.
- **Simplified educational pathway** — a multi-structure or polysynaptic route compressed into one teaching edge: hippocampus → thalamus, frontal lobe → hippocampus, and amygdala → frontal lobe. Each entry describes the relays it compresses; the hippocampus → thalamus and frontal → hippocampus entries state that no single direct fibre is implied, and the amygdala → frontal entry states that its bundled routes include direct projections from the basal amygdala as well as relays through the thalamus and other regions.
- **Functional association** — a functional relationship that is **not** a direct anatomical connection (hippocampus · parietal lobe only). It is shown with a dotted grey line in lists and the legend and as a grey tube only when highlighted in 3D; it is explicitly not claimed as an anatomical edge.

## 2. Representation and geometry

- **Ten regions** (IDs): `frontal` (frontal lobe), `parietal` (parietal lobe), `temporal` (temporal lobe), `occipital` (occipital lobe), `cerebellum`, `brainstem`, `hippocampus`, `amygdala`, `thalamus`, `basal-ganglia` (basal ganglia).
- The viewer combines a procedural folded cortical shell for the cerebrum, a separate shaped cerebellum mesh, a tapered brainstem mesh, and coarse display volumes for deep structures. All proportions, centres, radii, and lobe boundaries are display parameters chosen so the schematic reads clearly; they are not stereotaxic coordinates or measurements.
- **Bilateral regions** have left and right display shapes mirrored across \\(x = 0\\) (`side: 'left'` with \\(x < 0\\), `side: 'right'` with \\(x > 0\\), identical \\(y, z\\), radii, and rotation). Bilateral: frontal, parietal, temporal, occipital, cerebellum, hippocampus, amygdala, thalamus, basal ganglia (nine regions). The only **midline** region is the brainstem, drawn once at \\(x = 0\\). The thalamus is represented bilaterally even though its row summarises the thalamus as a single region.
- The cortical shell is solid by default and becomes translucent when a deep region, deep connection, or path involving a deep structure is selected; this is a viewing aid, not an anatomical cutaway through a real brain. Coarse deep volumes and highlighted connection tubes are revealed at the same time.
- The schematic note is shown at the top of the workspace (`BRAIN_SCHEMATIC_NOTE`) and repeated in fewer words in the 3D caption.
- Each region carries: name, short label, group (`cerebral-cortex`, `subcortical`, `hindbrain`, `brainstem`), bilateral flag, location summary, three or more broad functional associations, two or more nuance notes about limits of localisation, and verified references.

## 3. Regions, connections, and reference data

### Regions and their nuance

| Region | Group | Bilateral | Nuance emphasis |
|---|---|---|---|
| Frontal lobe | cerebral-cortex | yes | Heterogeneous cortex (motor, premotor, prefrontal); not a single "executive" centre; lateral vs medial and orbital regions differ |
| Parietal lobe | cerebral-cortex | yes | Somatosensory and association cortex; dorsal-stream visual and spatial roles; not a single "attention" area |
| Temporal lobe | cerebral-cortex | yes | Auditory, language, and memory-related cortex plus ventral visual stream; lateral and medial parts differ; hippocampus and amygdala are described separately |
| Occipital lobe | cerebral-cortex | yes | Primary and association visual cortex; visual processing extends into parietal and temporal cortex; not all "vision" is occipital |
| Cerebellum | hindbrain | yes | Coordinates and refines movement but does not initiate it; motor learning and error detection; non-motor roles are recognised but not overstated; not a single "cognition centre" |
| Brainstem | brainstem | no | Midbrain, pons, and medulla collapsed into one region; conduit for ascending and descending pathways; vital autonomic and arousal functions; many nuclei and fibre tracts; not a passive relay |
| Hippocampus | subcortical | yes | Episodic memory and spatial navigation; not a single "memory centre"; memory depends on distributed networks |
| Amygdala | subcortical | yes | Complex of nuclei (basolateral, central, others); not a single "fear centre"; negative and positive salience; distributed emotion regulation |
| Thalamus | subcortical | yes | Many nuclei with distinct inputs and outputs; relay and gating; not one uniform structure; represented as one lumped bilateral region (left and right coarse volumes) |
| Basal ganglia | subcortical | yes | Striatum, pallidum, STN, substantia nigra; direct, indirect, and hyperdirect pathways are teaching simplifications; linked to NEUROPATH |

### Connections (18)

14 anatomical entries, 3 simplified educational pathways, and 1 functional association. The workspace displays them grouped by type, with a legend that gives each type a distinct line style and colour: solid jade = anatomical, dashed orange = simplified educational pathway, dotted grey = functional association. This table matches `BRAIN_CONNECTIONS` in `src/research/brainAnatomy.ts` entry by entry.

| ID | Label | Type | Directed | References |
|---|---|---|---|---|
| `thalamus-to-frontal` | Thalamus → frontal lobe | anatomical | yes | kandel-2021, purves-neuroscience |
| `thalamus-to-parietal` | Thalamus → parietal lobe | anatomical | yes | kandel-2021, purves-neuroscience |
| `thalamus-to-occipital` | Thalamus → occipital lobe | anatomical | yes | kandel-2021, purves-neuroscience |
| `thalamus-to-temporal` | Thalamus → temporal lobe | anatomical | yes | kandel-2021, purves-neuroscience |
| `frontal-to-thalamus` | Frontal lobe → thalamus | anatomical | yes | kandel-2021, purves-neuroscience |
| `thalamus-to-basal-ganglia` | Thalamus → basal ganglia | anatomical | yes | kandel-2021, purves-neuroscience |
| `frontal-to-basal-ganglia` | Frontal lobe → basal ganglia | anatomical | yes | gerfen-surmeier-2011, kandel-2021 |
| `basal-ganglia-to-thalamus` | Basal ganglia → thalamus | anatomical | yes | albin-1989, delong-1990, kandel-2021 |
| `cerebellum-to-thalamus` | Cerebellum → thalamus | anatomical | yes | kandel-2021, purves-neuroscience |
| `frontal-to-brainstem` | Frontal lobe → brainstem | anatomical | yes | kandel-2021, purves-neuroscience |
| `brainstem-to-cerebellum` | Brainstem → cerebellum | anatomical | yes | kandel-2021, purves-neuroscience |
| `occipital-to-parietal` | Occipital lobe → parietal lobe | anatomical | yes | kandel-2021, purves-neuroscience |
| `occipital-to-temporal` | Occipital lobe → temporal lobe | anatomical | yes | kandel-2021, purves-neuroscience |
| `amygdala-to-hippocampus` | Amygdala ↔ hippocampus | anatomical | no (reciprocal) | kandel-2021, purves-neuroscience |
| `hippocampus-to-thalamus` | Hippocampus → thalamus | educational-pathway | yes | kandel-2021, purves-neuroscience |
| `frontal-to-hippocampus` | Frontal lobe → hippocampus | educational-pathway | yes | kandel-2021, purves-neuroscience |
| `amygdala-to-frontal` | Amygdala → frontal lobe | educational-pathway | yes | kandel-2021, purves-neuroscience |
| `hippocampus-to-parietal` | Hippocampus · parietal lobe | functional-association | no | kandel-2021, purves-neuroscience |

Source and destination are the region IDs shown in each ID (for example, `frontal-to-brainstem` runs from `frontal` to `brainstem`) and agree with the label arrow. The three simplified educational pathways are `hippocampus-to-thalamus`, `frontal-to-hippocampus`, and `amygdala-to-frontal`; `frontal-to-brainstem` is an anatomical connection, not an educational pathway. The single functional association, `hippocampus-to-parietal`, is **not** an anatomical connection: it is undirected and shown dotted in lists and grey in the 3D view. Every connection has a description of at least 50 characters, at least one reference, and a `directed` boolean. Reciprocal edges (amygdala ↔ hippocampus) are drawn as undirected; all others carry an arrow. The exact catalogue lives in `src/research/brainAnatomy.ts` (`BRAIN_CONNECTIONS`, `BRAIN_CONNECTION_TYPE_META`, `BRAIN_CONNECTION_TYPE_ORDER`).

### Guided paths (5)

| ID | Title | Regions | Connections | Note theme |
|---|---|---|---|---|
| `basal-ganglia-loop` | Cortico–basal ganglia–thalamo–cortical loop | frontal, basal-ganglia, thalamus | frontal→basal ganglia, basal ganglia→thalamus, thalamus→frontal | Parallel loops and direct/indirect/hyperdirect pathways are not resolved; NEUROPATH models a reduced version |
| `visual-streams` | Thalamus and the cortical visual streams | thalamus, occipital, parietal, temporal | thalamus→occipital, occipital→parietal, occipital→temporal | Dorsal/ventral streams overlap; retina, LGN, and fibre bundles are omitted |
| `cerebellar-loop` | Cortico–ponto–cerebello–thalamo–cortical loop | frontal, brainstem, cerebellum, thalamus | frontal→brainstem, brainstem→cerebellum, cerebellum→thalamus, thalamus→frontal | Pontine nuclei, deep cerebellar nuclei, and other relays are collapsed |
| `hippocampal-loop` | Hippocampal–diencephalic–frontal loop | hippocampus, thalamus, frontal | hippocampus→thalamus, thalamus→frontal, frontal→hippocampus | Two edges are simplified pathways; mammillary bodies, cingulate cortex, and entorhinal relays are omitted |
| `amygdala-network` | Amygdala, hippocampus, and frontal cortex | amygdala, hippocampus, frontal | amygdala↔hippocampus, amygdala→frontal | Amygdala–frontal edge bundles direct and indirect routes; amygdala is a group of nuclei |

Selecting a path highlights its regions and connections in the 3D view and in the connection list, shows its description and caution note, and makes its regions and connections clickable. Selecting a path connection ends path mode and focuses on that connection. `Clear guided path` removes the highlight.

### References

Region, connection, and path text was written from standard neuroscience textbooks and the primary literature below. All five references are attached to NEUROSCAPE in the reference registry and must resolve for the data-validation tests to pass:

- `kandel-2021` — Kandel, E. R., Koester, J. D., Mack, S. H., & Siegelbaum, S. A. (2021). *Principles of Neural Science* (6th ed.). McGraw Hill.
- `purves-neuroscience` — Purves, D., Augustine, G. J., Fitzpatrick, D., Hall, W. C., LaMantia, A.-S., Mooney, R. D., Platt, M. L., & White, L. E. (2018). *Neuroscience* (6th ed.). Oxford University Press (Sinauer Associates). ISBN 978-1-60535-380-7.
- `albin-1989` — Albin, R. L., Young, A. B., & Penney, J. B. (1989). The functional anatomy of basal ganglia disorders. *Trends in Neurosciences*, 12(10), 366–375. doi:10.1016/0166-2236(89)90074-X.
- `delong-1990` — DeLong, M. R. (1990). Primate models of movement disorders of basal ganglia origin. *Trends in Neurosciences*, 13(7), 281–285. doi:10.1016/0166-2236(90)90110-V.
- `gerfen-surmeier-2011` — Gerfen, C. R., & Surmeier, D. J. (2011). Modulation of striatal projection systems by dopamine. *Annual Review of Neuroscience*, 34, 441–466. doi:10.1146/annurev-neuro-061010-113641.

Individual region and connection entries cite the subset relevant to them. Bibliographic metadata and DOIs were checked against publisher and DOI records.

## 4. Defaults and interaction model

- Initial selection: frontal lobe; no connection selected; no guided path active; search empty; group filter "All regions".
- Navigator defaults: ten regions listed, status "10 of 10 regions shown"; group filters are All regions, Cerebral cortex, Subcortical, Hindbrain, Brainstem.
- 3D camera: perspective view of the whole schematic at a fixed initial rotation; zoom clamped between minimum and maximum limits (0.65–1.5); no auto-rotation.
- Drag rotates; wheel and **Zoom in / Zoom out** buttons zoom; **Reset view** restores the default rotation and zoom.

## 5. Numerical, 3D, and visualization method

- **3D rendering:** React Three Fiber (`@react-three/fiber`) and Three.js, loaded through `React.lazy(() => import('./BrainViewer3D'))` inside a `Suspense` boundary and an error boundary. Three.js is not part of the NEUROSCAPE workspace chunk and is not loaded by any other laboratory.
- **Geometry:** the cerebrum is a single procedural folded cortical shell built from a superellipsoid base with gyral folding, tapered poles, temporal bulges, a dorsal interhemispheric fissure, central and Sylvian grooves, and per-vertex lobe weights (128 × 88 sphere resolution). The cerebellum and brainstem are separate procedural meshes. Deep structures use coarse ellipsoid display volumes from the registry (scaled in the viewer); the shell has per-face lobe labels, so clicking a lobe selects that cortical region. Deep volumes are hidden until a deep region, a deep connection, or a guided path containing a deep region is selected, at which point the shell fades and the deep volumes become visible. Geometry is static and disposed on unmount.
- **Connections in 3D:** highlighted connections of the selected region, selected connection, or active guided path are drawn as curved tubes (`TubeGeometry` along a `CatmullRomCurve3` through the start anchor, a lifted midpoint, and the end anchor) between region anchors. Anchors are display positions; connection endpoints use small deterministic offsets so overlapping tubes remain distinguishable. Tubes are drawn as a transparent overlay so they stay visible over the brain and faded shell, and selected tubes receive a stronger emphasis. Tubes are rebuilt when the highlighted set changes, and every previous geometry is disposed on update and unmount (no geometry or material leak). In 3D, tube colour identifies the type: jade = anatomical, orange = simplified educational pathway, grey = functional association. The legend and lists use solid, dashed, and dotted line samples for the same types. Only curated connections in the highlight set are drawn; unrelated regions are never connected merely because they are functionally related.
- **Rendering on demand:** the canvas uses `frameloop="demand"`. A frame is requested only when state changes (rotation, zoom, selection, highlight). There is no continuous animation loop. Under `prefers-reduced-motion: reduce`, camera rotation and zoom changes apply immediately without easing.
- **Light and dark themes:** colours come from the CSS visualisation tokens (`--viz-surface`, `--viz-line`, `--viz-line-strong`, `--viz-node`, `--viz-node-jade`, `--viz-node-inhib`, `--viz-signal`, `--viz-signal-soft`, `--viz-label`), so the schematic follows the active theme.
- **WebGL detection:** the workspace probes for a WebGL2/WebGL context (`document.createElement('canvas').getContext(...)`). If unavailable, or if the viewer throws or fails to load, a fallback panel (`ns-3d-fallback`) explains that the 3D view is unavailable and that the navigator, region detail, connection list, and guided paths work without 3D.
- **Pointer interaction:** dragging the canvas rotates the view, and canvas buttons (zoom and Reset view) do not start a drag; the region navigator and lists remain the keyboard-accessible path. Hovering a cortical, cerebellar, brainstem, or revealed deep shape shows a DOM hover label (`ns-3d-hover`) with the region name, coarse structure class, and hemisphere representation; the label clears when a drag starts or the pointer leaves the viewer.
- **Structure classes and display coordinates (Phase 2):** `src/research/brainAnatomyAudit.ts` maps every region to one coarse teaching class — cortical lobe, cerebellum, brainstem, or deep structure — with plain-language hemisphere labels ("Left and right hemispheres" for the nine bilateral regions, "Midline only" for the brainstem). Region list subtext, the detail badge (`ns-region-structure-badge`), the structure block (`ns-region-structure`: class, hemispheres, mean display centre in schematic units, display shape count, and an explicit not-millimetres/not-MNI-or-Talairach caveat), the fallback summary (`ns-fallback-structure`), and the hover label all use the same data. Classes are coarse teaching categories, not a histological or developmental classification.
- **Atlas consistency audit:** `auditBrainAtlas()` checks internal consistency only: unique region, connection, and path IDs; complete metadata; valid class/group combinations; mirrored bilateral centres and radii; midline `x = 0`; finite display coordinates within ±2.4 schematic units and radii between 0.05 and 1.5; valid distinct connection endpoints; no duplicate or self-connections; cautious wording for educational pathways and functional associations; and valid guided-path regions, connections, and endpoints. The audit panel (`ns-atlas-audit`) shows status, counts (10 regions, 4 lobes, 1 cerebellum, 1 brainstem, 4 deep structures, 9 bilateral, 1 midline, 18 connections, 14 anatomical, 3 educational, 1 functional, 5 guided paths), issues when present, and scope cautions. It does not check anatomy against a stereotaxic atlas, scan, or connectome.
- **Accessible non-3D navigation:** the region navigator (search, group filter, list of buttons with `aria-pressed`), region detail, connection list (buttons with `aria-pressed`), guided path buttons, and path contents provide full access to the same data without the canvas. The 3D canvas region has an `aria-label` describing the schematic and pointing to the region list for keyboard and non-3D access.
- **Filtering:** `filterBrainRegions(query, group)` matches the lower-cased query against name, short label, group label, functions, and nuance, after applying the group filter. Empty results show a message and a `Reset filters` button.

## 6. Initialization, state, and reproducibility

- NEUROSCAPE is **not** a registered simulation model: `modelRegistry.listByLaboratory('neuroscape')` is empty and no model ID contains `neuroscape`.
- Exploration produces no computational run. Selection, search, filters, camera state, and guided paths are ephemeral React state; nothing is written to experiment history or localStorage.
- Before the viewer chunk loads, a "Loading 3D viewer…" placeholder is shown inside the figure frame; the fallback and navigator are available immediately if WebGL is missing.
- Region data is static, versioned with the application, and validated by unit tests; there is no random element.

## 7. Validation rules

`tests/unit/brain-anatomy.test.ts` enforces the data contract:

- Exactly ten regions with unique IDs equal to the expected list, in order; valid group IDs; non-empty names, locations, functions (≥ 3), nuance (≥ 2), references (≥ 1); every reference resolves and is tagged `neuroscape`.
- Shapes: each region has one shape (midline, \\(x = 0\\)) or two (bilateral, left \\(x < 0\\), right \\(x > 0\\), mirrored coordinates and identical radii); radii > 0.05 and finite; optional rotation has three finite angles.
- Cautious language: no region text claims sole responsibility or a single "centre"; key nuance statements are checked (amygdala, hippocampus, basal ganglia).
- Connections: 18 entries with unique IDs, valid and distinct endpoints, type in the three allowed values, boolean `directed`, label length, description length > 50, ≥ 1 resolving reference tagged `neuroscape`; arrow glyph only on directed labels; every region incident to ≥ 1 connection; all three types present with the documented counts (14 anatomical, 3 simplified educational pathways, 1 functional association) and exact ID-to-type classification, including `frontal-to-brainstem` as anatomical; the three educational-pathway IDs are `hippocampus-to-thalamus`, `frontal-to-hippocampus`, and `amygdala-to-frontal`; compressed anatomical entries keep their simplification caveat in the description; functional associations state that they are not direct anatomical connections; amygdala ↔ hippocampus is anatomical and undirected.
- Guided paths: ≥ 4 entries, unique IDs, non-empty text, ≥ 2 unique regions, ≥ 2 unique connections, every connection endpoint belongs to the path's region list, and the five expected IDs are present in order.
- Filtering: `filterBrainRegions` handles whitespace, case, group-only, text-only, combined filters, and unmatched queries.
- Phase 2 audit tests (`tests/unit/neuroscape-refinement.test.ts`): the curated registry passes the internal-consistency audit with the documented counts and cautions; structure classes and hemisphere labels cover all ten regions; coordinate summaries average mirrored centres to `x = 0` in display units; synthetic malformed inputs trigger issues for duplicate IDs, misgrouped classes, incomplete metadata, malformed bilateral/midline shapes, out-of-bounds or non-finite coordinates, dangling/self/duplicate connections, missing caveats, and inconsistent guided paths; `corticalHemisphereFor` classifies left/right/midline/NaN; `summarizeCorticalLobes` accounts for every triangle with both hemispheres represented in each lobe.

Integration tests (`tests/integration/neuroscape-workspace.test.tsx`) cover the fallback path in jsdom, region selection, connection types, path following/clearing, filters and empty state, and the absence of history. End-to-end coverage (`tests/e2e/smoke.spec.ts`, tests 12, 15, mobile, and responsive matrices) covers the 3D viewer when Chromium provides WebGL (zoom, reset view) and the fallback otherwise.

## 8. Expected behaviour

- With WebGL available, the explorer shows a unified folded cortical shell with two hemispheres and four labelled cortical lobes, a shaped cerebellum, and a tapered brainstem; selecting a deep region or connection fades the shell to reveal the coarse deep volumes. Dragging rotates the scene, zoom changes scale within limits, and Reset view returns to the initial camera. Selecting a region highlights it and its curated connection tubes.
- With WebGL unavailable, the 3D frame shows the fallback message while every region, connection, and path remains reachable through the navigator and lists.
- Searching "memory" lists hippocampus, amygdala, and any other region whose text mentions memory; switching to the Cerebral cortex group keeps only matching cortical regions (or shows the empty message). Reset filters restores all ten regions.
- Following the basal ganglia loop path selects the frontal lobe, highlights the loop's three regions and three connections, and shows the note that parallel loops and pathway details are not resolved. Stepping to the basal ganglia shows its detail; choosing the frontal → basal ganglia connection selects that edge and exits path mode.
- The functional association "Hippocampus · parietal lobe" is always marked "Functional association" and never shown as an anatomical edge.
- No exploration step creates a history entry or a localStorage history record.

## 9. Verification tests

- `tests/unit/brain-anatomy.test.ts` (6 tests): registry completeness and geometry, cautious language, connection validity and types, documented connection classification and simplification caveats, guided-path consistency, filtering.
- `tests/unit/brain-geometry.test.ts` (3 tests): cortical shell geometry, lobe counts, and bounds; per-vertex lobe-weight simplex and lobe classification; cerebellum and brainstem mesh bounds.
- `tests/unit/neurotransmitter-profiles.test.ts` (4 tests): separate NEUROCHEM data, see the neurotransmission document.
- `tests/unit/neuroscape-refinement.test.ts` (7 tests): anatomy audit and structure classes, coordinate summaries, negative audit cases for regions, connections, and paths, cortical hemisphere classification, and lobe geometry summaries.
- `tests/integration/neuroscape-workspace.test.tsx` (6 tests): explorer shell and fallback, structure classes and display-coordinate caveats, atlas audit panel, keyboard tour navigation (Left/Right/Home/End), selection and connection types, search/filter/empty state, guided paths, cautious referenced content and no history.
- `tests/unit/model-registry.test.ts`: NEUROSCAPE has no registered model.
- `tests/unit/laboratory-registry.test.ts`: NEUROSCAPE is available with an explorer-specific status and integrity note.
- `tests/e2e/smoke.spec.ts`: lazy-chunk isolation (no Three.js on other laboratories; viewer chunk only on NEUROSCAPE with WebGL), 3D controls, themes, mobile and responsive checks.

## 10. References

See the five references listed in section 3. The reference registry (`src/research/referenceRegistry.ts`) and `tests/unit/research-references.test.ts` enforce their metadata and laboratory tags (`neuroscape`).

## 11. Assumptions

- Ten coarse regions are enough for an orientation tool; lobes and subcortical structures are treated as single regions even though each contains many functionally distinct areas and nuclei.
- Procedural shell proportions, lobe boundaries, and coarse deep-volume centres and radii chosen for readability are an acceptable schematic representation; no claim of scale, shape accuracy, or stereotaxic position is made.
- The three-type classification (anatomical, simplified educational pathway, functional association) is sufficient to keep the diagram honest. Where a real pathway is polysynaptic or a functional link is not a direct projection, the entry text says so.
- Reference textbooks and the cited primary literature are appropriate sources for the level of summary given.
- Two regions with a functional relationship should not be drawn as connected unless a curated entry explicitly exists.

## 12. Limitations

- **Not an atlas, scan, connectome, or surgical reference.** The shell, lobe boundaries, and deep volumes are simplified schematic forms, not anatomy; positions are not coordinates. It must not be used for diagnosis, surgery, or any clinical decision.
- **Very small coverage.** Ten regions and eighteen connections collapse brainstem nuclei, individual thalamic nuclei, striatal subregions, cortical areas, and white-matter tracts. Most connections in the brain are absent.
- **Functional summaries are broad.** They do not imply sole responsibility of a region for a function, do not capture individual differences, and do not replace primary literature.
- **Some edges compress real pathways.** Educational pathways and the anatomical edges that represent polysynaptic routes simplify connectivity; a single edge can stand for several relays.
- **Species and development.** The schematic is a generic human-oriented teaching picture and does not represent developmental or comparative differences.
- **No data persistence.** Selections and camera state are not saved; NEUROSCAPE keeps no history because exploration is not a scientific experiment.
- **Structure classes and display coordinates are teaching aids.** The four coarse classes and the schematic display units (centres and radii used for drawing) are not measurements, not stereotaxic coordinates, and not a parcellation. The consistency audit verifies internal data integrity only and cannot establish anatomical accuracy; the hover label and structure block add no new anatomical claims.
- **WebGL dependency for 3D.** Without WebGL or when the viewer fails, the 3D scene is replaced by a fallback; the explorer's non-3D navigator remains the complete functional path.
