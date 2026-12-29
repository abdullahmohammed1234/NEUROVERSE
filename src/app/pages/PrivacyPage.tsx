import { PageIntro } from '@/components/ui/PageIntro';
import { usePageTitle } from '@/hooks/usePageTitle';

const SECTIONS = [
  {
    title: 'The short version',
    body: 'NEUROVERSE has no accounts, no backend, no analytics, no advertising, and no third-party trackers. The only information stored is your theme choice, local per-laboratory run history, saved DISCOVERY experiments, sweeps, protocols, and NeuroChallenges progress, all kept in your own browser.',
  },
  {
    title: 'Information stored on your device',
    body: 'NEUROVERSE saves six entries in your browser’s local storage: your theme choice under "neuroverse.preferences" (light, dark, or system); up to 36 recent per-laboratory run-history records, capped at 12 per model and 36 in total (parameters, settings, seeds, and results), under "neuroverse.history"; up to 24 saved DISCOVERY experiments (title, research question, description, configuration, actual stored results, and provenance) under "neuroverse.experiments"; up to 24 saved Parameter Lab sweeps under "neuroverse.sweeps"; up to 24 saved Experiment Designer protocols under "neuroverse.protocols"; and NeuroChallenges progress with saved attempt summaries for the eight challenges under "neuroverse.challenges". They never leave your device. You can delete experiments, sweeps, and protocols in their libraries, reset challenges, remove run history from any workspace, or clear site data in your browser at any time. Exported JSON and downloaded Markdown reports are saved only where your browser saves downloads.',
  },
  {
    title: 'Information we do not collect',
    body: 'We do not collect names, email addresses, account details, laboratory activity, saved experiments, or device fingerprints. Your run history and DISCOVERY library stay in local storage on your own device. There is no sign-in and no server that receives your input.',
  },
  {
    title: 'Hosting and technical logs',
    body: 'The site is served as static files by a hosting provider. Like most hosts, that provider may process standard technical request logs such as IP address, browser type, and time of request. That processing is governed by the provider’s own policy and is outside the control of NEUROVERSE.',
  },
  {
    title: 'Future features',
    body: 'Future milestones may add features such as optional accounts or cloud synchronization; those are not part of NEUROVERSE 1.0. If any feature that sends data off your device is added, this page will be updated before it is released, and the change will be described in plain language.',
  },
  {
    title: 'Contact',
    body: 'A contact method for privacy questions will be added before any public launch. Until then, this page is a development draft.',
  },
] as const;

export default function PrivacyPage() {
  usePageTitle('Privacy Policy (draft)');

  return (
    <>
      <PageIntro
        index="06"
        eyebrow="Privacy Policy · Draft"
        title="Privacy, stated plainly."
        lede="This is a draft page. It describes what NEUROVERSE 1.0 actually does. It is not legal advice and has not been reviewed by a lawyer."
      />
      <div className="mx-auto w-full max-w-[860px] px-5 py-12 sm:px-8 sm:py-16">
        <div className="rounded-sm border border-warning/45 bg-warning-wash px-5 py-4">
          <p className="label-mono text-warning">Draft notice</p>
          <p className="mt-2 max-w-[72ch] text-sm leading-relaxed text-ink-soft">
            This document is an honest placeholder for an early-stage educational project. It makes
            no legal assurances. It will be replaced by a reviewed policy before any public launch
            that collects data.
          </p>
        </div>

        <dl className="mt-10 space-y-8">
          {SECTIONS.map((section, index) => (
            <section key={section.title} aria-labelledby={`privacy-section-${index}`}>
              <dt>
                <h2 id={`privacy-section-${index}`} className="flex items-baseline gap-3 font-display text-[1.9rem] leading-tight text-ink">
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
