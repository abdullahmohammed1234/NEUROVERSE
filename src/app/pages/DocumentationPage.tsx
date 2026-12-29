import { Badge } from '@/components/ui/Badge';
import { PageIntro } from '@/components/ui/PageIntro';
import { usePageTitle } from '@/hooks/usePageTitle';
import { ROADMAP } from '@/research/roadmap';

const CODE_BLOCKS = [
  {
    title: 'Install and run',
    code: `npm install\nnpm run dev`,
  },
  {
    title: 'Check the project',
    code: `npm run typecheck\nnpm test\nnpm run build\nnpm run test:e2e`,
  },
] as const;

const LAYERS = [
  {
    name: 'Application layer',
    path: 'src/app, src/components, src/stores, src/hooks',
    body: 'Routing, layouts, navigation, workspace shell, global preferences, shared multi-laboratory run history, the separate DISCOVERY experiment library, M6 sweep library, M10 protocol library, M9 challenge progress, and laboratory discovery.',
  },
  {
    name: 'Scientific engine',
    path: 'src/engine',
    body: 'Model contracts, validation, experiment configuration, reproducibility records, the model registry, and the registered models (LIF neuron, pair-based STDP, Hopfield associative memory, artificial feedforward network, current-based spiking network, rate-versus-timing comparison, drift diffusion model, WAVES synthetic signal analysis, reduced basal ganglia rate network, and release–clearance–receptor occupancy). No React imports.',
  },
  {
    name: 'Research layer',
    path: 'src/research',
    body: 'Checked scientific references, model explanations, assumptions, limitations, provenance, NEUROSCAPE anatomy data, M6–M13 parameter metadata/sweep/protocol/comparison/report logic, and the grounded NEUROGUIDE guide content.',
  },
  {
    name: 'Visualization layer',
    path: 'src/components/visualization, src/components/scientific',
    body: 'Canvas schematics, SVG figures, D3-scaled plots, and lazy-loaded Three.js views. Rendering stays separate from computation.',
  },
] as const;

const MODEL_STEPS = [
  'Create a module for the model and implement SimulationModel: validate, initialize, step, getResults, plus parameters, references, and limitations.',
  'Keep step pure: return a new state and never mutate the input. Use only the seeded generator for randomness.',
  'Validate parameters in validate() and return a ValidationResult with clear issue paths.',
  'Add any new references to the research registry after checking them against the source.',
  'Register the model once in the model registry with its laboratory ID and version.',
  'Record every run with createReproducibilityRecord so parameters, seed, settings, references, and limitations travel with the result.',
] as const;

export default function DocumentationPage() {
  usePageTitle('Documentation');

  return (
    <>
      <PageIntro
        index="05"
        eyebrow="Documentation"
        title={
          <>
            How NEUROVERSE is <em className="italic text-jade-text">put together.</em>
          </>
        }
        lede="A short guide for running the project, reading its architecture, and how scientific models plug into it. Full documents live in the docs folder of the repository."
      />

      <div className="mx-auto w-full max-w-[1200px] px-5 py-12 sm:px-8 sm:py-16">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-8">
            <section aria-labelledby="commands-heading">
              <h2 id="commands-heading" className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink">
                Run it locally
              </h2>
              <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
                NEUROVERSE runs fully in the browser. It needs Node.js 20 or newer and no backend,
                database, or API keys.
              </p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {CODE_BLOCKS.map((block) => (
                  <div key={block.title} className="overflow-hidden rounded-sm border border-line bg-raised">
                    <p className="label-mono border-b border-line px-4 py-2.5 text-muted">{block.title}</p>
                    <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[13px] leading-6 text-ink">
                      <code>{block.code}</code>
                    </pre>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Browser tests use Playwright. If no browser is installed yet, run{' '}
                <code className="font-mono text-ink-soft">npx playwright install chromium</code> once
                before <code className="font-mono text-ink-soft">npm run test:e2e</code>.
              </p>
            </section>

            <section aria-labelledby="layers-heading" className="mt-12">
              <h2 id="layers-heading" className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink">
                Four layers, kept apart
              </h2>
              <ol className="mt-5 divide-y divide-line border-y border-line">
                {LAYERS.map((layer) => (
                  <li key={layer.name} className="grid gap-x-6 gap-y-1.5 py-5 sm:grid-cols-[11rem_1fr]">
                    <div>
                      <h3 className="font-display text-2xl leading-tight text-ink">{layer.name}</h3>
                      <p className="mt-1 break-words font-mono text-[11px] text-muted">{layer.path}</p>
                    </div>
                    <p className="max-w-[58ch] text-[0.9375rem] leading-relaxed text-ink-soft">{layer.body}</p>
                  </li>
                ))}
              </ol>
              <p className="mt-4 max-w-[74ch] text-sm leading-relaxed text-ink-soft">
                The full architecture note is in{' '}
                <span className="font-mono text-xs text-ink-soft">docs/architecture/overview.md</span>.
                The extension pattern for future models is in{' '}
                <span className="font-mono text-xs text-ink-soft">
                  docs/architecture/model-extension-pattern.md
                </span>
                .
              </p>
            </section>

            <section aria-labelledby="model-heading" className="mt-12">
              <h2 id="model-heading" className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink">
                Adding a scientific model
              </h2>
              <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
                Ten registered models implement the contract: the leaky
                integrate-and-fire neuron (<span className="font-mono text-xs text-ink-soft">neurogenesis-lif</span>, v1.0.0)
                in NEUROGENESIS; pair-based STDP (<span className="font-mono text-xs text-ink-soft">memora-stdp</span>, v1.0.0)
                and the Hopfield associative memory (<span className="font-mono text-xs text-ink-soft">memora-hopfield</span>, v1.0.0)
                in MEMORA; the artificial feedforward network (<span className="font-mono text-xs text-ink-soft">neurosynth-artificial-network</span>, v1.0.0),
                current-based spiking network (<span className="font-mono text-xs text-ink-soft">neurosynth-spiking-network</span>, v1.0.0),
                and rate-versus-timing comparison (<span className="font-mono text-xs text-ink-soft">neurosynth-rate-vs-timing</span>, v1.0.0)
                in NEUROSYNTH; the drift diffusion model (<span className="font-mono text-xs text-ink-soft">cognition-ddm</span>, v1.0.0)
                in COGNITION; synthetic signal analysis (<span className="font-mono text-xs text-ink-soft">waves-synthetic-spectrum</span>, v1.0.0)
                in WAVES; the reduced basal ganglia rate network (<span className="font-mono text-xs text-ink-soft">neuropath-basal-ganglia</span>, v1.0.0)
                in NEUROPATH; and the release–clearance–receptor occupancy model (<span className="font-mono text-xs text-ink-soft">neurochem-release-occupancy</span>, v1.0.0)
                in NEUROCHEM. NEUROSCAPE is an anatomy explorer and intentionally registers no simulation model. DISCOVERY is the research environment over the same ten models, including M6 Parameter Lab, M9 NeuroChallenges, M10 Experiment Designer, M11 Comparison Studio, and M12 Research Report Studio; WAVES adds the M8 Signal Lab, NEUROSYNTH the M7 Network Playground, and NEUROSCAPE the M13 NEUROATLAS enhancements. NEUROGUIDE explains the models and laboratories from curated data, actual metadata, anatomy data, and the verified reference registry. None adds a new scientific model. Each workspace registers its own models when its lazy chunk loads. Every model follows the same six steps:
              </p>
              <ol className="mt-5 space-y-4">
                {MODEL_STEPS.map((step, index) => (
                  <li key={step} className="grid grid-cols-[2rem_1fr] gap-x-2">
                    <span className="label-mono pt-1 text-orange-text">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <p className="max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">{step}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <aside className="min-w-0 lg:col-span-4">
            <div className="rounded-sm border border-line bg-raised p-5 sm:p-6">
              <p className="label-mono text-muted">Project documents</p>
              <ul className="mt-3 space-y-2 font-mono text-xs leading-relaxed text-ink-soft">
                <li>README.md</li>
                <li>docs/architecture/overview.md</li>
                <li>docs/architecture/model-extension-pattern.md</li>
                <li>docs/design/design-system.md</li>
                <li>docs/science/scientific-integrity.md</li>
                <li>docs/science/lif-neuron-model.md</li>
                <li>docs/science/stdp-model.md</li>
                <li>docs/science/associative-memory.md</li>
                <li>docs/science/synthetic-neural-signals.md</li>
                <li>docs/science/neurosynth-artificial-network.md</li>
                <li>docs/science/neurosynth-spiking-network.md</li>
                <li>docs/science/rate-vs-spike-coding.md</li>
                <li>docs/science/drift-diffusion-model.md</li>
                <li>docs/science/basal-ganglia-rate-model.md</li>
                <li>docs/science/brain-anatomy-connectivity.md</li>
                <li>docs/science/neurotransmission-model.md</li>
                <li>docs/science/model-catalog.md</li>
                <li>docs/experiments/experiment-schema.md</li>
                <li>docs/experiments/research-tools.md</li>
                <li>docs/experiments/reproducibility.md</li>
                <li>docs/neuroguide/scientific-companion.md</li>
              </ul>
            </div>

            <div className="mt-6 rounded-sm border border-line p-5 sm:p-6">
              <p className="label-mono text-muted">Milestone status</p>
              <ol className="mt-3 divide-y divide-line">
                {ROADMAP.map((milestone) => (
                  <li key={milestone.id} className="flex items-start gap-3 py-3">
                    <span className="label-mono w-6 shrink-0 pt-0.5 text-orange-text">{milestone.id}</span>
                    <span className="min-w-0 flex-1 text-sm leading-snug text-ink-soft">
                      {milestone.title}
                    </span>
                    <Badge tone={milestone.status === 'complete' ? 'positive' : 'neutral'}>
                      {milestone.status === 'complete' ? 'Done' : 'Planned'}
                    </Badge>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
