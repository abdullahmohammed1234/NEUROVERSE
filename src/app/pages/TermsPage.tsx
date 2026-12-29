import { PageIntro } from '@/components/ui/PageIntro';
import { usePageTitle } from '@/hooks/usePageTitle';

const SECTIONS = [
  {
    title: 'Educational purpose only',
    body: 'NEUROVERSE is an educational and research tool for learning about computational neuroscience. It is not a medical device and does not provide medical advice, diagnosis, prognosis, or treatment guidance. Do not use it to make decisions about health or care.',
  },
  {
    title: 'Simulations are simplified models',
    body: 'Every model in NEUROVERSE is a simplification of biological reality. Model output describes the behavior of the model, not of a real person. Simulated signals, including simulated EEG, are synthetic and never patient recordings.',
  },
  {
    title: 'No warranty',
    body: 'The project is under active development and is provided “as is”, without warranties of any kind. Content may contain errors or may change without notice. Always check claims against the primary literature listed in the research references.',
  },
  {
    title: 'Acceptable use',
    body: 'Do not present NEUROVERSE output as real recorded data, as clinical evidence, or as certified diagnostic software. Do not misrepresent the project as a medical product or as approved for clinical use.',
  },
  {
    title: 'Third-party literature',
    body: 'Citations and links to papers and books are provided for reference. Copyright in those works belongs to their authors and publishers. NEUROVERSE does not host or redistribute their full texts.',
  },
  {
    title: 'Changes during development',
    body: 'Features, content, and these terms may change as milestones are delivered. Material changes will be noted by updating this draft with a new date.',
  },
] as const;

export default function TermsPage() {
  usePageTitle('Terms of Use (draft)');

  return (
    <>
      <PageIntro
        index="07"
        eyebrow="Terms of Use · Draft"
        title="Terms for a tool under construction."
        lede="This is a draft page written for milestone M0 and revised in M3. It describes the project’s intent in plain language. It is not legal advice and has not been reviewed by a lawyer."
      />
      <div className="mx-auto w-full max-w-[860px] px-5 py-12 sm:px-8 sm:py-16">
        <div className="rounded-sm border border-warning/45 bg-warning-wash px-5 py-4">
          <p className="label-mono text-warning">Draft notice</p>
          <p className="mt-2 max-w-[72ch] text-sm leading-relaxed text-ink-soft">
            This document is an honest placeholder for an early-stage educational project. It makes
            no legal assurances. It will be replaced by reviewed terms before any public launch.
          </p>
        </div>

        <dl className="mt-10 space-y-8">
          {SECTIONS.map((section, index) => (
            <section key={section.title} aria-labelledby={`terms-section-${index}`}>
              <dt>
                <h2 id={`terms-section-${index}`} className="flex items-baseline gap-3 font-display text-[1.9rem] leading-tight text-ink">
                  <span className="label-mono text-orange-text">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {section.title}
                </h2>
              </dt>
              <dd className="mt-2.5 max-w-[70ch] pl-[2.1rem] text-[0.9375rem] leading-relaxed text-ink-soft">
                {section.body}
              </dd>
            </section>
          ))}
        </dl>

        <p className="mt-12 border-t border-line pt-6 font-mono text-xs text-muted">
          Draft · Last updated December 2026 · Version 1.0.0 (M6–M13)
        </p>
      </div>
    </>
  );
}
