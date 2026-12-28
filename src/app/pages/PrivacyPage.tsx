import { PageIntro } from '@/components/ui/PageIntro';
import { usePageTitle } from '@/hooks/usePageTitle';

const SECTIONS = [
  {
    title: 'The short version',
    body: 'NEUROVERSE has no accounts, no backend, no analytics, no advertising, and no third-party trackers. The only information stored is your theme choice and your local experiment history, kept in your own browser.',
  },
  {
    title: 'Information stored on your device',
    body: 'NEUROVERSE saves two values in your browser’s local storage: your theme choice under "neuroverse.preferences" (light, dark, or system) and up to 36 recent experiment records (the parameters, settings, seeds, and results you ran, capped at 12 per model and 36 in total) under "neuroverse.history". They never leave your device. You can remove the history from any workspace or clear site data in your browser at any time.',
  },
  {
    title: 'Information we do not collect',
    body: 'We do not collect names, email addresses, account details, laboratory activity, or device fingerprints. Your experiment history stays in local storage on your own device. There is no sign-in and no server that receives your input.',
  },
  {
    title: 'Hosting and technical logs',
    body: 'The site is served as static files by a hosting provider. Like most hosts, that provider may process standard technical request logs such as IP address, browser type, and time of request. That processing is governed by the provider’s own policy and is outside the control of NEUROVERSE.',
  },
  {
    title: 'Future features',
    body: 'Later milestones may add features that process data, for example saved experiments or optional accounts. If that happens, this page will be updated before those features are released, and the change will be described in plain language.',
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
        lede="This is a draft page. It describes what the current M3 build actually does. It is not legal advice and has not been reviewed by a lawyer."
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
          Draft · Last updated December 2026 · Version 0.5 (M4)
        </p>
      </div>
    </>
  );
}
