import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { BrandMark } from '@/components/ui/BrandMark';
import { Icon } from '@/components/ui/Icon';
import { getAvailabilityMeta } from '@/laboratories/registry';
import type { LaboratoryDefinition } from '@/types/laboratory';
import { LaboratorySwitcher } from './LaboratorySwitcher';
import { ThemeToggle } from './ThemeToggle';

interface WorkspaceHeaderProps {
  current?: LaboratoryDefinition;
}

/** Compact top bar for the scientific workspace. */
export function WorkspaceHeader({ current }: WorkspaceHeaderProps) {
  const meta = current ? getAvailabilityMeta(current.availability) : undefined;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper print:hidden" data-print-hide>
      <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center gap-2 px-4 sm:gap-3 sm:px-6">
        <Link to="/" aria-label="NEUROVERSE home" className="flex shrink-0 items-center gap-2 rounded-sm">
          <BrandMark className="h-6 w-6 text-ink" />
          <span className="hidden text-[0.8125rem] font-semibold tracking-[0.2em] text-ink lg:inline">
            NEUROVERSE
          </span>
        </Link>
        <span aria-hidden="true" className="hidden h-5 w-px bg-line lg:block" />
        <div className="min-w-0 flex-1 lg:flex-none">
          <LaboratorySwitcher currentId={current?.id} />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {current && current.id !== 'neuroguide' ? (
            <Link
              to={`/labs/neuroguide?lab=${current.id}`}
              aria-label={`Open the NEUROGUIDE guide for ${current.name}`}
              title={`NEUROGUIDE guide for ${current.name}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-sm border border-line px-2 text-xs font-medium text-ink-soft transition-colors hover:border-line-strong hover:text-ink sm:px-2.5"
            >
              <Icon name="book" className="h-4 w-4" />
              <span className="hidden xl:inline">Guide</span>
            </Link>
          ) : null}
          {current && meta ? (
            <span className="hidden md:inline-flex">
              <Badge tone={meta.tone} dot>
                {meta.label}
              </Badge>
            </span>
          ) : null}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
