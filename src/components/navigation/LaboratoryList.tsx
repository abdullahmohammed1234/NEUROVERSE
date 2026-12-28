import { NavLink } from 'react-router';
import { LabIcon } from '@/components/ui/LabIcon';
import { getAvailabilityMeta, LABORATORIES } from '@/laboratories/registry';
import { cn } from '@/utils/cn';

interface LaboratoryListProps {
  currentId?: string;
  onNavigate?: () => void;
}

/** Shared laboratory navigation list used by the switcher drawer and mobile panel. */
export function LaboratoryList({ currentId, onNavigate }: LaboratoryListProps) {
  return (
    <ul className="divide-y divide-line">
      {LABORATORIES.map((laboratory) => {
        const meta = getAvailabilityMeta(laboratory.availability);
        const isCurrent = laboratory.id === currentId;
        return (
          <li key={laboratory.id}>
            <NavLink
              to={laboratory.route}
              onClick={onNavigate}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'flex min-h-12 items-center gap-3 py-2.5 transition-colors',
                isCurrent ? 'text-ink' : 'text-ink-soft hover:text-ink',
              )}
            >
              <span className="label-mono w-5 shrink-0 text-muted">
                {String(laboratory.index).padStart(2, '0')}
              </span>
              <LabIcon
                icon={laboratory.icon}
                className={cn(
                  'h-6 w-6 shrink-0',
                  laboratory.availability !== 'in-development' ? 'text-jade-text' : 'text-muted',
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-medium tracking-[0.06em]">{laboratory.name}</span>
                  {isCurrent ? <span className="label-mono text-orange-text">Current</span> : null}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      meta.tone === 'positive' ? 'bg-positive' : 'bg-line-strong',
                    )}
                  />
                  {meta.shortLabel}
                </span>
              </span>
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}
