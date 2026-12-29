import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { useTheme } from '@/hooks/useTheme';
import { getAvailabilityMeta, listLaboratoriesByAvailability, LABORATORIES } from '@/laboratories/registry';
import type { LaboratoryDefinition } from '@/types/laboratory';
import { cn } from '@/utils/cn';

interface MobileDockProps {
  current?: LaboratoryDefinition;
}

/**
 * Thumb-friendly bottom navigation for small screens.
 * "Laboratories" expands into a panel with all ten destinations.
 */
export function MobileDock({ current }: MobileDockProps) {
  const [labsOpen, setLabsOpen] = useState(false);
  const { resolved, toggleResolvedTheme } = useTheme();
  const location = useLocation();
  const previewLab = listLaboratoriesByAvailability('available')[0];
  const openNames = listLaboratoriesByAvailability('available')
    .map((laboratory) => laboratory.name)
    .join(', ');

  useEffect(() => {
    setLabsOpen(false);
  }, [location.pathname]);

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden print:hidden" data-print-hide>
      {labsOpen ? (
        <div id="mobile-lab-panel" className="nv-rise border-b border-line bg-paper">
          <div className="flex items-center justify-between px-4 pb-1 pt-2">
            <p className="label-mono text-muted">Laboratories · {LABORATORIES.length}</p>
            <button
              type="button"
              onClick={() => setLabsOpen(false)}
              aria-label="Close laboratory list"
              className="inline-flex h-10 w-10 items-center justify-center rounded-sm text-ink-soft transition-colors hover:bg-deep hover:text-ink"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>
          <div className="max-h-[48vh] overflow-y-auto overscroll-contain px-4 pb-3">
            <ul className="grid grid-cols-2 gap-1.5">
              {LABORATORIES.map((laboratory) => {
                const meta = getAvailabilityMeta(laboratory.availability);
                const isCurrent = laboratory.id === current?.id;
                return (
                  <li key={laboratory.id}>
                    <Link
                      to={laboratory.route}
                      onClick={() => setLabsOpen(false)}
                      aria-current={isCurrent ? 'page' : undefined}
                      className={cn(
                        'flex min-h-11 items-center gap-2 rounded-sm border px-2.5 py-2 transition-colors',
                        isCurrent
                          ? 'border-ink bg-deep text-ink'
                          : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'h-1.5 w-1.5 shrink-0 rounded-full',
                          meta.tone === 'positive' ? 'bg-positive' : 'bg-line-strong',
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium tracking-[0.05em]">
                        {laboratory.name}
                      </span>
                      <span className="sr-only"> — {meta.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              All ten laboratories are open: {openNames}. NEUROSCAPE is an anatomy explorer,
              DISCOVERY is the research environment, and NEUROGUIDE is the scientific companion.
            </p>
          </div>
        </div>
      ) : null}

      <nav aria-label="Workspace mobile" className="grid h-16 grid-cols-3">
        <button
          type="button"
          onClick={() => setLabsOpen((value) => !value)}
          aria-expanded={labsOpen}
          aria-controls="mobile-lab-panel"
          className={cn(
            'flex flex-col items-center justify-center gap-1 transition-colors',
            labsOpen ? 'text-ink' : 'text-ink-soft',
          )}
        >
          <Icon name="grid" className="h-5 w-5" />
          <span className="text-[0.6875rem] font-medium leading-none">Laboratories</span>
        </button>
        <Link
          to={previewLab?.route ?? '/labs/neurogenesis'}
          aria-current={current && current.availability !== 'in-development' ? 'page' : undefined}
          className={cn(
            'flex flex-col items-center justify-center gap-1 transition-colors',
            current && current.availability !== 'in-development' ? 'text-ink' : 'text-ink-soft',
          )}
        >
          <Icon name="layers" className="h-5 w-5" />
          <span className="text-[0.6875rem] font-medium leading-none">Workspace</span>
        </Link>
        <button
          type="button"
          onClick={toggleResolvedTheme}
          aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="flex flex-col items-center justify-center gap-1 text-ink-soft transition-colors"
        >
          <Icon name={resolved === 'dark' ? 'sun' : 'moon'} className="h-5 w-5" />
          <span className="text-[0.6875rem] font-medium leading-none">Theme</span>
        </button>
      </nav>
    </div>
  );
}
