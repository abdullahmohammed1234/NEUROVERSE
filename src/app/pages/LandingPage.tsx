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
import { cn } from '@/utils/cn';

const UPCOMING_SPANS: Record<string, string> = {
  memora: 'lg:col-span-7',
  neurosynth: 'lg:col-span-5',
  cognition: 'lg:col-span-4',
  neuropath: 'lg:col-span-4',
  neuroscape: 'lg:col-span-4',
  waves: 'lg:col-span-5',
  neurochem: 'lg:col-span-7',
  discovery: 'lg:col-span-6',
  neuroguide: 'lg:col-span-6',
};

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
  neurosynth: 'Three runnable models: feedforward network, spiking network, and rate-versus-timing comparison. Simulated output.',
  cognition: 'Runnable drift diffusion model. Simulated trials, not human data.',
  neuropath: 'Runnable reduced basal ganglia rate circuit. Deterministic simulation, not a clinical model.',
  neuroscape: 'Anatomy explorer, not a simulation. Curated regions and connections with explicit types.',
  waves: 'Synthetic signals only. Not patient recordings and not clinical EEG.',
  neurochem: 'Runnable release–clearance–occupancy model with teaching profiles. Model units (a.u.).',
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
            <span>Milestone M4</span>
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
        <h4 className="label-mono mt-6 text-muted">Next planned experiments</h4>
        <ol className="mt-3 divide-y divide-line border-t border-line">
          {laboratory.plannedExperiments.map((experiment) => (
            <li key={experiment.title} className="py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium text-ink">{experiment.title}</p>
                <Badge tone="neutral">Planned · {experiment.milestone}</Badge>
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
  const upcoming = listLaboratoriesByAvailability('in-development');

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

        <div className="mt-14 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <h3 className="label-mono text-muted">In development · {upcoming.length} laboratories</h3>
          <p className="text-xs text-muted">Planned scope only. No functionality is available yet.</p>
        </div>

        <ul className="mt-5 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-12">
          {upcoming.map((laboratory) => (
            <li
              key={laboratory.id}
              data-lab-id={laboratory.id}
              className={cn('border-t border-line pt-5', UPCOMING_SPANS[laboratory.id] ?? 'lg:col-span-4')}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="label-mono text-muted">
                  {String(laboratory.index).padStart(2, '0')}
                </span>
                <Badge tone="neutral" dot>
                  In development
                </Badge>
              </div>
              <div className="mt-4 flex items-start gap-4">
                <LabIcon icon={laboratory.icon} className="mt-1 h-9 w-9 shrink-0 text-ink-soft" />
                <div className="min-w-0">
                  <h4 className="font-display text-[1.9rem] leading-none tracking-[-0.01em] text-ink">
                    <Link
                      to={laboratory.route}
                      className="rounded-sm transition-colors hover:text-jade-text"
                    >
                      {laboratory.name}
                    </Link>
                  </h4>
                  <p className="label-mono mt-2 text-[0.625rem] text-muted">{laboratory.category}</p>
                </div>
              </div>
              <p className="mt-3 max-w-[48ch] text-[0.9375rem] leading-relaxed text-ink-soft">
                {laboratory.shortDescription}
              </p>
              <p className="label-mono mt-3 text-[0.625rem] text-muted">
                Planned · {laboratory.milestone}
              </p>
            </li>
          ))}
        </ul>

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
            <p className="label-mono text-orange-text">02 — Planned experiments</p>
            <h2
              id="experiments-heading"
              className="mt-4 max-w-[18ch] font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[0.98] tracking-[-0.02em] text-ink"
            >
              Questions you will be able to test.
            </h2>
          </div>
          <p className="max-w-[44ch] text-[0.9375rem] leading-relaxed text-ink-soft lg:col-span-5">
            Planned experiments across the laboratories, with the laboratory that owns each one
            and the milestone in which it is planned.
          </p>
        </div>

        <p className="mt-8 max-w-[76ch] border-l-2 border-orange pl-4 text-sm leading-relaxed text-ink-soft">
          Eight laboratories are open today: NEUROGENESIS, MEMORA, NEUROSYNTH, COGNITION,
          NEUROPATH, NEUROSCAPE, WAVES, and NEUROCHEM. The experiments below are still planned and
          cannot be run yet; no results exist for any of them.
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
                <Badge tone="neutral">Planned · {experiment.milestone}</Badge>
              </div>
            </li>
          ))}
        </ol>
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
            M4: pathways, anatomy, and synapses join the lab.
          </h2>
          <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-ink-soft">
            M1 brought the leaky integrate-and-fire neuron to NEUROGENESIS. M2 added MEMORA (a live
            pair-based STDP studio and a Hopfield-style associative memory) and WAVES (synthetic
            signals with FFT, spectral, and filtering analysis). M3 added NEUROSYNTH (feedforward,
            spiking, and rate-versus-timing experiments) and COGNITION (the drift diffusion model).
            M4 adds NEUROPATH (a reduced basal ganglia firing-rate circuit with pathway controls),
            NEUROCHEM (a release–clearance–receptor occupancy model with six neurotransmitter
            profiles), and NEUROSCAPE (an interactive 3D brain anatomy and connectivity explorer
            that is not a simulation model). Every recorded run is deterministic and kept in local
            history.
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
      <FeaturedExperimentsSection />
      <PrinciplesSection />
      <MilestoneBand />
    </>
  );
}
