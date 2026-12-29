import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { LabIcon } from '@/components/ui/LabIcon';
import { NeuralFieldCanvas } from '@/components/visualization/NeuralFieldCanvas';
import { usePageTitle } from '@/hooks/usePageTitle';
import { getLaboratory, listLaboratoriesByAvailability } from '@/laboratories/registry';
import { SCIENTIFIC_PRINCIPLES } from '@/research/principles';
import type { LaboratoryDefinition, LaboratoryId } from '@/types/laboratory';

const FEATURED_EXPERIMENTS: readonly { laboratoryId: LaboratoryId; experimentIndex: number }[] = [
  { laboratoryId: 'neurogenesis', experimentIndex: 0 },
  { laboratoryId: 'memora', experimentIndex: 0 },
  { laboratoryId: 'waves', experimentIndex: 0 },
  { laboratoryId: 'cognition', experimentIndex: 0 },
  { laboratoryId: 'neurochem', experimentIndex: 0 },
  { laboratoryId: 'neuropath', experimentIndex: 0 },
];

const WORKSPACE_NOTES: Partial<Record<LaboratoryId, string>> = {
  neurogenesis: 'Runnable LIF neuron model. Simulated output, computed in your browser.',
  memora: 'Two runnable models: pair-based STDP and Hopfield associative memory. Simulated output.',
  neurosynth: 'Three runnable models plus the M7 Network Playground for real forward, backward, and training inspection. Simulated output.',
  cognition: 'Runnable drift diffusion model. Simulated trials, not human data.',
  neuropath: 'Runnable reduced basal ganglia rate circuit. Deterministic simulation, not a clinical model.',
  neuroscape: 'Anatomy explorer, not a simulation. M13 adds keyboard region selection, filters, tours, and contextual links.',
  waves: 'Synthetic signals only. M8 Signal Lab adds multi-channel mixing, decomposition, filtering, and event demos. Not EEG.',
  neurochem: 'Runnable release–clearance–occupancy model with teaching profiles. Model units (a.u.).',
  discovery: 'Experiment Studio plus M6–M12 tools: Parameter Lab, Designer, Compare, NeuroChallenges, and Report Studio.',
  neuroguide: 'Curated scientific companion: model guides, laboratory concepts, NEUROSCAPE atlas, verified references, and M6–M13 tool notes. No AI service.',
};

function Hero() {
  const openCount = listLaboratoriesByAvailability('available').length;

  return (
    <section className="border-b border-line">
      <div className="mx-auto grid w-full max-w-[1240px] gap-10 px-5 pb-12 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-12 lg:gap-8 lg:pb-16 lg:pt-20">
        <div className="flex flex-col justify-center lg:col-span-5">
          <p className="label-mono flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted">
            <span className="text-orange-text">Interactive neuroscience laboratory</span>
            <span aria-hidden="true" className="h-px w-5 bg-line-strong" />
            <span>Milestone M6–M13 · Version 1.0</span>
          </p>
          <h1 className="mt-6 font-display text-[clamp(3rem,6.6vw,5.25rem)] leading-[0.92] tracking-[-0.02em] text-ink">
            The Science of <em className="italic text-jade-text">Intelligence,</em> Explored.
          </h1>
          <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-ink-soft">
            NEUROVERSE is an interactive laboratory for computational neuroscience. Explore how
            neurons fire, how synapses change, and how networks compute, through transparent models
            you can inspect, question, and reproduce.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <ButtonLink to="/laboratories" size="lg">
              Explore the Laboratories
              <Icon name="arrow-right" className="h-4 w-4" />
            </ButtonLink>
            <ButtonLink to="/science" variant="secondary" size="lg">
              Discover the Science
            </ButtonLink>
          </div>

          <dl className="mt-10 grid max-w-[30rem] grid-cols-3 gap-4 border-t border-line pt-5">
            <div>
              <dt className="label-mono text-muted">Laboratories</dt>
              <dd className="mt-1.5 font-display text-3xl leading-none text-ink">10</dd>
            </div>
            <div>
              <dt className="label-mono text-muted">Open laboratories</dt>
              <dd className="mt-1.5 font-display text-3xl leading-none text-ink">{openCount}</dd>
            </div>
            <div>
              <dt className="label-mono text-muted">Fabricated results</dt>
              <dd className="mt-1.5 font-display text-3xl leading-none text-ink">0</dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-col justify-center lg:col-span-7">
          <FigureFrame
            figureId="Fig. 1"
            title="Coupled neural activity · schematic"
            aside={<Badge tone="orange">Illustrative · not data</Badge>}
            caption="A schematic field of 44 model neurons. Node activity follows a simple illustrative rule that shows how signals can spread through a network. It is not a scientific model and not simulation data."
          >
            <NeuralFieldCanvas />
          </FigureFrame>
        </div>
      </div>
    </section>
  );
}

function OpenLaboratoryPanel({ laboratory }: { laboratory: LaboratoryDefinition }) {
  return (
    <article
      data-lab-id={laboratory.id}
      className="mt-8 grid gap-8 rounded-sm border border-line bg-raised p-5 sm:p-8 lg:grid-cols-12 lg:gap-10"
    >
      <div className="lg:col-span-7">
        <div className="flex flex-wrap items-center gap-3">
          <span className="label-mono text-muted">
            Lab {String(laboratory.index).padStart(2, '0')} · Open now
          </span>
          <Badge tone="positive" dot>
            Available
          </Badge>
        </div>
        <div className="mt-5 flex items-start gap-4 sm:gap-5">
          <LabIcon
            icon={laboratory.icon}
            className="mt-2 hidden h-12 w-12 shrink-0 text-jade-text sm:block"
          />
          <div>
            <h3 className="font-display text-[clamp(2.5rem,5vw,4rem)] leading-[0.95] tracking-[-0.02em] text-ink">
              {laboratory.name}
            </h3>
            <p className="label-mono mt-3 text-muted">{laboratory.category}</p>
          </div>
        </div>
        <p className="mt-5 max-w-[58ch] text-[1.0625rem] leading-relaxed text-ink-soft">
          {laboratory.description}
        </p>
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Scientific topics">
          {laboratory.topics.map((topic) => (
            <li key={topic} className="rounded-sm border border-line px-2.5 py-1 text-sm text-ink-soft">
              {topic}
            </li>
          ))}
        </ul>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <ButtonLink to={laboratory.route} size="md">
            Open {laboratory.name} workspace
            <Icon name="arrow-right" className="h-4 w-4" />
          </ButtonLink>
          <p className="max-w-[34ch] text-xs leading-relaxed text-muted">
            {WORKSPACE_NOTES[laboratory.id] ?? 'A registered scientific model runs in your browser.'}
          </p>
        </div>
      </div>

      <div className="lg:col-span-5 lg:border-l lg:border-line lg:pl-8">
        <h4 className="label-mono text-muted">What exists now</h4>
        <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-soft">{laboratory.statusSummary}</p>
        <h4 className="label-mono mt-6 text-muted">Proposed future directions (not implemented)</h4>
        <ol className="mt-3 divide-y divide-line border-t border-line">
          {laboratory.plannedExperiments.map((experiment) => (
            <li key={experiment.title} className="py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium text-ink">{experiment.title}</p>
                <Badge tone="neutral">Proposed · {experiment.milestone}</Badge>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-muted">{experiment.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
}

function LaboratoryDiscoverySection() {
  const openLaboratories = listLaboratoriesByAvailability('available');

  return (
    <section aria-labelledby="laboratories-heading" className="border-b border-line">
      <div className="mx-auto w-full max-w-[1240px] px-5 py-16 sm:px-8 sm:py-24">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="label-mono text-orange-text">01 — Laboratories</p>
            <h2
              id="laboratories-heading"
              className="mt-4 max-w-[16ch] font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[0.98] tracking-[-0.02em] text-ink"
            >
              A field guide to the brain&rsquo;s many scales.
            </h2>
          </div>
          <p className="max-w-[42ch] text-[0.9375rem] leading-relaxed text-ink-soft md:text-right">
            From a single excitable membrane to memory, cognition, and whole-brain signals. Each
            laboratory has a defined scientific scope and an honest status label.
          </p>
        </div>

        {openLaboratories.map((laboratory) => (
          <OpenLaboratoryPanel key={laboratory.id} laboratory={laboratory} />
        ))}

        <p className="mt-12 max-w-[82ch] border-l-2 border-jade pl-4 text-sm leading-relaxed text-ink-soft">
          All ten laboratories are open in NEUROVERSE 1.0: eight scientific or anatomical
          laboratories (NEUROGENESIS, MEMORA, NEUROSYNTH, COGNITION, NEUROPATH, NEUROSCAPE, WAVES,
          and NEUROCHEM) plus two integration and education laboratories. DISCOVERY now includes
          M6 Parameter Lab, M9 NeuroChallenges, M10 Experiment Designer, M11 Comparison Studio,
          and M12 Research Report Studio. WAVES adds the M8 Signal Lab, NEUROSYNTH adds the M7
          Network Playground, and NEUROSCAPE adds the M13 NEUROATLAS enhancements. NEUROSCAPE
          remains an anatomy explorer, not a registered simulation model.
        </p>

        <div className="mt-12 border-t border-line pt-6">
          <ButtonLink to="/laboratories" variant="secondary" size="md">
            Browse the full laboratory index
            <Icon name="arrow-right" className="h-4 w-4" />
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

function FeaturedExperimentsSection() {
  const rows = FEATURED_EXPERIMENTS.flatMap(({ laboratoryId, experimentIndex }) => {
    const laboratory = getLaboratory(laboratoryId);
    const experiment = laboratory?.plannedExperiments[experimentIndex];
    if (!laboratory || !experiment) return [];
    return [{ laboratory, experiment }];
  });

  return (
    <section aria-labelledby="experiments-heading" className="border-b border-line">
      <div className="mx-auto w-full max-w-[1240px] px-5 py-16 sm:px-8 sm:py-24">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="label-mono text-orange-text">02 — Proposed future directions</p>
            <h2
              id="experiments-heading"
              className="mt-4 max-w-[18ch] font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[0.98] tracking-[-0.02em] text-ink"
            >
              Questions you will be able to test.
            </h2>
          </div>
          <p className="max-w-[44ch] text-[0.9375rem] leading-relaxed text-ink-soft lg:col-span-5">
            Earlier roadmap ideas that remain unimplemented. They are not part of NEUROVERSE 1.0
            and no controls or results exist for them.
          </p>
        </div>

        <p className="mt-8 max-w-[76ch] border-l-2 border-orange pl-4 text-sm leading-relaxed text-ink-soft">
          The M6–M13 research expansion is open: Parameter Lab, Network Playground, Signal Lab,
          NeuroChallenges, Experiment Designer, Comparison Studio, Research Report Studio, and
          NEUROATLAS enhancements all run in the browser. The future directions below are not
          implemented and cannot be run; no results exist for any of them.
        </p>

        <ol className="mt-8 border-b border-line">
          {rows.map(({ laboratory, experiment }, index) => (
            <li
              key={`${laboratory.id}-${experiment.title}`}
              className="grid gap-x-6 gap-y-3 border-t border-line py-6 md:grid-cols-12"
            >
              <span className="label-mono pt-1.5 text-muted md:col-span-1">
                E-{String(index + 1).padStart(2, '0')}
              </span>
              <div className="md:col-span-5">
                <h3 className="font-display text-2xl leading-tight text-ink">{experiment.title}</h3>
                <p className="label-mono mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.625rem] text-muted">
                  <Link to={laboratory.route} className="link-editorial text-jade-text">
                    {laboratory.name}
                  </Link>
                  <span aria-hidden="true">·</span>
                  <span>{laboratory.category}</span>
                </p>
              </div>
              <p className="max-w-[54ch] text-[0.9375rem] leading-relaxed text-ink-soft md:col-span-4">
                {experiment.description}
              </p>
              <div className="flex items-start md:col-span-2 md:justify-end">
                <Badge tone="neutral">Proposed · {experiment.milestone}</Badge>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ResearchToolsSection() {
  const tools = [
    { name: 'Parameter Lab', to: '/labs/discovery?tab=parameter', detail: 'M6 · 1-D sweeps over approved parameters with real engine runs and finite-difference sensitivity.' },
    { name: 'Network Playground', to: '/labs/neurosynth', detail: 'M7 · Architecture, forward pass, gradients, loss, and weight updates from the actual artificial network.' },
    { name: 'Signal Lab', to: '/labs/waves', detail: 'M8 · Multi-channel synthetic signal mixing, FFT decomposition, bands, spectrograms, filtering, and noise demos.' },
    { name: 'NeuroChallenges', to: '/challenges', detail: 'M9 · Eight guided challenges validated against real model outputs, with local attempts and solutions.' },
    { name: 'Experiment Designer', to: '/labs/discovery?tab=designer', detail: 'M10 · Hypothesis and protocol builder that can prepopulate Experiment Studio without running.' },
    { name: 'Comparison Studio', to: '/labs/discovery?tab=compare', detail: 'M11 · Compatible experiment and sweep comparison with explicit refusal for incompatible records.' },
    { name: 'Research Report Studio', to: '/labs/discovery?tab=report-studio', detail: 'M12 · Extends A–G reports with protocol, derived comparison, sweeps, and analyst notes.' },
    { name: 'NEUROATLAS', to: '/labs/neuroscape', detail: 'M13 · Keyboard region selection, connection grouping, filters, guided tours, and contextual links.' },
  ] as const;

  return (
    <section aria-labelledby="research-tools-heading" className="border-b border-line bg-raised">
      <div className="mx-auto w-full max-w-[1240px] px-5 py-16 sm:px-8 sm:py-20">
        <p className="label-mono text-orange-text">Research expansion · M6–M13</p>
        <h2 id="research-tools-heading" className="mt-4 max-w-[22ch] font-display text-[clamp(2.2rem,4.6vw,3.5rem)] leading-[0.98] tracking-[-0.02em] text-ink">
          Eight new ways to interrogate a model.
        </h2>
        <p className="mt-4 max-w-[72ch] text-[0.9375rem] leading-relaxed text-ink-soft">
          Every tool uses the existing ten registered model engines. Outputs are simulated and clearly labelled;
          derived comparisons and reports never replace stored observations.
        </p>
        <ul className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {tools.map((tool) => (
            <li key={tool.name} className="border-t border-line-strong pt-3">
              <Link to={tool.to} className="link-editorial font-display text-xl leading-tight text-ink">
                {tool.name}
              </Link>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">{tool.detail}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function PrinciplesSection() {
  return (
    <section aria-labelledby="principles-heading" className="border-b border-line bg-raised">
      <div className="mx-auto grid w-full max-w-[1240px] gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="label-mono text-orange-text">03 — Scientific principles</p>
          <h2
            id="principles-heading"
            className="mt-4 max-w-[13ch] font-display text-[clamp(2.4rem,4.6vw,3.5rem)] leading-[0.98] tracking-[-0.02em] text-ink"
          >
            A laboratory should show its work.
          </h2>
          <p className="mt-5 max-w-[36ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            Four commitments shape every model, figure, and page in NEUROVERSE.
          </p>
          <Link to="/science" className="link-editorial mt-5 inline-flex items-center gap-1.5 text-sm text-ink">
            Read the scientific approach
            <Icon name="arrow-right" className="h-4 w-4" />
          </Link>
        </div>

        <ol className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:col-span-8">
          {SCIENTIFIC_PRINCIPLES.map((principle, index) => (
            <li key={principle.title} className="border-t border-line-strong pt-4">
              <span className="label-mono text-orange-text">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-3 font-display text-[1.75rem] leading-tight text-ink">
                {principle.title}
              </h3>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">{principle.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function MilestoneBand() {
  return (
    <section aria-labelledby="milestone-heading" className="border-b border-line">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="label-mono text-orange-text">04 — Current milestone</p>
          <h2 id="milestone-heading" className="mt-3 font-display text-[2rem] leading-tight text-ink">
            M6–M13: a coherent computational research environment.
          </h2>
          <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-ink-soft">
            NEUROVERSE 1.0 keeps the M0–M5 foundation intact: ten registered models at v1.0.0, 36 verified
            references, per-laboratory run history (schema 1, 12 per model and 36 total), and the separate
            24-record M5 experiment library. M6 adds controlled one-dimensional Parameter Lab sweeps
            with sensitivity analysis; M7 adds the real Neural Network Playground; M8 adds the multi-channel
            synthetic Signal Lab; M9 adds eight NeuroChallenges validated by actual outputs; M10 adds the
            Experiment Designer protocol builder; M11 adds compatible Comparison Studio analysis for
            experiments and sweeps; M12 appends optional protocol, comparison, sweep, and analyst-note
            sections to the A–G report; and M13 enhances NEUROATLAS with keyboard navigation, connection
            grouping, filters, guided tours, and contextual links. No new scientific model equations,
            backend, accounts, AI service, or clinical claims were added.
          </p>
        </div>
        <ButtonLink to="/documentation" variant="secondary" size="md" className="shrink-0 self-start md:self-auto">
          Read the documentation
        </ButtonLink>
      </div>
    </section>
  );
}

export default function LandingPage() {
  usePageTitle();

  return (
    <>
      <Hero />
      <LaboratoryDiscoverySection />
      <ResearchToolsSection />
      <FeaturedExperimentsSection />
      <PrinciplesSection />
      <MilestoneBand />
    </>
  );
}
