import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Drawer } from '@/components/ui/Drawer';
import { Icon } from '@/components/ui/Icon';
import { getLaboratory, listLaboratoriesByAvailability } from '@/laboratories/registry';
import { LaboratoryList } from './LaboratoryList';

interface LaboratorySwitcherProps {
  currentId?: string;
}

/** Workspace control that opens a push-over drawer with all ten laboratories. */
export function LaboratorySwitcher({ currentId }: LaboratorySwitcherProps) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const current = currentId ? getLaboratory(currentId) : undefined;
  const openNames = listLaboratoriesByAvailability('available')
    .map((laboratory) => laboratory.name)
    .join(', ');

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={current ? `${current.name} — switch laboratory` : 'Laboratories — switch laboratory'}
        className="inline-flex h-10 min-w-0 max-w-full items-center gap-1.5 rounded-sm px-2 text-ink transition-colors hover:bg-deep"
      >
        <span className="label-mono truncate">{current ? current.name : 'Laboratories'}</span>
        <Icon name="chevron-down" className="h-4 w-4 shrink-0 text-muted" />
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Laboratories"
        footer={
          <p className="text-xs leading-relaxed text-muted">
            {openNames} are open with runnable models. Other laboratories show planned scope only.
          </p>
        }
      >
        <LaboratoryList currentId={currentId} onNavigate={() => setOpen(false)} />
        <div className="mt-5 border-t border-line pt-4">
          <Link
            to="/laboratories"
            onClick={() => setOpen(false)}
            className="link-editorial inline-flex items-center gap-1.5 text-sm text-ink-soft"
          >
            Laboratory index
            <Icon name="arrow-up-right" className="h-3.5 w-3.5" />
          </Link>
        </div>
      </Drawer>
    </>
  );
}
