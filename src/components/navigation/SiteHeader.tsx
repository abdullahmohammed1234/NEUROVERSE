import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { BrandMark } from '@/components/ui/BrandMark';
import { ButtonLink } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/utils/cn';
import { ThemeToggle } from './ThemeToggle';

const NAV_LINKS = [
  { to: '/laboratories', label: 'Laboratories' },
  { to: '/challenges', label: 'Challenges' },
  { to: '/science', label: 'Science' },
  { to: '/research', label: 'Research' },
  { to: '/about', label: 'About' },
] as const;

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper print:hidden" data-print-hide>
      <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between gap-3 px-5 sm:px-8">
        <Link to="/" aria-label="NEUROVERSE home" className="flex shrink-0 items-center gap-2.5 rounded-sm">
          <BrandMark className="h-7 w-7 text-ink" />
          <span className="hidden text-[0.9375rem] font-semibold tracking-[0.2em] text-ink sm:inline">
            NEUROVERSE
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-0.5 md:flex">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                cn(
                  'inline-flex h-10 items-center rounded-sm px-2.5 text-sm transition-colors lg:px-3',
                  isActive
                    ? 'font-medium text-ink underline decoration-orange decoration-2 underline-offset-[6px]'
                    : 'text-ink-soft hover:text-ink',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <div className="hidden lg:block">
            <ButtonLink to="/labs/neurogenesis" size="sm">
              Open workspace
              <Icon name="arrow-right" className="h-4 w-4" />
            </ButtonLink>
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-line text-ink transition-colors hover:bg-deep md:hidden"
          >
            <Icon name="menu" className="h-5 w-5" />
          </button>
        </div>
      </div>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <nav aria-label="Mobile primary">
          <ul>
            {NAV_LINKS.map((link, index) => (
              <li key={link.to} className="border-b border-line">
                <NavLink
                  to={link.to}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-14 items-baseline gap-4 py-3.5',
                      isActive ? 'text-ink' : 'text-ink-soft',
                    )
                  }
                >
                  <span className="label-mono text-orange-text">
                    {String(index + 1).padStart(2, '0')}
                  </span>{' '}
                  <span className="font-display text-2xl leading-none">{link.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-6 space-y-3">
          <ButtonLink
            to="/laboratories"
            size="lg"
            className="w-full"
            onClick={() => setMenuOpen(false)}
          >
            Explore the Laboratories
            <Icon name="arrow-right" className="h-4 w-4" />
          </ButtonLink>
          <ButtonLink
            to="/labs/neurogenesis"
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={() => setMenuOpen(false)}
          >
            Open the NEUROGENESIS workspace
          </ButtonLink>
        </div>

        <p className="mt-6 text-xs leading-relaxed text-muted">
          NEUROVERSE 1.0. All ten laboratories are open: eight scientific or anatomical laboratories plus
          DISCOVERY (experiment studio) and NEUROGUIDE (scientific companion).
        </p>
      </Drawer>
    </header>
  );
}
