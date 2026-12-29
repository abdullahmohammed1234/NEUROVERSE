import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { PageIntro } from '@/components/ui/PageIntro';
import { usePageTitle } from '@/hooks/usePageTitle';
import { ROADMAP } from '@/research/roadmap';

const NOT_LIST = [
  'Not a medical device, diagnostic tool, or source of treatment advice.',
  'Not a chatbot or a general-purpose AI product.',
  'Not a finished textbook. Every unfinished tool is labeled as unfinished.',
  'Not a collection of disconnected pages. Every laboratory shares one method and one engine.',
];

const FOR_WHO = [
  {
    title: 'Students',
    body: 'Learning neuroscience or computational methods and looking for models you can inspect instead of equations alone.',
  },
  {
    title: 'Educators',
    body: 'Looking for clear, browser-based demonstrations with honest limitations attached to each model.',
  },
  {
    title: 'The curious',
    body: 'Wanting to see how scientists turn ideas about the brain into testable, reproducible models.',
  },
];

export default function AboutPage() {
  usePageTitle('About');

  return (
    <>
      <PageIntro
        index="03"
        eyebrow="About NEUROVERSE"
        title={
          <>
            A laboratory for asking <em className="italic text-jade-text">how minds compute.</em>
          </>
        }
        lede="NEUROVERSE is an independent student project for a neuroscience hackathon. Its goal is a serious, browser-first environment where anyone can explore computational neuroscience with honest tools."
      />

      <div className="mx-auto w-full max-w-[1200px] px-5 py-12 sm:px-8 sm:py-16">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-7">
            <section aria-labelledby="why-heading">
              <h2 id="why-heading" className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink">
                Why it exists
              </h2>
              <p className="mt-4 max-w-[66ch] text-[1.0625rem] leading-relaxed text-ink-soft">
                Computational neuroscience is often taught as equations on slides, separated from the
                experiments that give them meaning. NEUROVERSE puts the model next to the figure, the
                parameters next to the explanation, and the limitations next to the result.
              </p>
              <p className="mt-4 max-w-[66ch] text-[1.0625rem] leading-relaxed text-ink-soft">
                The platform is built in milestones. Each milestone delivers complete, tested
                laboratories one at a time. Nothing is marked available until it exists, and no
                results are shown before a model has produced them.
              </p>
            </section>

            <section aria-labelledby="not-heading" className="mt-12">
              <h2 id="not-heading" className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink">
                What it is not
              </h2>
              <ul className="mt-5 divide-y divide-line border-y border-line">
                {NOT_LIST.map((item) => (
                  <li key={item} className="flex gap-3 py-3.5 text-[0.9375rem] leading-relaxed text-ink-soft">
                    <span aria-hidden="true" className="mt-[0.7rem] h-px w-4 shrink-0 bg-orange" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="who-heading" className="mt-12">
              <h2 id="who-heading" className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink">
                Who it is for
              </h2>
              <div className="mt-5 grid gap-6 sm:grid-cols-3">
                {FOR_WHO.map((group) => (
                  <div key={group.title} className="border-t border-line-strong pt-4">
                    <h3 className="font-display text-2xl leading-tight text-ink">{group.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-soft">{group.body}</p>
                  </div>
                ))}
              </div>
            </section>

            <section aria-labelledby="roadmap-heading" className="mt-12">
              <h2 id="roadmap-heading" className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink">
                Roadmap
              </h2>
              <ol className="mt-5 divide-y divide-line border-y border-line">
                {ROADMAP.map((milestone) => (
                  <li key={milestone.id} className="grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[3.5rem_1fr_auto]">
                    <span className="label-mono pt-1.5 text-orange-text">{milestone.id}</span>
                    <div>
                      <h3 className="font-display text-2xl leading-tight text-ink">{milestone.title}</h3>
                      <p className="mt-1.5 max-w-[60ch] text-sm leading-relaxed text-ink-soft">
                        {milestone.summary}
                      </p>
                    </div>
                    <div className="sm:pt-1.5">
                      <Badge tone={milestone.status === 'complete' ? 'positive' : 'neutral'} dot>
                        {milestone.status === 'complete' ? 'Delivered' : 'Planned'}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <aside className="min-w-0 lg:col-span-5">
            <div className="rounded-sm border border-line bg-raised p-5 sm:p-6">
              <p className="label-mono text-muted">Project facts</p>
              <dl className="mt-4 divide-y divide-line text-sm">
                {[
                  ['Name', 'NEUROVERSE'],
                  ['Tagline', 'The Science of Intelligence, Explored.'],
                  ['Status', 'Version 1.0.0 · Milestones M6–M13 · All ten laboratories available'],
                  ['Scope', 'Ten laboratories: eight scientific or anatomical laboratories (ten registered models plus the NEUROSCAPE anatomy explorer) and two integration and education laboratories (DISCOVERY and NEUROGUIDE)'],
                  ['Backend', 'None'],
                  ['Accounts', 'None'],
                  ['Data collected', 'Only your theme choice, local per-laboratory run history (12 per model, 36 total), the separate DISCOVERY experiment library (up to 24 saved experiments), sweep library (up to 24), protocol library (up to 24), and NeuroChallenges progress are stored in your browser. NEUROSCAPE exploration and NEUROGUIDE browsing are not recorded.'],
                  [
                    'Built with',
                    'React, TypeScript (strict), Vite, Tailwind CSS, React Router, Zustand, Three.js, D3 scales',
                  ],
                ].map(([term, detail]) => (
                  <div key={term} className="grid grid-cols-[6.5rem_1fr] gap-3 py-2.5">
                    <dt className="label-mono pt-0.5 text-muted">{term}</dt>
                    <dd className="leading-relaxed text-ink-soft">{detail}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="mt-6 rounded-sm border border-line px-5 py-5 sm:px-6">
              <p className="label-mono text-muted">Read next</p>
              <ul className="mt-3 space-y-1">
                <li>
                  <Link to="/science" className="link-editorial inline-flex min-h-10 items-center gap-1.5 text-sm text-ink">
                    Scientific approach <Icon name="arrow-right" className="h-3.5 w-3.5" />
                  </Link>
                </li>
                <li>
                  <Link to="/research" className="link-editorial inline-flex min-h-10 items-center gap-1.5 text-sm text-ink">
                    Research references <Icon name="arrow-right" className="h-3.5 w-3.5" />
                  </Link>
                </li>
                <li>
                  <Link to="/documentation" className="link-editorial inline-flex min-h-10 items-center gap-1.5 text-sm text-ink">
                    Documentation <Icon name="arrow-right" className="h-3.5 w-3.5" />
                  </Link>
                </li>
              </ul>
            </div>
          </aside>
        </div>

        <div className="mt-14 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-8">
          <ButtonLink to="/laboratories" size="md">
            Explore the Laboratories
            <Icon name="arrow-right" className="h-4 w-4" />
          </ButtonLink>
          <ButtonLink to="/labs/neurogenesis" variant="secondary" size="md">
            Open the NEUROGENESIS workspace
          </ButtonLink>
        </div>
      </div>
    </>
  );
}
