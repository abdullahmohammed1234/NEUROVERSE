import { Link } from 'react-router';
import { BrandMark } from '@/components/ui/BrandMark';

const FOOTER_GROUPS = [
  {
    title: 'Explore',
    links: [
      { to: '/laboratories', label: 'Laboratories' },
      { to: '/challenges', label: 'NeuroChallenges' },
      { to: '/science', label: 'Science' },
      { to: '/labs/neurogenesis', label: 'NEUROGENESIS workspace' },
      { to: '/labs/memora', label: 'MEMORA workspace' },
      { to: '/labs/waves', label: 'WAVES workspace' },
    ],
  },
  {
    title: 'NEUROVERSE',
    links: [
      { to: '/about', label: 'About' },
      { to: '/research', label: 'Research' },
      { to: '/documentation', label: 'Documentation' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { to: '/privacy', label: 'Privacy Policy' },
      { to: '/terms', label: 'Terms' },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-paper print:hidden" data-print-hide>
      <div className="mx-auto w-full max-w-[1240px] px-5 py-12 sm:px-8 sm:py-16">
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr_0.8fr]">
          <div>
            <Link to="/" aria-label="NEUROVERSE home" className="inline-flex items-center gap-2.5 rounded-sm">
              <BrandMark className="h-7 w-7 text-ink" />
              <span className="text-[0.9375rem] font-semibold tracking-[0.2em] text-ink">
                NEUROVERSE
              </span>
            </Link>
            <p className="mt-5 max-w-[16ch] font-display text-[1.75rem] leading-[1.05] text-ink">
              The Science of Intelligence, Explored.
            </p>
            <p className="mt-4 max-w-[42ch] text-sm leading-relaxed text-muted">
              An interactive computational neuroscience laboratory. Built as an independent student
              project for neuroscience education and reproducible exploration.
            </p>
            <p className="label-mono mt-5 text-muted">M6–M13 · Research expansion · Ten laboratories open</p>
          </div>

          {FOOTER_GROUPS.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="label-mono text-muted">{group.title}</h2>
              <ul className="mt-4 space-y-1">
                {group.links.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="inline-flex min-h-10 items-center text-sm text-ink-soft transition-colors hover:text-ink hover:underline hover:decoration-orange hover:underline-offset-4"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 NEUROVERSE. For education and research. Not a medical device.</p>
          <p className="font-mono">Version 1.0.0 · Milestones M6–M13</p>
        </div>
      </div>
    </footer>
  );
}
