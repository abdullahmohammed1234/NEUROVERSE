# NEUROVERSE — NeuroQuest Submission Presentation

Submission deck for **NEUROVERSE — The Science of Intelligence, Explored.**, entered in **NeuroQuest — Exploring the Science of the Mind**, hosted by **GlobalInnovationLeague**.

- Repository: https://github.com/abdullahmohammed1234/NEUROVERSE
- Deck: 10 slides, 16:9, warm-paper scientific editorial design with dark cover, architecture and closing slides.
- Built from the completed project; every number, capability and excerpt on the slides is verified against the repository and `submission/*.md`.

## Contents

| Path | What it is |
|---|---|
| `NEUROVERSE_Submission_Presentation.pptx` | Final deck, 10 slides, 13.333 × 7.5 in. Each slide is one full-bleed 2560 × 1440 render, with native speaker notes and alt text. |
| `NEUROVERSE_Submission_Presentation.pdf` | Final deck as a 10-page vector PDF (1200 × 675 pt per page), fonts embedded, screenshots at native resolution. |
| `SLIDE_REVIEW.md` | Slide-by-slide quality review: purpose, evidence, issues found and fixed, final checks, known limits. |
| `REFERENCES.md` | 36 scientific references copied from the application's reference registry, with a per-slide citation map. |
| `source/` | Editable source: `deck.html`, `deck.css`, diagrams + generators, fonts, `content.cjs`, `build.cjs`, `qa.cjs`, `package.json`, and `renders/` previews. |
| `source/renders/slide-01.png` … `slide-10.png` | 1600 × 900 previews of the final slides. |

## The story in ten slides

| # | Slide | What it establishes | Main evidence |
|---|---|---|---|
| 01 | Cover | Identity, event, positioning | Original connectome illustration; title and tagline; repository URL |
| 02 | The Inspiration | Why static neuroscience is hard to learn from | Four original scale illustrations (neuron, synapse, memory, cognition), labelled schematic |
| 03 | Introducing NEUROVERSE | Ten integrated laboratories in five groups, one registry/engine/record/guide | Laboratory grid with real lab numbers, scope tags and integration notes |
| 04 | Exploring Neural Foundations | LIF neurons, spiking vs ANN, rate vs timing, STDP, Hopfield memory | Screenshots 02, 05, 04; equations; footer sources |
| 05 | From Cognition to Brain Systems | Drift diffusion, basal ganglia rate circuit + Circuit Builder, 3D schematic brain | Screenshots 06, 07, 08; limits strip for all three labs |
| 06 | Signals and Neurochemistry | Synthetic EEG-like signals, multichannel analysis, release–clearance–occupancy | Screenshots 09, 13, 10; equations; footer sources |
| 07 | Experimentation and Reproducibility | Structured experiments, sweeps, comparison, reproducible packages, deterministic guide | Screenshots 11, 12, 15, 16; package and reproducibility facts |
| 08 | Engineering and Architecture | Pure engine, registry, adapters, storage, passive view layer; browser-first | Original architecture diagram; real stack versions |
| 09 | Engineering Quality and Challenges | 480/480 Vitest · 81/81 Playwright dev · 81/81 preview · 145 axe scans, 0 violations · 28 mobile captures | Metrics with scope note; five challenge → response rows |
| 10 | Impact, Limitations and What's Next | Audiences, next directions, scientific qualification, closing identity | Qualification panel, selected references, closing lockup, repository URL |

Speaker notes on every slide give a timing cue, a presenter script, verified technical details, caveats and citations. They are visible in PowerPoint's notes pane and in the PPTX's `notesSlides`.

## Visual system

- **Palette:** warm paper `#F3F0E8`, graphite `#18252B`, neural jade `#668C87`, signal orange `#E58A55`; deep dark surface `#101A1F` on slides 1, 8 and 10.
- **Type:** Instrument Serif for editorial headings; DM Sans for body text; IBM Plex Mono for eyebrows, equations, tags, metrics and captions.
- **Fonts:** Instrument Serif (400, 400 italic), DM Sans (400–700) and IBM Plex Mono (400–600), copied from the project's `@fontsource` packages into `source/assets/fonts/` (9 WOFF2 files, SIL Open Font License 1.1). The slides load them from disk; the PDF embeds subsets; the PPTX renders carry the type as pixels.
- **Layout:** fixed 1600 × 900 canvas; 80 px margins; shared header structure; footer hairline, sources line and `NN / 10` folio; alternating light editorial spreads with three dark moments (cover, architecture, closing).
- **Photography rule:** no stock imagery. The only non-screenshot artwork is original SVG (cover connectome, four scale illustrations, architecture diagram), each labelled as schematic or presentation-scale.

## Assets and provenance

**Application screenshots (13 of the 16 genuine captures in `submission/screenshots/`).**
`source/deck.html` references them in place by relative path (`../../screenshots/…`), so nothing is copied or altered:

| Slide | Screenshots |
|---|---|
| 4 | `02-neurogenesis.png`, `05-neurosynth.png`, `04-memora-hopfield.png` |
| 5 | `06-cognition.png`, `07-neuropath.png`, `08-neuroscape.png` |
| 6 | `09-waves.png`, `13-signal-lab.png`, `10-neurochem.png` |
| 7 | `11-discovery.png`, `12-parameter-lab.png`, `15-research-packages.png`, `16-neuroguide.png` |

All are genuine 1440 × 1000 Playwright captures of the production preview build, as documented in `submission/SCREENSHOT_GUIDE.md`. They are scaled only, at their native 1.44 aspect ratio. Not shown on the slides: `01-landing-page.png` (its identity work is echoed on the cover), `03-memora-stdp.png` and `14-circuit-builder.png` (STDP and the Circuit Builder are described in copy and notes).

**Custom diagrams (`source/diagrams/`).** All are original, deterministic SVGs built by the scripts beside them, with embedded font subsets so they render in `<img>`, standalone and in the PDF:

| File | Generator | Use |
|---|---|---|
| `cover-connectome.svg` | `generate-cover.cjs` | Slide 1 cover illustration — labelled "SCHEMATIC ILLUSTRATION — NOT ANATOMICAL DATA" |
| `scale-neuron.svg`, `scale-synapse.svg`, `scale-memory.svg`, `scale-cognition.svg` | `generate-scales.cjs` | Slide 2 four scales — labelled "SCHEMATIC ILLUSTRATIONS — NOT EXPERIMENTAL DATA" |
| `architecture-slide.svg` | `generate-architecture.cjs` | Slide 8 architecture diagram — presentation-scale redraw of the documented architecture; the full editorial version is `submission/assets/architecture-diagram.png` |

**Facts and metrics.** `submission/README.md` (§12 final audit), `submission/FEATURES.md`, `submission/SCIENTIFIC_METHODOLOGY.md`, `submission/ARCHITECTURE.md`, `submission/LIMITATIONS.md`, `src/research/referenceRegistry.ts`, and the repository's `package.json` and build output.

## How the deck is built

```
source/deck.html + deck.css + assets/fonts + diagrams/*.svg
        │  (../../screenshots/*.png referenced in place)
        ▼
Playwright Chromium  ──►  2560×1440 slide PNGs  ──►  pptxgenjs  ──►  NEUROVERSE_Submission_Presentation.pptx
        │                  (speaker notes + alt text from content.cjs)
        ├─────────────►  page.pdf()  ─────────────────────────────►  NEUROVERSE_Submission_Presentation.pdf
        └─────────────►  1600×900 previews  ───────────────────────►  source/renders/slide-NN.png
```

- The PDF is printed from the same DOM as the slide renders, so it is vector text (selectable, searchable) with embedded fonts and native-resolution screenshots.
- The PPTX puts one full-bleed 16:9 image on each slide so the typography and layout survive on any machine; speaker notes and alt text are native PowerPoint content. To change wording or visuals, edit the HTML/CSS and rebuild.
- Output is deterministic apart from PNG/PDF byte-level timestamps (image contents and layout are fixed).

## Editing and rebuilding

Requirements: Node.js 20+, the project's dependencies (`playwright` 1.66.x is already in the repository's `node_modules`) and `pptxgenjs` 4.x.

```bash
cd submission/presentation/source
npm install                      # playwright + pptxgenjs (uses the repo's Playwright if hoisted)
npx playwright install chromium  # only if Chromium is not already installed for Playwright

npm run diagrams                 # regenerate the six SVG diagrams
node qa.cjs                      # layout self-check: fonts, images, bounds, clipping, page errors
npm run build                    # writes the .pptx and .pdf to submission/presentation/ and previews to source/renders/
```

- `deck.html` can also be opened directly in Chromium for reviewing; keep the folder depth so `../../screenshots/` resolves.
- `content.cjs` holds the deck metadata, speaker notes and alt texts (one entry per slide).
- `qa.cjs` writes its renders to the OS temp folder by default; pass an output folder as the first argument to keep them elsewhere.
- Rebuilding overwrites the deck files. Close PowerPoint first if the deck is open (PowerPoint holds a lock and shows a temporary `~$NEUROVERSE_Submission_Presentation.pptx` owner file beside it).

## Verification performed

| Area | Result |
|---|---|
| Layout self-check (`node source/qa.cjs`) | QA PASSED — 9 fonts loaded, 0 bad images, 0 issues on slides 01–10, 0 page errors |
| Visual inspection | All 10 HTML slides, all 10 PDF pages and sample PPTX-embedded slide images (slides 1, 5, 9) inspected |
| PDF | 10 pages at 1200 × 675 pt; 0 replacement characters; keyword probes found; fonts embedded; per-page pixel diff against the HTML previews: mean 1.1–7.2 grey levels, ≤ 3.1 % pixels > 64 levels |
| PPTX | ZIP integrity OK; 10 slides at 13.333 × 7.5 in; one full-bleed 2560 × 1440 PNG per slide; 10 notes slides (527–2,208 chars); alt text on all 10 images; document title set |
| PowerPoint | PowerPoint was running and its owner file for the final PPTX appeared just after the build, so the file was opened in PowerPoint on the review machine; no PowerPoint/LibreOffice render or slideshow pass was run here |

Details, fixes and residual limits are in `SLIDE_REVIEW.md`.

## Notes

- **Nothing was committed.** `submission/presentation/` is new and untracked in the repository working tree; existing documentation and screenshots were not modified.
- **Scientific boundary.** NEUROVERSE uses simplified computational representations of biological mechanisms. It is an educational and experimentation environment — not a clinical diagnostic system and not a validated replacement for experimental neuroscience. The 480/480, 81/81, 81/81, 145 and 28 figures are engineering verification results, not scientific validation.
- **References.** `REFERENCES.md` reproduces the application's reference registry verbatim (36 entries); 23 are cited on the slides or in the speaker notes. The works ground the concepts and are not an empirical validation of the platform.
