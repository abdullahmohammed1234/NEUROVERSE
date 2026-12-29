import { Link } from 'react-router';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { PageIntro } from '@/components/ui/PageIntro';
import { usePageTitle } from '@/hooks/usePageTitle';
import { LABORATORIES } from '@/laboratories/registry';
import { listReferences, listReferencesByLaboratory } from '@/research';

export default function ResearchPage() {
  usePageTitle('Research');
  const references = listReferences();
  const groups = LABORATORIES.map((laboratory) => ({
    laboratory,
    references: listReferencesByLaboratory(laboratory.id),
  })).filter((group) => group.references.length > 0);

  return (
    <>
      <PageIntro
        index="04"
        eyebrow="Research & references"
        title={
          <>
            Checked sources, <em className="italic text-jade-text">linked to the model.</em>
          </>
        }
        lede="Every scientific claim in NEUROVERSE must trace to a credible source. The registry below lists works that were checked against the publisher, PubMed, Crossref, or DOI record, grouped by the laboratories that cite them."
      />

      <div className="mx-auto w-full max-w-[1200px] px-5 py-12 sm:px-8 sm:py-16">
        <dl className="grid gap-6 border-y border-line py-6 sm:grid-cols-3">
          <div>
            <dt className="label-mono text-muted">Checked references</dt>
            <dd className="mt-1.5 font-display text-4xl leading-none text-ink">{references.length}</dd>
          </div>
          <div>
            <dt className="label-mono text-muted">Laboratories with sources</dt>
            <dd className="mt-1.5 font-display text-4xl leading-none text-ink">
              {groups.length}
              <span className="ml-1 text-xl text-muted">/ {LABORATORIES.length}</span>
            </dd>
          </div>
          <div>
            <dt className="label-mono text-muted">Last verified</dt>
            <dd className="mt-1.5 font-display text-4xl leading-none text-ink">Dec 2026</dd>
          </div>
        </dl>

        <div className="mt-6 max-w-[80ch] space-y-3 text-sm leading-relaxed text-ink-soft">
          <p>
            <span className="font-medium text-ink">How entries are added.</span> A reference enters
            the registry only after its authors, year, title, source, and DOI (when one exists) are
            checked against the publisher or a DOI record. Models and notes cite references by
            stable ID, so an ID never changes once it is published.
          </p>
          <p>
            Book entries without a DOI were checked against the publisher or library record.
            NEUROGUIDE cites model metadata references and curated guides; it appears with the
            sources assigned to its explanation layer. DISCOVERY is a research workflow, not a
            scientific model, so it does not have a separate model reading list: every experiment
            report attaches the verified references of the executed model from this registry.
            Reference metadata lives in{' '}
            <span className="font-mono text-xs text-ink-soft">src/research/referenceRegistry.ts</span>{' '}
            and is validated by the unit tests.
          </p>
        </div>

        <div className="mt-12 space-y-12">
          {groups.map(({ laboratory, references: laboratoryReferences }) => (
            <section key={laboratory.id} aria-labelledby={`references-${laboratory.id}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
                <h2 id={`references-${laboratory.id}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="label-mono text-orange-text">
                    {String(laboratory.index).padStart(2, '0')}
                  </span>
                  <span className="font-display text-3xl leading-none text-ink">{laboratory.name}</span>
                  <span className="label-mono hidden text-muted sm:inline">{laboratory.category}</span>
                </h2>
                <Link to={laboratory.route} className="link-editorial text-sm text-ink-soft">
                  View laboratory
                </Link>
              </div>
              <ReferenceList
                referenceIds={laboratoryReferences.map((reference) => reference.id)}
                className="mt-5"
              />
            </section>
          ))}
        </div>

        <aside className="mt-14 rounded-sm border border-line bg-raised p-5 sm:p-6">
          <p className="label-mono text-muted">A note on citations</p>
          <p className="mt-2 max-w-[78ch] text-sm leading-relaxed text-ink-soft">
            A citation links a model or explanation to the literature that supports it. It does not
            mean the model reproduces every detail of the source. Model assumptions and
            simplifications are always listed next to the model. Read the{' '}
            <Link to="/science" className="link-editorial text-ink">
              scientific approach
            </Link>{' '}
            for the integrity rules that apply to every laboratory.
          </p>
        </aside>
      </div>
    </>
  );
}
