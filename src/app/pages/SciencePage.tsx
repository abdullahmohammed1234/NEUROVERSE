import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { PageIntro } from '@/components/ui/PageIntro';
import { usePageTitle } from '@/hooks/usePageTitle';
import { INTEGRITY_RULES, SCIENTIFIC_PRINCIPLES } from '@/research/principles';
import { listReferences } from '@/research';

const PIPELINE = [
  {
    title: 'Specify',
    body: 'A model states its parameters, units, initial conditions, and equations in plain language before any code runs.',
  },
  {
    title: 'Validate',
    body: 'Parameter values are checked against declared ranges. Invalid settings stop the run with a clear message.',
  },
  {
    title: 'Run deterministically',
    body: 'The same model version, parameters, and seed must produce the same result. Computation stays separate from rendering.',
  },
  {
    title: 'Report with limits',
    body: 'Results appear next to assumptions, known limitations, and checked references. A run is never shown without its settings.',
  },
] as const;

export default function SciencePage() {
  usePageTitle('Science');
  const referenceCount = listReferences().length;

  return (
    <>
      <PageIntro
        index="02"
        eyebrow="Scientific approach"
        title={
          <>
            Models are arguments, <em className="italic text-jade-text">not answers.</em>
          </>
        }
        lede="NEUROVERSE is built to make computational neuroscience inspectable. Every model will show its equations, assumptions, limitations, and sources next to its results. Every unfinished tool will say so."
      />

      <div className="mx-auto w-full max-w-[1200px] px-5 py-12 sm:px-8 sm:py-16">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-7">
            <section aria-labelledby="what-heading">
              <h2 id="what-heading" className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink">
                What NEUROVERSE is
              </h2>
              <p className="mt-4 max-w-[66ch] text-[1.0625rem] leading-relaxed text-ink-soft">
                NEUROVERSE is a browser-based laboratory for exploring neurons, neural networks,
                memory, learning, cognition, brain systems, neural signals, neurotransmitters, and
                biological intelligence. It is not a generic dashboard and not a chatbot. Each
                laboratory focuses on one scientific domain, and each experiment is built around a
                model you can inspect.
              </p>
              <p className="mt-4 max-w-[66ch] text-[1.0625rem] leading-relaxed text-ink-soft">
                All ten laboratories are available in NEUROVERSE 1.0. NEUROGENESIS runs the leaky
                integrate-and-fire neuron, MEMORA runs pair-based STDP and a Hopfield-style
                associative memory, NEUROSYNTH compares a feedforward artificial network, a spiking
                network, and rate-versus-timing coding, COGNITION runs the drift diffusion decision
                model, NEUROPATH runs a reduced basal ganglia firing-rate circuit, NEUROCHEM runs a
                release–clearance–receptor occupancy model with educational neurotransmitter
                profiles, and WAVES generates synthetic signals and computes their frequency content
                with an FFT. NEUROSCAPE is an interactive 3D brain anatomy and connectivity
                explorer; it is not a simulation model. DISCOVERY is an experiment studio that
                configures and runs the ten registered models through their real schemas, saves
                actual results in a separate local library, compares compatible experiments,
                imports and exports versioned JSON, and generates grounded reports. M6–M12 add
                Parameter Lab sweeps, NeuroChallenges, the Experiment Designer, Comparison Studio,
                and Research Report Studio; NEUROSYNTH adds the M7 Network Playground, WAVES adds
                the M8 Signal Lab, and NEUROSCAPE adds M13 NEUROATLAS navigation and tours.
                NEUROGUIDE is a
                curated, local scientific companion with model explanations, parameter notes,
                NEUROSCAPE region and connection notes, and a verified reference registry; it uses
                no AI service or network call.
              </p>
            </section>

            <section aria-labelledby="pipeline-heading" className="mt-14">
              <h2
                id="pipeline-heading"
                className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink"
              >
                How a model becomes an experiment
              </h2>
              <p className="mt-4 max-w-[66ch] text-[1.0625rem] leading-relaxed text-ink-soft">
                Every computational laboratory follows the same four-step path. The open laboratories
                follow it today: NEUROGENESIS in M1, MEMORA and WAVES in M2, NEUROSYNTH and
                COGNITION in M3, NEUROPATH and NEUROCHEM in M4, and DISCOVERY runs the same ten
                registered models through the existing engines, including the M6–M12 research tools.
                NEUROSCAPE is a companion
                anatomy explorer rather than a simulation model, so it has no model-registry entry.
                NEUROGUIDE explains the models and laboratories without imitating a simulation.
              </p>
              <ol className="mt-6 divide-y divide-line border-y border-line">
                {PIPELINE.map((step, index) => (
                  <li key={step.title} className="grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[3rem_11rem_1fr]">
                    <span className="label-mono pt-1 text-orange-text">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <h3 className="font-display text-2xl leading-tight text-ink">{step.title}</h3>
                    <p className="max-w-[54ch] text-[0.9375rem] leading-relaxed text-ink-soft">
                      {step.body}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            <section aria-labelledby="principles-heading" className="mt-14">
              <h2
                id="principles-heading"
                className="font-display text-[clamp(2rem,3.6vw,2.75rem)] leading-tight text-ink"
              >
                Four commitments
              </h2>
              <ol className="mt-6 grid gap-8 sm:grid-cols-2">
                {SCIENTIFIC_PRINCIPLES.map((principle, index) => (
                  <li key={principle.title} className="border-t border-line-strong pt-4">
                    <span className="label-mono text-orange-text">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <h3 className="mt-3 font-display text-2xl leading-tight text-ink">
                      {principle.title}
                    </h3>
                    <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">{principle.body}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <aside className="min-w-0 lg:col-span-5">
            <div className="rounded-sm border border-line bg-raised p-5 sm:p-6">
              <Badge tone="orange">Scientific integrity</Badge>
              <h2 className="mt-4 font-display text-[1.9rem] leading-tight text-ink">
                Six rules, no exceptions
              </h2>
              <ol className="mt-4 space-y-3.5">
                {INTEGRITY_RULES.map((rule, index) => (
                  <li key={rule} className="flex gap-3">
                    <span className="label-mono pt-1 text-orange-text">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[0.9375rem] leading-relaxed text-ink-soft">{rule}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted">
                The full policy is maintained in the project documentation at
                <span className="font-mono text-ink-soft"> docs/science/scientific-integrity.md</span>.
              </p>
            </div>

            <div className="mt-6 rounded-sm border border-line px-5 py-5 sm:px-6">
              <p className="label-mono text-muted">Reference library</p>
              <p className="mt-2 font-display text-4xl leading-none text-ink">{referenceCount}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                checked references are already in the research registry. Each one was verified
                against its publisher, PubMed, Crossref, or DOI record before it was added.
              </p>
              <Link to="/research" className="link-editorial mt-4 inline-flex items-center gap-1.5 text-sm text-ink">
                Browse the references
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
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
          <ButtonLink to="/labs/memora" variant="secondary" size="md">
            Open the MEMORA workspace
          </ButtonLink>
          <ButtonLink to="/labs/waves" variant="secondary" size="md">
            Open the WAVES workspace
          </ButtonLink>
        </div>
      </div>
    </>
  );
}
