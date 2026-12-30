import { lazy } from 'react';
import { Navigate, Outlet, type RouteObject } from 'react-router';
import { PublicLayout } from '@/app/layout/PublicLayout';
import { WorkspaceLayout } from '@/app/layout/WorkspaceLayout';
import { StorageWarningBanner } from '@/components/ui/StorageWarningBanner';
import LandingPage from '@/app/pages/LandingPage';

const LaboratoryDiscoveryPage = lazy(() => import('@/app/pages/LaboratoryDiscoveryPage'));
const LaboratoryPage = lazy(() => import('@/app/pages/LaboratoryPage'));
const SciencePage = lazy(() => import('@/app/pages/SciencePage'));
const AboutPage = lazy(() => import('@/app/pages/AboutPage'));
const ResearchPage = lazy(() => import('@/app/pages/ResearchPage'));
const DocumentationPage = lazy(() => import('@/app/pages/DocumentationPage'));
const PrivacyPage = lazy(() => import('@/app/pages/PrivacyPage'));
const TermsPage = lazy(() => import('@/app/pages/TermsPage'));
const NotFoundPage = lazy(() => import('@/app/pages/NotFoundPage'));
const NeuroChallengesPage = lazy(() =>
  import('@/laboratories/challenges/NeuroChallengesWorkspace').then((module) => ({
    default: module.NeuroChallengesWorkspace,
  })),
);

function RootLayout() {
  return (
    <>
      <StorageWarningBanner />
      <Outlet />
    </>
  );
}

/** Route table shared by the browser router and test memory routers. */
export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <LandingPage /> },
          { path: 'laboratories', element: <LaboratoryDiscoveryPage /> },
          { path: 'science', element: <SciencePage /> },
          { path: 'about', element: <AboutPage /> },
          { path: 'research', element: <ResearchPage /> },
          { path: 'documentation', element: <DocumentationPage /> },
          { path: 'privacy', element: <PrivacyPage /> },
          { path: 'terms', element: <TermsPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      {
        element: <WorkspaceLayout />,
        children: [
          { path: 'labs/:labId', element: <LaboratoryPage /> },
          { path: 'challenges', element: <NeuroChallengesPage /> },
          { path: 'workspace', element: <Navigate to="/labs/neurogenesis" replace /> },
        ],
      },
    ],
  },
];
