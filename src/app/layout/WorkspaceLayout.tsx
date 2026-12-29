import { Suspense } from 'react';
import { Outlet, useParams } from 'react-router';
import { MobileDock } from '@/components/navigation/MobileDock';
import { WorkspaceHeader } from '@/components/navigation/WorkspaceHeader';
import { PageLoading } from '@/components/ui/PageLoading';
import { getLaboratory } from '@/laboratories/registry';
import { ScrollToTop } from './ScrollToTop';

/** Reusable workspace shell for all laboratories. */
export function WorkspaceLayout() {
  const { labId } = useParams();
  const current = labId ? getLaboratory(labId) : undefined;

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <ScrollToTop />
      <a href="#main-content" className="skip-link print:hidden" data-print-hide>
        Skip to content
      </a>
      <WorkspaceHeader current={current} />
      <main id="main-content" tabIndex={-1} className="flex-1 pb-24 focus:outline-none md:pb-0 print:pb-0">
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      </main>
      <MobileDock current={current} />
    </div>
  );
}
