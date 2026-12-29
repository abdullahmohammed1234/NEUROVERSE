# NEUROVERSE Design System — Scientific Editorialism

NEUROVERSE should feel like a sophisticated scientific instrument, a research publication, and a visualization studio at the same time. It must never feel like a generic dashboard, an admin template, a cryptocurrency app, a cyberpunk interface, a purple-and-black AI landing page, or a grid of statistic cards.

## 1. Principles

- **Editorial first.** Large serif headlines, numbered section markers, generous whitespace, and hairline rules carry the hierarchy. Data and labels are compact and precise.
- **One accent at a time.** Jade is the structural accent; signal orange is reserved for the active signal, primary emphasis, and key actions. They do not compete inside the same element.
- **Paper, not glow.** Surfaces are warm paper (`#F3F0E8`) in light mode and a deep graphite-teal reading room in dark mode. No neon colors, harsh gradients, glowing buttons, radial gradients, glassmorphism, dot grids, colorful borders, or heavy shadows.
- **Honesty is visible.** Status badges use plain words (`Available · M5`, `Preview open`, `In development`, `Outdated`, `Deterministic model`, `Seeded`, `Static · not data`, `Illustrative · not data`, `Schematic · not simulated`, `Educational summaries`, and in DISCOVERY `Imported · not recomputed`, `Recomputed`, `Archived`, `Engine output`, `Saved to library`). Color never carries meaning alone. NEUROSCAPE connection line styles (solid, dashed, dotted) are always paired with the type name in the legend and connection list.
- **Structure without cards.** Use hairlines, typography, and whitespace to group content. Avoid card-inside-card layouts.
- **Motion is restrained.** Interaction feedback is fast (150–200 ms color transitions). Decorative animation is avoided; the one ambient visualization stops for reduced motion and pauses off-screen.

## 2. Color tokens

Tokens are defined as CSS custom properties in `src/index.css`: light values on `:root`, dark values on `[data-theme='dark']`. They are exposed to Tailwind through `@theme inline`, so components write semantic utilities such as `bg-paper`, `text-ink-soft`, `border-line`, `text-jade-text`, `bg-orange-wash`.

| Token | Light | Dark | Typical use |
|-------|-------|------|-------------|
| `--paper` | `#F3F0E8` | `#101A1F` | Page background |
| `--paper-raised` | `#FAF8F2` | `#162329` | Raised panels, figure frames, control strips |
| `--paper-deep` | `#EAE5DA` | `#0B1317` | Hover fills, selected chips, quiet insets |
| `--ink` | `#18252B` | `#EAE5D9` | Primary text, primary buttons |
| `--ink-soft` | `#34464D` | `#C2CAC8` | Body copy on paper |
| `--ink-muted` | `#56666C` | `#92A2A3` | Labels, captions, metadata |
| `--line` | `#D6D0C2` | `#293A40` | Hairline dividers, panel borders |
| `--line-strong` | `#B3AC9C` | `#44585F` | Emphasized rules, secondary outlines |
| `--jade` | `#668C87` | `#7FA8A2` | Structural accent, brand mark, quiet marks |
| `--jade-text` | `#3A615C` | `#9CC0BA` | Jade text that must meet contrast |
| `--jade-wash` | `#DDE6E2` | `#1A2B2D` | Info badge fill |
| `--orange` | `#E58A55` | `#F0925C` | Signal accent, highlights, diagram signals |
| `--orange-text` | `#94491A` | `#F4A877` | Orange text on paper (eyebrow numbers, links) |
| `--orange-wash` | `#F5E2D4` | `#33241B` | "Illustrative" / draft badge fill |
| `--positive` / `--positive-wash` | `#3D6A4F` / `#DDE8DE` | `#93C3A1` / `#1A2A22` | Available states, current-run status, checks |
| `--warning` / `--warning-wash` | `#7A5716` / `#F1E5CC` | `#DDB069` / `#2E2718` | Draft notices, "not available yet" labels, outdated-result warnings |
| `--danger` / `--danger-wash` | `#94372F` / `#F3DCD7` | `#E58E85` / `#33201E` | Validation errors on parameter fields |
| `--focus` | `#B0541D` | `#F0925C` | 2px focus-visible outline |

### Dark theme

Dark mode is designed separately, not inverted. It uses a deep graphite-teal (`#101A1F`) instead of black, slightly raised teal-grey panels, warm paper-colored text (`#EAE5D9`), a lighter jade, and a softer orange. Figure plates use their own visualization tokens (`--viz-*`) so schematics stay readable in both themes without hard-coded colors.

### Contrast and accent rules

- Body and label text use `ink`, `ink-soft`, or `muted`; the muted values were chosen to keep readable contrast on paper in both themes.
- The raw jade and orange values are for marks, lines, fills, and diagrams. For small text in those colors, use `jade-text` and `orange-text`.
- Signal orange (`bg-orange`) is always paired with dark graphite text (`#18252B`) so the button stays legible in both themes.
- Badges pair text with tone; never show a status with a colored dot only.

## 3. Typography

| Role | Family | Weights loaded | Use |
|------|--------|----------------|-----|
| Display / editorial | **Instrument Serif** | 400, 400 italic | Page titles, lab names, pull quotes, figure titles in numbers |
| Interface | **DM Sans** | 400, 500, 600 | Body copy, navigation, buttons, forms |
| Measurement | **IBM Plex Mono** | 400, 500 | Eyebrows, badges, parameters, equations, axis ticks, node labels, status readouts |

Never use Inter, Geist, or Space Grotesk. Fonts are self-hosted through Fontsource (Latin subsets) and loaded in `src/main.tsx`.

Type practices:

- Hero and page titles use `clamp()` sizes with tight line-height (`0.92–1.0`) and slight negative tracking.
- `.label-mono` renders an 11px uppercase mono label with `0.14em` tracking for eyebrows and metadata. Badges use 10px.
- Italic Instrument Serif in jade adds emphasis to a single phrase in large headings (`Intelligence,`, `not answers.`).
- Body copy is 15–18px with `leading-relaxed`; long text columns stay under roughly 66–70 characters.
- Numerical values (parameters, plot ticks, node ids like `N-07`, `Fig. N-01a`) always use mono.

## 4. Spacing and layout

- Base unit: **4px**. Tailwind's default spacing scale is kept; use multiples of 4.
- Container widths: public pages `max-w-[1240px]`, text-heavy documents `max-w-[1200px]` or `max-w-[860px]`, workspace `max-w-[1440px]`.
- Horizontal padding: `px-5` on mobile, `sm:px-8` on public pages; `px-4 sm:px-6` in the workspace.
- Section rhythm: `py-16 sm:py-24` on the landing page; `py-12 sm:py-16` on secondary pages.
- Landing sections are stacked with `border-b border-line`; numbered eyebrows (`01 — Laboratories`) give the page a journal-like sequence.
- Grids vary span widths (for example 7/5, 4/4/4, 5/7, 6/6 in the ten-laboratory catalog) so the page never reads as a uniform card grid.
- Corner radii: `rounded-xs` (2px) for badges, `rounded-sm` (4px) for buttons, panels, and inputs, `rounded-md`/`rounded-lg` reserved for larger surfaces. Nothing is pill-shaped except status dots.

## 5. Elevation and surfaces

- Elevation comes from paper tints and hairline borders, not drop shadows.
- The only shadow is on the push-over drawer (`-16px 0 48px rgba(7,16,14,0.18)`), which sits above a 55% scrim.
- Figure plates use `.figure-plate` with `--viz-surface` as a flat background and a hairline border.
- No glassmorphism, no blurred translucent panels over content.

## 6. Icons

- **UI icons** (`src/components/ui/Icon.tsx`): 24px grid, 1.6px stroke, round caps and joins, `currentColor`, `aria-hidden`. Includes arrows, chevrons, close, menu, theme (sun/monitor/moon), playback (play/pause/reset), activity, layers, grid, book, document, flask, info, check, home, external link.
- **Laboratory icons** (`src/components/ui/LabIcon.tsx`): custom 32px line drawings, 1.5px stroke, one per laboratory (neuron, engram loop, layered network, accumulation trace, interrupted pulse, brain outline, oscillation, molecule, flask, open book), with small solid nodes for emphasis.
- **Brand mark**: a six-node constellation with a jade node and an orange active node; reused in the favicon.
- No emojis as icons. No decorative sparkles or meaningless iconography.

## 7. Components

- **Button** (`Button.tsx`): variants `primary` (ink fill, paper text), `secondary` (hairline outline), `ghost`, `accent` (signal orange with graphite text); sizes `sm` (40px min height), `md` (44px), `lg` (48px). Disabled state reduces opacity to 45% and blocks the pointer. `ButtonLink` applies the same classes to router links.
- **Badge** (`Badge.tsx`): mono uppercase 10px with optional status dot; tones `positive`, `neutral`, `warning`, `info`, `orange`. Always includes text.
- **FigureFrame** (`FigureFrame.tsx`): framed scientific plate with a mono header strip (figure ID, title, optional aside badge), a `.figure-plate` body, and an optional caption. Used for the hero field, schematics, circuit, 3D view, the LIF plots, and reference plates. Empty states before a run use the same plate with a short explanation instead of data.
- **Drawer** (`Drawer.tsx`): right push-over dialog. Closes on Escape or backdrop click, traps Tab focus, locks page scroll, focuses the close button on open, and returns focus to the trigger on close. Animates in 220ms; reduced motion removes the animation.
- **PageIntro**: editorial header for secondary pages (optional index, eyebrow, serif title, lede, extra content).
- **ExperimentWorkspace** (`components/scientific/`): reusable region layout for all laboratory experiments — header with status and action controls (Run / Reset, plus `Run single trial` / `Run N trials` in COGNITION, or Run / Pause / Reset for LIF playback), region 01 Visualization, region 02 Parameters, region 03 Results, optional side panel (`sidePanel`, `sidePanelTitle`, `sidePanelIndex`; all model workspaces use it for the run record and history), region 04 Scientific notes. Region headings are `<h2>` landmarks with `aria-labelledby`. NEUROSCAPE is the exception: it is an explorer, not an experiment, so it has no Run/Reset header and no record/history side panel.
- **LabNumberField** (`LabNumberField.tsx`): shared numeric field with a mono symbol label, unit, and inline validation message, used by the MEMORA, WAVES, NEUROSYNTH, and COGNITION parameter controls. Sliders and segmented button groups (for example update mode, window function, filter mode, input train mode, activation, dataset) follow the same rules as the LIF controls.
- **RunRecordCard** (`RunRecordCard.tsx`): the shared run-record facts list used in the side panel next to `LabHistoryPanel`; shows model ID and version, parameters, initial conditions, seed/determinism note, settings, and reopen status, or an honest empty placeholders state before a run.
- **NEUROGENESIS instrument controls** (`LifControls.tsx`): paired number field and unit-shown range slider with mono symbols and values, protocol segmented buttons (`aria-pressed`), inline validation under the field, an error summary with `role="status"`, and Restore defaults. `.nv-range` styles the range input with a flat ink/jade track and square thumb; values are not shown twice (each field has one visible value).
- **LIF plots** (`LifPlots.tsx`): SVG figures drawn only from computed results with D3-scaled axes, hairline grid/reference lines (threshold, resting), spike markers, an accessible `<title>`/`<desc>` and figure caption; trace playback reveals the computed polyline with a clip width rather than redrawing different data.
- **History panels** (`HistoryPanel.tsx` for NEUROGENESIS; `LabHistoryPanel.tsx` for MEMORA, NEUROSYNTH, COGNITION, WAVES, NEUROPATH, and NEUROCHEM): run-record facts in a compact definition list, a chronological run list (newest first) with Reopen, Compare (two runs of the same model), Remove, and Clear history, plus comparison and configuration-difference tables. The panel header states the storage policy: `up to 12 kept per model · 36 total`. `LabHistoryPanel` takes an adapter that selects one model's entries from the shared store and formats its metrics and differences. Selected comparison rows use hairline rules, not cards; wide comparison tables scroll inside their container on phones.
- **MEMORA workspace** (`MemoraWorkspace.tsx`): a slim raised section bar with three text buttons (Synaptic plasticity, Associative memory, Memory research notes) using `aria-pressed`. Only the active section is mounted. STDP figures (`StdpPlots.tsx`) show the learning-window curve, the pre/post spike timeline, and the recorded weight trace; the live single-pair figures withdraw honestly when the rule parameters are invalid. The pair-by-pair protocol table is shown from the `md` breakpoint (`stdp-pair-table`); below `md` it becomes a compact stacked list (`stdp-pair-list`, items `stdp-pair-item`) with pair number, classification, pre → post times, Δt, Δw, and weight before → after with clipping — same information, no horizontal scroll. The associative-memory figures (`HopfieldGrid.tsx`) show target, cue, and retrieved patterns with corrupted bits marked in orange, plus the energy trace. Both labs show a record region and a `LabHistoryPanel` in the side panel.
- **NEUROSYNTH workspace** (`NeurosynthWorkspace.tsx`, `NeurosynthPlots.tsx`, `NeurosynthControls.tsx`): a raised header strip with a `NEUROSYNTH sections` navigation group of three buttons using `aria-pressed` (Artificial network, Spiking network, Rate vs timing). Only the active section is mounted. Schematic figures use the visualization tokens: loss curve over epochs, a 33 × 33 decision-boundary grid with training-sample markers, input/output spike raster, membrane-potential traces with a threshold reference line and reset tick, synaptic current traces, and the rate/timing plot with the selected observation window. Each section has its own honest empty state, record, `LabHistoryPanel`, and notes.
- **COGNITION workspace** (`CognitionWorkspace.tsx`, `CognitionPlots.tsx`): one `ExperimentWorkspace` with `Run single trial` and `Run N trials` actions. `EvidenceTrajectoryPlot` shows trial-1 evidence, boundaries ±a, starting evidence, a decision-time (jade) plus non-decision-time (orange) bar, and the decision marker; `DdmDistributionsPlot` shows two histograms (18 bins each) of reaction time and decision time for completed trials only, with the timeout count stated in the plot’s accessible label and an explicit “No completed trials” message when every trial timed out. Choice counts and proportions are shown as metric cards with text; timeouts are named in text (`Timeout`) and excluded from time statistics. The multi-trial trial table scrolls inside its container on phones.
- **NEUROPATH workspace** (`NeuropathWorkspace.tsx`, `BasalGangliaPlots.tsx`, `BasalGangliaControls.tsx`): one `ExperimentWorkspace` with a preset strip (`bg-preset-<id>` buttons with `aria-pressed`), an effective dopamine-factor readout, and a selected-population combobox. `PopulationActivityPlot` draws seven time series with jade/orange/ink visualization tokens; the selected population is full-weight and the others are dimmed, and legend buttons (`bg-legend-<id>`) double as selectors. `EffectiveConnectivityDiagram` is an SVG graph with seven nodes (`bg-node-<id>`) and eleven weighted edges (`bg-edge-<id>`): jade for positive weights, orange for negative, line weight scaled by |w|, incident edges highlighted for the selected population. `SelectedPopulationPlot` carries a peak marker and a dashed mean line. An amber caution strip states the educational scope and that the model is not a model of Parkinson's disease.
- **NEUROSCAPE workspace** (`NeuroscapeWorkspace.tsx`, lazy `BrainViewer3D.tsx`): an explorer header with available badge and schematic caveat; a full-width figure frame (`ns-3d-frame`) holding either the lazy React Three Fiber scene or a fallback panel (`ns-3d-fallback`), with camera buttons (Zoom in, Zoom out, Reset view). Below, a two-column layout: an accessible region navigator (search, group select, count, region buttons) and a region detail card; then a three-item connection-type legend (solid jade = anatomical, dashed orange = simplified educational pathway, dotted grey = functional association) above the grouped connection list (`ns-connections-list`); then the five guided-path buttons and the active path's steps. The 3D scene uses a procedural folded cortical shell with four lobe labels, a shaped cerebellum and tapered brainstem, and coarse deep-structure volumes that appear when a deep region or connection is selected; highlighted connections use curved tube geometry (`CatmullRomCurve3`), coloured jade/orange/grey by connection type (the 3D tubes are solid; the legend and lists use solid, dashed, and dotted line samples). It renders on demand, disposes geometry, and reads the same `--viz-*` tokens in both themes.
- **NEUROCHEM workspace** (`NeurochemWorkspace.tsx`, `NeurochemProfiles.tsx`, `NeurochemPlots.tsx`): an ARIA tab bar (`Transmission model`, `Neurotransmitter profiles`, `Receptors & signalling`) with a raised active underline. The model tab is an `ExperimentWorkspace` with a preset strip (`nc-preset-<id>`), controls, and three aligned plot panels sharing the time axis (`nc-release-panel`, `nc-concentration-panel`, `nc-occupancy-panel`) with pulse guides and the dashed \(\theta = 0.5\) line, plus a recovery plot (`nc-decay-plot`) with a 50% guide and marker. The profiles tab uses a six-button profile grid (`nc-profile-tab-<id>`) and a two-column article (narrative on the left; receptor-family boxes with ionotropic/metabotropic badges, nuance notes, and references on the right). The receptors tab shows two mode cards (`nc-receptor-mode-<mode>`) with wrapping timescale labels and a wide qualitative SVG schematic (`nc-receptor-schematic`) inside an `overflow-hidden` frame so it scales down on phones instead of overflowing.
- **Navigation**: sticky public header (wordmark, primary nav, theme toggle, "Open workspace", mobile menu button); site footer with Explore / NEUROVERSE / Legal groups; workspace header (mark, laboratory switcher, status badge, theme toggle); mobile bottom dock (Laboratories expandable panel, Workspace, Theme cycle).
- **ReferenceList**: numbered citations with DOI links opening in a new tab and a screen-reader note.
- **Reference plates** (`ReferencePlates.tsx`): the neuron schematic, membrane circuit, and lazy 3D view remain labeled static/illustrative schematics inside Scientific notes.

## 8. Motion

- Color transitions: 150–160ms. Drawer: 220ms slide, 180ms scrim fade, using `--ease-editorial` (`cubic-bezier(0.2, 0.7, 0.2, 1)`). Bottom-dock lab panel: 420ms rise.
- Under `prefers-reduced-motion: reduce`, CSS transitions and animations drop to 0.01ms, smooth scrolling is disabled, and the landing neural field renders a still frame instead of running.
- The landing neural field is the only ambient animation. Its activity is sparse and bounded, it pauses when off-screen or when the tab is hidden, and it never runs for reduced motion. It is illustrative and labeled as such.
- LIF trace playback is a separate 2.5 s reveal of already-computed results (requestAnimationFrame + SVG clip width), never part of the numerical computation. Pause/Resume only controls this reveal; the computed numbers never change. Under `prefers-reduced-motion: reduce`, the complete trace appears immediately and no reveal frames are requested.
- The NEUROSCAPE 3D viewer does not auto-rotate at all and renders on demand. Under `prefers-reduced-motion: reduce`, camera zoom and rotation changes apply immediately without easing; user-driven dragging still works.
- Tabs, buttons, and links give immediate visual feedback.

## 9. Accessibility

- Skip link (`Skip to content`) is the first focusable element on every layout and points to `<main id="main-content">`.
- Visible focus: global `:focus-visible` outline, 2px `var(--focus)` with 3px offset.
- Touch targets: primary actions are 44–48px; compact header controls are 36–40px; mobile dock buttons are 64px tall; lab rows are at least 44–48px.
- Landmarks: `<header>`, `<nav aria-label>`, `<main>`, `<footer>`, `<aside>`, `<section aria-labelledby>`; exactly one `<h1>` per page.
- Drawer implements `role="dialog"`, `aria-modal="true"`, Escape close, focus trap, scroll lock, and focus return.
- Figure tabs implement the ARIA tabs pattern (roving `tabIndex`, ArrowLeft/ArrowRight/Home/End, `aria-selected`, `aria-controls`, labeled `tabpanel`).
- The mobile dock toggle uses `aria-expanded` and `aria-controls`; theme buttons use `aria-pressed` inside a labeled group; live status text uses `role="status" aria-live="polite"`.
- Schematics and computed plots carry `<title>`, `<desc>`, and accessible names; each plot has a text summary of its computed content; the decorative icons are `aria-hidden`.
- Parameter number fields are labeled inputs with units; sliders have distinct accessible names (`<label> slider`); validation errors are attached to fields and summarized in a `role="status"` region; protocol buttons expose `aria-pressed`. Disabled Run/Pause/Reset states are explained by visible status text.
- Playback status (Simulation complete, Playback paused, Outdated result) is announced with `role="status"`; color is never the only signal for outdated results (badge text and banner accompany the dimmed plots). The MEMORA and NEUROSYNTH section switchers expose their active state with `aria-pressed`, and Hopfield cue/retrieved differences are described in text (bit errors, verdict) as well as marked in the grid. The WAVES synthetic label and the “Not recalled” verdict are plain text. The STDP compact pair list and the desktop table never appear at the same time; both carry the same values. Timeout rows in the DDM trial table are labelled `Timeout` in text, not by color alone.
- Overflow containment: plots and tab strips (for example the NEUROCHEM section tabs) scroll horizontally inside their own container without causing page overflow; the NEUROCHEM receptor-mode timescale label wraps instead of forcing a single nowrap line at 360 px; the NEUROSCAPE schematic scales with its frame (`viewBox` + `w-full`). Content reflows to one column on phones; long workspace headings scale with `clamp()`. The STDP pair table switches to its list layout below 768 px. Page horizontal overflow is checked in the browser tests at 360, 390, 430, 768, and 1280 px for every open laboratory, in the workspace’s light or dark theme.

## 10. Do and do not

**Do**

- Lead with typography, hairlines, and whitespace.
- Keep one accent per element and let status text state the truth.
- Show the figure ID, title, and whether the figure is schematic, illustrative, or planned.
- Use mono for anything measured, numbered, or computed.
- Keep controls visibly disabled with an explanation until they work.
- Separate computation from presentation: show the real computed result, and use animation only as a reveal of that result.
- Mark stale results clearly as outdated instead of silently reusing them.

**Do not**

- Introduce pure white page backgrounds, neon or glowing elements, gradients, dot grids, or glass panels.
- Nest bordered cards inside bordered cards.
- Use emojis, sparkle icons, or meaningless iconography.
- Add fake controls, fake search, fake data, or animation that suggests computation that is not happening.
- Hard-code theme colors in components; use semantic tokens.
- Use Inter, Geist, or Space Grotesk.
