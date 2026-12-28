import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { LabIcon } from '@/components/ui/LabIcon';
import { PageIntro } from '@/components/ui/PageIntro';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  getAvailabilityMeta,
  listLaboratoriesByAvailability,
  LABORATORIES,
} from '@/laboratories/registry';
import type { LaboratoryDefinition } from '@/types/laboratory';

function FeaturedLaboratory({ laboratory }: { laboratory: LaboratoryDefinition }) {
  const meta = getAvailabilityMeta(laboratory.availability);

  return (
    <article
      data-testid="lab-entry"
      data-lab-id={laboratory.id}
      className="grid gap-8 border-b border-line py-8 lg:grid-cols-12 lg:gap-10"
    >
      <div className="lg:col-span-7">
        <div className="flex flex-wrap items-center gap-3">
          <span className="label-mono text-muted">
            Lab {String(laboratory.index).padStart(2, '0')}
          </span>
          <Badge tone={meta.tone} dot>
            {meta.label}
          </Badge>
        </div>

        <div className="mt-5 flex items-start gap-5">
          <LabIcon
            icon={laboratory.icon}
            className="mt-1.5 hidden h-12 w-12 shrink-0 text-jade-text sm:block"
          />
          <div>
            <h3 className="font-display text-[clamp(2.5rem,5.5vw,4.25rem)] leading-[0.95] tracking-[-0.02em] text-ink">
              {laboratory.name}
            </h3>
            <p className="label-mono mt-3 text-muted">{laboratory.category}</p>
          </div>
        </div>

        <p className="mt-5 max-w-[60ch] text-[1.0625rem] leading-relaxed text-ink-soft">
          {laboratory.description}
        </p>

        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Scientific topics">
          {laboratory.topics.map((topic) => (
            <li
              key={topic}
              className="rounded-sm border border-line px-2.5 py-1 text-sm text-ink-soft"
            >
              {topic}
            </li>
          ))}
        </ul>

        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <ButtonLink to={laboratory.route} size="md">
            Open {laboratory.name} workspace
            <Icon name="arrow-right" className="h-4 w-4" />
          </ButtonLink>
          <p className="max-w-[36ch] text-xs leading-relaxed text-muted">
            A registered scientific model runs in your browser. Simulated output, not a recording.
          </p>
        </div>
      </div>

      <div className="lg:col-span-5 lg:border-l lg:border-line lg:pl-8">
        <h4 className="label-mono text-muted">What exists now</h4>
        <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-soft">
          {laboratory.statusSummary}
        </p>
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

function UpcomingLaboratory({ laboratory }: { laboratory: LaboratoryDefinition }) {
  const meta = getAvailabilityMeta(laboratory.availability);

  return (
    <li
      data-testid="lab-entry"
      data-lab-id={laboratory.id}
      className="grid gap-4 py-6 md:grid-cols-12 md:items-start md:gap-6"
    >
      <span className="label-mono pt-1 text-muted md:col-span-1">
        {String(laboratory.index).padStart(2, '0')}
      </span>

      <div className="flex items-start gap-4 md:col-span-5">
        <LabIcon icon={laboratory.icon} className="mt-1 h-8 w-8 shrink-0 text-muted" />
        <div className="min-w-0">
          <h3 className="font-display text-[1.75rem] leading-none tracking-[-0.01em] text-ink">
            <Link
              to={laboratory.route}
              className="rounded-sm transition-colors hover:text-jade-text"
            >
              {laboratory.name}
            </Link>
          </h3>
          <p className="label-mono mt-2.5 text-[0.625rem] text-muted">{laboratory.category}</p>
        </div>
      </div>

      <div className="md:col-span-4">
        <p className="max-w-[44ch] text-[0.9375rem] leading-relaxed text-ink-soft">
          {laboratory.shortDescription}
        </p>
        <p className="mt-2 max-w-[44ch] text-xs leading-relaxed text-muted">
          {laboratory.topics.join(' · ')}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:col-span-2 md:flex-col md:items-start">
        <Badge tone={meta.tone} dot>
          {meta.label}
        </Badge>
        <Link
          to={laboratory.route}
          className="link-editorial inline-flex items-center gap-1.5 text-sm text-ink-soft"
        >
          Planned scope
          <Icon name="arrow-up-right" className="h-3.5 w-3.5" />
          <span className="sr-only"> for {laboratory.name}</span>
        </Link>
      </div>
    </li>
  );
}

export default function LaboratoryDiscoveryPage() {
  usePageTitle('Laboratories');
  const openLaboratories = listLaboratoriesByAvailability('available');
  const upcoming = listLaboratoriesByAvailability('in-development');

  return (
    <>
      <PageIntro
        index="01"
        eyebrow="Laboratory index"
        title={
          <>
            Ten laboratories. <em className="italic text-jade-text">One method.</em>
          </>
        }
        lede="NEUROVERSE is organised into ten laboratories, each focused on a distinct scale or question in neuroscience. Every entry shows its real status: what you can open today, and what is still in development."
      >
        <div className="mt-8 flex flex-col gap-2.5 text-sm text-ink-soft">
          <p className="flex flex-wrap items-center gap-2.5">
            <Badge tone="positive" dot>
              Available
            </Badge>
            <span>A registered scientific model runs in your browser. Simulated results, editable parameters, and local history.</span>
          </p>
          <p className="flex flex-wrap items-center gap-2.5">
            <Badge tone="neutral" dot>
              In development
            </Badge>
            <span>Planned scope only. These laboratories have no working functionality yet.</span>
          </p>
        </div>
      </PageIntro>

      <div className="mx-auto w-full max-w-[1240px] px-5 py-12 sm:px-8 sm:py-16">
        <section aria-labelledby="open-now-heading">
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3">
            <h2 id="open-now-heading" className="label-mono text-muted">
              Open now
            </h2>
            <span className="label-mono text-muted" aria-hidden="true">
              {String(openLaboratories.length).padStart(2, '0')} /{' '}
              {String(LABORATORIES.length).padStart(2, '0')}
            </span>
          </div>
          {openLaboratories.map((laboratory) => (
            <FeaturedLaboratory key={laboratory.id} laboratory={laboratory} />
          ))}
        </section>

        <section aria-labelledby="in-development-heading" className="mt-16">
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3">
            <h2 id="in-development-heading" className="label-mono text-muted">
              In development
            </h2>
            <span className="label-mono text-muted" aria-hidden="true">
              {String(upcoming.length).padStart(2, '0')} /{' '}
              {String(LABORATORIES.length).padStart(2, '0')}
            </span>
          </div>
          <ol className="divide-y divide-line">
            {upcoming.map((laboratory) => (
              <UpcomingLaboratory key={laboratory.id} laboratory={laboratory} />
            ))}
          </ol>
        </section>

        <aside className="mt-14 border-t border-line pt-8">
          <p className="max-w-[74ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            <span className="font-medium text-ink">How status works.</span> A laboratory is marked
            <span className="text-ink"> available</span> only when a registered model runs in the
            browser after validation and scientific tests pass. It is marked
            <span className="text-ink"> in development</span> when only planned scope exists. No
            laboratory shows made-up results.
          </p>
        </aside>
      </div>
    </>
  );
}
