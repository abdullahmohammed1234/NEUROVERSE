import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { SiteFooter } from '@/components/navigation/SiteFooter';
import { SiteHeader } from '@/components/navigation/SiteHeader';
import { PageLoading } from '@/components/ui/PageLoading';
import { ScrollToTop } from './ScrollToTop';

export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <ScrollToTop />
      <a href="#main-content" className="skip-link print:hidden" data-print-hide>
        Skip to content
      </a>
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
