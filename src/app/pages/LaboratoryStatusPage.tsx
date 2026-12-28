import { Link } from 'react-router';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { LabIcon } from '@/components/ui/LabIcon';
import { listReferencesByLaboratory } from '@/research';
import type { LaboratoryDefinition } from '@/types/laboratory';

/**
 * Honest landing page for laboratories that exist only as planned scope.
 * Shows what is planned, what it will not do, and the reading list.
 */
export function LaboratoryStatusPage({ laboratory }: { laboratory: LaboratoryDefinition }) {
  const meta = laboratory.availability;
  const references = listReferencesByLaboratory(laboratory.id);
  const integrityIndex = laboratory.integrityNote ? '04' : null;
  const readingIndex = laboratory.integrityNote ? '05' : '04';

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 sm:py-12">
      <header className="border-b border-line pb-8">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="label-mono text-orange-text">
            Laboratory {String(laboratory.index).padStart(2, '0')}
          </p>
          <Badge tone={meta === 'preview' ? 'positive' : 'neutral'} dot>
            {meta === 'preview' ? 'Preview open' : 'In development'}
          </Badge>
          <Badge tone="neutral">Planned for {laboratory.milestone}</Badge>
        </div>

        <div className="mt-5 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex items-start gap-5">
            <LabIcon
              icon={laboratory.icon}
              className="mt-2 hidden h-14 w-14 shrink-0 text-jade-text sm:block"
            />
            <div>
              <h1 className="font-display text-[clamp(2.75rem,7vw,4.75rem)] leading-[0.95] tracking-[-0.02em] text-ink">
                {laboratory.name}
              </h1>
              <p className="label-mono mt-3 text-muted">{laboratory.category}</p>
            </div>
          </div>
          <ButtonLink to="/laboratories" variant="secondary" size="md" className="self-start md:self-auto">
            <Icon name="arrow-left" className="h-4 w-4" />
            Laboratory index
          </ButtonLink>
        </div>

        <p className="mt-6 max-w-[66ch] text-lg leading-relaxed text-ink-soft">
          {laboratory.description}
        </p>
      </header>

      <div className="mt-8 rounded-sm border border-line bg-raised px-5 py-4">
        <p className="label-mono text-warning">Not available yet</p>
        <p className="mt-2 max-w-[76ch] text-sm leading-relaxed text-ink-soft">
          This laboratory has no working model yet. Everything below is planned scope, shown so
          you can see what is coming. {' '}
          <Link to="/labs/neurogenesis" className="link-editorial text-ink">
            NEUROGENESIS
          </Link>
          ,{' '}
          <Link to="/labs/memora" className="link-editorial text-ink">
            MEMORA
          </Link>
          , and{' '}
          <Link to="/labs/waves" className="link-editorial text-ink">
            WAVES
          </Link>{' '}
          are the available laboratories, with live simulations and computed results.
        </p>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <section aria-labelledby="planned-experiments-heading" className="min-w-0 lg:col-span-7">
          <h2
            id="planned-experiments-heading"
            className="label-mono border-b border-line pb-2 text-muted"
          >
            <span className="mr-2.5 text-orange-text">01</span>Planned experiments
          </h2>
          <ol className="divide-y divide-line">
            {laboratory.plannedExperiments.map((experiment) => (
              <li key={experiment.title} className="py-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
                  <h3 className="font-display text-2xl leading-tight text-ink">{experiment.title}</h3>
                  <Badge tone="neutral">Planned · {experiment.milestone}</Badge>
                </div>
                <p className="mt-2 max-w-[62ch] text-[0.9375rem] leading-relaxed text-ink-soft">
                  {experiment.description}
                </p>
              </li>
            ))}
          </ol>

          <h2 className="label-mono mt-8 border-b border-line pb-2 text-muted">
            <span className="mr-2.5 text-orange-text">02</span>Scientific topics
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Scientific topics">
            {laboratory.topics.map((topic) => (
              <li
                key={topic}
                className="rounded-sm border border-line px-2.5 py-1 text-sm text-ink-soft"
              >
                {topic}
              </li>
            ))}
          </ul>

          <div className="mt-8 border-t border-line pt-6">
            <p className="label-mono text-muted">Milestone note</p>
            <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
              {laboratory.name} is scheduled for <span className="font-medium text-ink">{laboratory.milestone}</span>.
              Milestones are delivered one at a time. A milestone ships only when its models,
              limitations, references, and tests are complete.
            </p>
          </div>
        </section>

        <aside className="min-w-0 lg:col-span-5">
          {laboratory.integrityNote ? (
            <div className="mb-9">
              <h2 className="label-mono border-b border-line pb-2 text-muted">
                <span className="mr-2.5 text-orange-text">{integrityIndex}</span>Scientific integrity note
              </h2>
              <p className="mt-4 border-l-2 border-orange pl-4 text-[0.9375rem] leading-relaxed text-ink-soft">
                {laboratory.integrityNote}
              </p>
            </div>
          ) : null}

          <h2 className="label-mono border-b border-line pb-2 text-muted">
            <span className="mr-2.5 text-orange-text">{readingIndex}</span>Reading list
          </h2>
          {references.length > 0 ? (
            <ReferenceList referenceIds={references.map((reference) => reference.id)} className="mt-4" />
          ) : (
            <p className="mt-4 text-sm leading-relaxed text-muted">
              References will be linked when this laboratory&rsquo;s models are specified. Entries
              are added only after their bibliographic details are checked.
            </p>
          )}
        </aside>
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-6">
        <ButtonLink to="/labs/neurogenesis" size="md">
          Open the NEUROGENESIS workspace
          <Icon name="arrow-right" className="h-4 w-4" />
        </ButtonLink>
        <Link to="/laboratories" className="link-editorial text-sm text-ink-soft">
          Back to all laboratories
        </Link>
      </div>
    </div>
  );
}
