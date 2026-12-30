# NEUROVERSE — Submission Presentation: Slide-by-Slide Quality Review

**Deck:** NEUROVERSE — The Science of Intelligence, Explored.
**Event:** NeuroQuest — Exploring the Science of the Mind · Hosted by GlobalInnovationLeague
**Final build:** 2026-12-29 22:32 (local) · built from `source/deck.html` by `source/build.cjs`

| Deliverable | Size | SHA-256 |
|---|---|---|
| `NEUROVERSE_Submission_Presentation.pptx` | 5,103,717 bytes (4.87 MiB) | `98c90440b0823baa07dbcdc31035c0f268f413787140c82092e0235f6442b8ab` |
| `NEUROVERSE_Submission_Presentation.pdf` | 2,137,612 bytes (2.04 MiB) | `7e5968989c224c96c20c53c05817fb900a481d572774a2dc8183eb553cc0d6e1` |

Source previews: `source/renders/slide-01.png` … `slide-10.png` (1600 × 900).
Editable source: `source/deck.html`, `source/deck.css`, `source/diagrams/`, `source/content.cjs`, `source/build.cjs`.
References: `REFERENCES.md` · Rebuild guide: `README.md`.

---

## 1. Review method

| Pass | What was done | Result |
|---|---|---|
| 1 · First render | Rendered all 10 slides in Chromium (1600 × 900) and inspected each slide visually; checked fonts, images, overflow and out-of-bounds elements programmatically. | Layout clean; visual pass logged the issues listed per slide below. |
| 2 · Fix and re-render | Applied the fixes, regenerated diagrams, re-rendered and re-inspected the changed slides. | All listed issues resolved. |
| 3 · Automated layout self-check | `node source/qa.cjs` on the final source. | **QA PASSED** — 9 fonts loaded, 0 bad images, slides 01–10 `issues=0`, 0 page errors, 0 failed requests. |
| 4 · Final build | `build.cjs`: 10 slide renders at 1.6× (2560 × 1440) → PDF (vector) + PPTX (one full-bleed image per slide, speaker notes, alt text) + 1600 × 900 previews. | PDF 10 pages, PPTX 10 slides. |
| 5 · PDF check | Rendered all 10 PDF pages at 1600 × 900 with PyMuPDF and inspected each page; compared every page with its HTML preview render; extracted text and fonts. | All pages visually match the HTML slides; no missing glyphs; all keyword probes found; fonts embedded (subset). Pixel comparison: mean difference 1.1–7.2 grey levels; ≤ 3.1 % of pixels differ by > 64 levels (anti-aliasing and screenshot resampling only). |
| 6 · PPTX check | Opened with python-pptx, checked ZIP integrity, per-slide shapes, image resolution, slide size, notes and alt text; extracted and inspected embedded images (slides 1, 5, 9); noted that PowerPoint was running and created its owner file for the final PPTX just after the build, i.e. the file was opened in PowerPoint on the review machine (this QA did not render or advance through it in PowerPoint). | 10 slides; 13.333 × 7.5 in; one full-bleed 2560 × 1440 PNG per slide; 10 notes slides; alt text on every image; `zip testzip()` clean. |

**Not verified:** automatic rendering inside Microsoft PowerPoint, LibreOffice Impress, Keynote or Google Slides (no renderer available here). PowerPoint compatibility is supported by the python-pptx round trip, the clean OOXML structure produced by PptxGenJS 4.0.1 and the observed open-in-PowerPoint; the user should step through the deck once in the presentation app of choice. PDF output is Chromium-specific.

---

## 2. Design system (applied to every slide)

- **Canvas:** 1600 × 900 (16:9). PPTX 13.333 × 7.5 in; PDF 1200 × 675 pt per page.
- **Grid:** 80 px side margins; shared header (eyebrow, serif headline, lead), content frame and footer hairline at y ≈ 831; mono folio `NN / 10` at bottom right.
- **Palette:** paper `#F3F0E8`, graphite `#18252B`, neural jade `#668C87`, signal orange `#E58A55`, plus deep dark surface `#101A1F` for slides 1, 8 and 10.
- **Type:** Instrument Serif (400 / 400 italic) for editorial headlines; DM Sans (400–700) for body; IBM Plex Mono (400–600) for eyebrows, tags, equations, metrics and captions. All fonts are bundled locally as WOFF2 (9 files, SIL OFL 1.1) — no network dependency.
- **Screenshots:** genuine captures from `submission/screenshots/` at native 1440 × 1000, displayed at their own aspect ratio (1.44) with captions that state what is visible. No mockups, no retouching, no invented data.
- **Diagrams:** original deterministic SVGs with embedded font subsets: one cover illustration, four scale illustrations, one architecture diagram. Each carries a visible disclaimer or provenance label.
- **Footers:** short author–year sources on slides 4–6; scope strapline everywhere ("Engineering verification — not scientific validation" on slide 9).

---

## 3. Slide-by-slide review

### Slide 1 — Cover
- **Purpose:** establish identity in one look.
- **Content:** eyebrow `NEUROVERSE · SUBMISSION PRESENTATION`; title NEUROVERSE; subtitle *The Science of Intelligence, Explored.*; event line *NeuroQuest — Exploring the Science of the Mind · Hosted by GlobalInnovationLeague*; descriptor "Interactive Computational Neuroscience Laboratory"; repository URL; original connectome illustration labelled "SCHEMATIC ILLUSTRATION — NOT ANATOMICAL DATA" (109 nodes, jade hubs, one highlighted orange pathway).
- **First-pass issues → fixes:** the connectome was too small in the right 48 % and the descriptor crowded the top bar → cover art enlarged to 800 × 948 with a deliberate 22 px top bleed clipped by the slide; the top-bar meta became "Volume 01 · 2026"; the descriptor moved to its own `.cover-tag` line.
- **Checks:** the only out-of-bounds element on the deck is the intentional cover-art bleed (exempted in `qa.cjs` and clipped by `overflow:hidden`); 0 unexpected issues; PDF page 1 and the extracted PPTX image inspected.
- **Status:** Pass.

### Slide 2 — The Inspiration
- **Purpose:** state the problem and the four scales of exploration.
- **Content:** headline "The brain is a *system*, not a list of facts."; four original scale illustrations (neuron, synapse, memory, cognition) under the label "SCHEMATIC ILLUSTRATIONS — NOT EXPERIMENTAL DATA"; three takeaways: complex by nature, static by default, interactive by design. No exaggerated claims about reproducing the brain.
- **First-pass issues → fixes:** the `flip` / `recall` arrow labels in the memory illustration were tight against the grids → label font reduced from 10 to 9.5 px with reduced tracking; diagrams regenerated and re-inspected.
- **Checks:** zero overflow; 4 images render as vectors in the PDF (0 raster images on this page); PDF page 2 inspected; visual match with HTML.
- **Status:** Pass.

### Slide 3 — Introducing NEUROVERSE
- **Purpose:** show one platform, not ten demos.
- **Content:** ten laboratories in five groups — Neural foundations (NEUROGENESIS, NEUROSYNTH); Learning & memory (MEMORA); Cognition & circuits (COGNITION, NEUROPATH); Brain & signals (NEUROSCAPE, WAVES, NEUROCHEM); Research & guidance (DISCOVERY, NEUROGUIDE) — each with the application's real lab number, a one-line description and a scope tag; integration notes; bottom band: one registry (10 registered models, one versioned contract), one engine (pure TypeScript, no React/DOM), one record (explicit seeds, provenance, limitations), one guide (36 verified references, no AI service).
- **First-pass issues → fixes:** three tags wrapped to a second line (COGNITION, NEUROPATH, NEUROGUIDE) → shortened to one line; columns 1, 3 and 5 ended well above the others → added three factual integration notes (shared LIF engine; Circuit Builder's basal ganglia preset reproduces NEUROPATH at baseline; DISCOVERY and NEUROGUIDE read the real registry).
- **Fact check:** 10 labs, 10 registered models (all v1.0.0), engine spec 0.2.0, 36 references, NEUROSCAPE registers no simulation model — all match `submission/FEATURES.md`, `submission/ARCHITECTURE.md` and `src/research/referenceRegistry.ts`.
- **Checks:** 164 elements checked, 0 issues; PDF page 3 inspected.
- **Status:** Pass.

### Slide 4 — Exploring Neural Foundations
- **Purpose:** demonstrate neurons, learning and memory with real application evidence.
- **Content:** three columns — NEUROGENESIS (leaky integrate-and-fire: τ_m dV/dt = −(V − V_rest) + R·I(t); subthreshold integration, interpolated threshold crossing, refractory clamp; deterministic or seeded); NEUROSYNTH (one-hidden-layer backpropagation; Network Playground; current-based spiking network through the same LIF engine; rate vs timing); MEMORA (pair-based STDP window Δw = ±A·exp(∓Δt/τ) with all-to-all protocol; Hopfield weights w_ij = (1/N) Σ_μ x_i^μ x_j^μ; grid selector 6, 8, 10 or 12 units, up to 6 patterns, seed or randomness policy recorded). Three genuine screenshots: `02-neurogenesis.png`, `05-neurosynth.png`, `04-memora-hopfield.png`. Footer sources: Abbott 1999 · Rumelhart et al. 1986 · Markram et al. 1997 · Bi & Poo 1998 · Hopfield 1982 · Maass 1997.
- **First-pass issues → fixes:** the MEMORA bullet said "grids of 6–12 units" → corrected to the real selector values ("6, 8, 10 or 12 units"); formula chips re-spaced so none wraps mid-expression.
- **Fact check:** LIF protocol and outputs (`submission/FEATURES.md`, `SCIENTIFIC_METHODOLOGY.md`); STDP pair rule and Hopfield setup match the model pages and screenshot 04 (20 % flips, seed 1, 6 × 6 grid).
- **Checks:** 0 issues; PDF page 4 inspected (3 embedded screenshots, vector text); footer sources on one line.
- **Status:** Pass.

### Slide 5 — From Cognition to Brain Systems
- **Purpose:** move from a decision model, to a circuit, to the brain — and say what each one is not.
- **Content:** left column: COGNITION (drift diffusion: noisy evidence accumulates to a bound, single trials or seeded batches; choice counts, timeouts, completed-only timing; `dx = v·dt + σ·dW_t`; Euler–Maruyama) and NEUROPATH (7 populations, 11 sign-fixed connections, dopamine gain, five presets, general Circuit Builder; rate equation); right: NEUROSCAPE hero screenshot (`08-neuroscape.png`) with caption (10 regions, 18 typed connections, 5 guided paths; lazy WebGL 3D + complete non-WebGL navigator; schematic units, not MNI/Talairach) and chips; explicit limits strip: NOT PARTICIPANT DATA · NOT A DISEASE MODEL · NOT STEREOTAXIC SPACE. Footer sources: Ratcliff 1978 · Ratcliff & McKoon 2008 · Albin et al. 1989 · DeLong 1990 · Gerfen & Surmeier 2011 · Kandel et al. 2021.
- **First-pass issues → fixes:** (a) COGNITION and NEUROPATH screenshots were cropped → resized to 310 × 215 at the native 1.44 aspect so each full workspace view is visible; (b) the second COGNITION chip wrapped → shortened to "Euler–Maruyama"; (c) the NEUROPATH limit was a single inline note, so limits for COGNITION and NEUROSCAPE were not visible → replaced with the three-item limits strip across the left column; (d) the slide never named the "drift diffusion" model in text → bullet 1 now opens with "Drift diffusion:".
- **Fact check:** DDM defaults and outputs, NEUROPATH 7 populations / 11 connections / five presets, NEUROSCAPE 10 regions / 18 typed connections (14 anatomical, 3 simplified educational, 1 functional) / 5 guided paths, schematic coordinate caveat — match `submission/FEATURES.md`, `SCIENTIFIC_METHODOLOGY.md`, `LIMITATIONS.md`.
- **Checks:** 0 issues; PDF page 5 and PPTX image for slide 5 inspected at full resolution; chip row and limits strip aligned to the column grid.
- **Status:** Pass.

### Slide 6 — Signals and Neurochemistry
- **Purpose:** show how biological signals and synaptic chemistry map to transparent computations.
- **Content:** WAVES row (`09-waves.png`; signal → Hann window → FFT → amplitude/PSD; peaks, bands, STFT, filter; synthetic, not clinical EEG); Signal Lab row (`13-signal-lab.png`; 2–4 channels, cross-correlation, JSON/CSV); NEUROCHEM column (`10-neurochem.png`; release pulse, first-order clearance dC/dt = R(t) − k_c·C, occupancy θ = C/(K_d + C), exact exponential steps split at pulse edges; five presets; arbitrary units — not a dose model). Footer sources: Cooley & Tukey 1965 · Harris 1978 · Oppenheim & Schafer 2010 · Kandel et al. 2021 · Destexhe et al. 1994.
- **First-pass issues → fixes:** (a) the two left screenshots were small and cropped → plates resized to 452 × 314 (WAVES) and 369 × 256 (Signal Lab) at native aspect; (b) "cross-correlation · best lag" wrapped → "cross-correlation"; (c) the NEUROCHEM column ended short of the WAVES column → chips and text flex rebalanced; the orange "arbitrary units · not a dose model" chip closes the column.
- **Fact check:** analysis pipeline, Signal Lab limits and caveats, NEUROCHEM equation and presets — match `submission/FEATURES.md` and `SCIENTIFIC_METHODOLOGY.md`.
- **Checks:** 0 issues; PDF page 6 inspected; alignment of the three screenshot captions and footer checked.
- **Status:** Pass.

### Slide 7 — Experimentation and Reproducibility
- **Purpose:** prove NEUROVERSE is a structured experimentation environment, not only a visualisation tool.
- **Content:** six steps with four genuine screenshots — 01–02 Experiment Studio (`11-discovery.png`), 03 Parameter Lab (`12-parameter-lab.png`), 04 compare (same model ID + version only; B−A deltas; incompatible pairs refused), 05–06 Research Packages (`15-research-packages.png`) and NEUROGUIDE (`16-neuroguide.png`); bottom band: reproducibility record (model v1.0.0, engine spec 0.2.0, app 1.0.0, parameters, settings, seed, randomness policy); 16-hex FNV-1a configuration hash over canonical JSON (integrity checksum, not a signature); packages schema 1, ≤ 240 points per series, ≤ 1,500,000 characters, 16 packages; import is data-only; origin labels; reports A–K.
- **First-pass issues → fixes:** "B − A deltas" broke after the B → "B−A deltas" set with a non-breaking minus (U+2212).
- **Fact check:** sweep limits (≤ 25 points; 1–5 replicates; 2–8 points per axis, ≤ 25 cells), seed policy, package constraints, origin labels and report sections A–G (stored) + H–K (analyst) — match `submission/FEATURES.md`, `ARCHITECTURE.md`, `LIMITATIONS.md`.
- **Checks:** 0 issues; PDF page 7 inspected (4 embedded screenshots); step numbers and plates align on a 2 × 2 grid.
- **Status:** Pass.

### Slide 8 — Engineering and Architecture
- **Purpose:** make the architecture legible at a glance.
- **Content:** dark slide; original SVG architecture diagram generated from the documented architecture: 01 Application & UI (React 19 · TypeScript 7 · React Router 7 lazy routes · Tailwind CSS 4 · Zustand 5; Vite static build, 269 modules) → 02 Research & Experiments (typed adapters, Parameter Lab, comparison, A–K reports, packages) → 03 Storage & Provenance → 04 Model Registry (10 registered models, model v1.0.0, engine spec 0.2.0) → 05 Pure Scientific Engine (no React, no DOM, pure functions, explicit seeds; named engines) → **Visualization layer: draws, never computes** (hand-built SVG, 2D canvas, schematics, lazy Three.js/R3F, DOM navigator, WebGL fallback); "no backend · no telemetry · no AI service"; three principle columns; stack strip.
- **First-pass issues → fixes:** connector labels in the generated SVG were re-anchored so each arrow label sits on its own connector without touching the cards; diagram regenerated and inspected standalone and on the slide.
- **Fact check:** layer names, stack versions, 269-module build, lazy 3D chunk, storage fallback, engine list — match `submission/ARCHITECTURE.md`, `package.json`, build output and audit notes. Label on the slide: presentation-scale redraw; full editorial diagram at `submission/assets/architecture-diagram.png`.
- **Checks:** 0 issues; PDF page 8 inspected (vector diagram, 0 raster images); embedded fonts subset.
- **Status:** Pass.

### Slide 9 — Engineering Quality and Challenges
- **Purpose:** report verified engineering quality and show how the hard problems were solved.
- **Content:** five metrics — **480 / 480** Vitest tests (65 files · 367 unit + 113 integration · strict TypeScript 7); **81 / 81** Playwright development (8 spec files · Chromium · 0 failed, 0 skipped, 0 flaky); **81 / 81** Playwright production preview; **145** accessibility scans, 0 reported axe violations (WCAG 2.2 A/AA tags · no excludes, no rule suppressions); **28** mobile 360 px screenshots inspected (14 states × light and dark · 0 px horizontal overflow · no console errors). Scope note: "These numbers verify engineering behaviour. They do not validate the scientific models. `npm run verify = tsc --noEmit · vitest run · vite build`". Five challenge → response rows. Evidence strip: `SUBMISSION/README.MD §12 · TESTS/E2E/AXE-DARK.SPEC.TS · SLIDE_REVIEW.MD`.
- **First-pass issues → fixes:** numerals were undersized relative to the whitespace and the right-hand challenge text was cramped → larger metric numerals and labels, more generous row padding, larger challenge headings and copy; scope note restyled as an accented callout.
- **Fact check:** all five metrics and their breakdowns match the final audit recorded in `submission/README.md` (§12) and `submission/SCREENSHOT_GUIDE.md`; no metric is extrapolated. The scope note prevents misreading them as scientific validation.
- **Checks:** 0 issues; PDF page 9 and the extracted PPTX image inspected; no row overflow.
- **Status:** Pass.

### Slide 10 — Impact, Limitations and What's Next
- **Purpose:** close with audience, next steps, the scientific boundary and the identity lockup.
- **Content:** dark slide; left: "Who it is for" (students, educators, developers, curious learners) and "What's next" (six directions: detailed biological models, interconnected experiments, learning paths, research workflows, scientific references, accessibility and performance); closing band: **NEUROVERSE — The Science of Intelligence, *Explored.*** with repository URL `https://github.com/abdullahmohammed1234/NEUROVERSE` and event line. Right: **Scientific qualification** — "NEUROVERSE uses simplified computational representations of biological mechanisms. It is an educational and experimentation environment — not a clinical diagnostic system, and not a validated replacement for experimental neuroscience." Three bullets (synthetic signals are not clinical EEG; no peer-reviewed validation is claimed; data live in the browser) and selected references (Kandel et al. 2021 · Dayan & Abbott 2001 · Gerstner et al. 2014 · Hopfield 1982 · Ratcliff 1978; full list in `REFERENCES.md` and speaker notes).
- **First-pass issues → fixes:** the qualification panel had large empty space below the bullets and the left column was under-filled → audience/next/quote type enlarged and a selected-references block added, anchored to the panel bottom.
- **Fact check:** qualification wording carries every element required by the brief (simplified computational representations; educational and experimentation environment; not a clinical diagnostic system; not a validated replacement for experimental neuroscience); repository URL verbatim; closing line verbatim.
- **Checks:** 0 issues; PDF page 10 inspected; contrast of dark-slide body text verified (light DM Sans on `#101A1F`).
- **Status:** Pass.

---

## 4. Cross-deck verification

| Check | Method | Result |
|---|---|---|
| Slide count and size | `qa.cjs` (HTML), python-pptx, PyMuPDF | 10 slides; 1600 × 900 source; PPTX 13.333 × 7.5 in (12,192,000 × 6,858,000 EMU); PDF 10 pages at 1200 × 675 pt |
| Fonts | `document.fonts` in Chromium; PDF font list | 9/9 local WOFF2 loaded; PDF embeds Instrument Serif, DM Sans and IBM Plex Mono subsets (plus fallback subsets for Greek/math glyphs inside equations and SVG labels, so the PDF is portable) |
| Images / screenshots | DOM check; PDF image list; python-pptx | 0 broken images; 13 screenshots from `submission/screenshots/` embedded in PDF pages 4–7 and in the PPTX slide renders; all 13 are genuine 1440 × 1000 production captures |
| Clipping / overflow | `qa.cjs` (scrollWidth/Height, overflow:hidden, out-of-bounds) | 0 issues on all 10 slides; the single allowed bleed is the cover art |
| PDF text | PyMuPDF text extraction + whitespace-normalized keyword probes | 0 replacement characters; all expected terms found on every page, including "WAVES", "SIGNAL LAB", "480", "81", "145", "28", "NOT STEREOTAXIC SPACE" and "not a clinical diagnostic system" |
| PDF ↔ HTML parity | Per-page pixel diff at 1600 × 900 | mean 1.1–7.2 grey levels; ≤ 3.1 % pixels > 64 levels (largest on screenshot pages, from image resampling); all 10 pages inspected visually |
| PPTX structure | ZIP `testzip()`, python-pptx round trip | 85 entries, integrity OK; 10 slides; 1 full-bleed picture per slide (2560 × 1440 PNG, x = y = 0, w/h = slide size); 10 notes slides; alt text on all 10 images; document title set |
| PPTX notes | python-pptx | 10 notes slides, 527–2,208 characters each: timing cue, presenter script, factual detail, caveats and references |
| PPTX opens | Observed on the review machine | PowerPoint was running and its temporary owner file `~$NEUROVERSE_Submission_Presentation.pptx` appeared about one minute after the final build, which is how PowerPoint opens a deck; the deck was not driven through in PowerPoint by this QA. The owner file is not part of the deliverable. |
| References | Registry read, self-generated list | 36 entries copied verbatim from `src/research/referenceRegistry.ts`; 23 cited on slides 4, 5, 6 and 10; 28 journal articles (all with DOI) and 8 books (3 with DOI) |

**Deliberately avoided:** fabricated statistics, user or performance claims, testimonials, partnerships, clinical validation language, screenshots altered to show states the app does not produce, and claims that simplified models reproduce human intelligence or brain function.

---

## 5. Known notes and residual limits

1. **PPTX slides are full-bleed images** so that the editorial typography (Instrument Serif, DM Sans, IBM Plex Mono) renders identically on machines without those fonts. Speaker notes are native, editable text, as is alt text. To edit slide content, edit `source/deck.html` / `deck.css` and rebuild (`README.md`).
2. **No independent office-suite render.** The PPTX was not converted with LibreOffice/PowerPoint automation here; structure, notes, alt text and embedded images were validated programmatically; PowerPoint was seen to open the final file on the review machine after the build, but no slideshow was run. Check one full-screen slideshow before presenting.
3. **PDF text extraction of letter-spaced mono labels** yields wide spacing ("W A V E S") because Chromium writes each glyph with its tracking. The rendered pages are exact; body text extracts normally.
4. **Chromium-only rendering.** Layout checks, PDF and slide renders all use Playwright Chromium (1.66). Other browsers were not part of the QA for the presentation itself (the application's own browser QA is reported on slide 9).
5. **Three of the sixteen gallery screenshots are not on the slides** (`01-landing-page`, `03-memora-stdp`, `14-circuit-builder`); the cover carries the identity, and STDP and the Circuit Builder are described in copy and speaker notes. This is a curation choice: 13 genuine captures already fill the deck without crowding.
6. **Temporary PowerPoint owner file.** If PowerPoint is open, `~$NEUROVERSE_Submission_Presentation.pptx` (165 bytes) sits beside the deck. Do not commit it; it disappears when the deck is closed.
