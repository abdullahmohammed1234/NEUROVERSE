import { lazy, Suspense } from 'react';
import { useParams } from 'react-router';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { PageLoading } from '@/components/ui/PageLoading';
import { usePageTitle } from '@/hooks/usePageTitle';
import { getLaboratory } from '@/laboratories/registry';
import { LaboratoryStatusPage } from './LaboratoryStatusPage';
import NotFoundPage from './NotFoundPage';

/**
 * Each laboratory workspace is its own lazy chunk, so opening one laboratory
 * downloads only that laboratory's model code, controls, and visualizations.
 * The 3D neuron view inside NEUROGENESIS and the 3D brain viewer inside
 * NEUROSCAPE keep their own nested lazy imports, so Three.js loads only when
 * a 3D view is actually requested.
 */
const NeurogenesisWorkspace = lazy(() =>
  import('@/laboratories/neurogenesis/NeurogenesisWorkspace').then((module) => ({
    default: module.NeurogenesisWorkspace,
  })),
);
const MemoraWorkspace = lazy(() =>
  import('@/laboratories/memora/MemoraWorkspace').then((module) => ({
    default: module.MemoraWorkspace,
  })),
);
const NeurosynthWorkspace = lazy(() =>
  import('@/laboratories/neurosynth/NeurosynthWorkspace').then((module) => ({
    default: module.NeurosynthWorkspace,
  })),
);
const CognitionWorkspace = lazy(() =>
  import('@/laboratories/cognition/CognitionWorkspace').then((module) => ({
    default: module.CognitionWorkspace,
  })),
);
const WavesWorkspace = lazy(() =>
  import('@/laboratories/waves/WavesWorkspace').then((module) => ({
    default: module.WavesWorkspace,
  })),
);
const NeuropathWorkspace = lazy(() =>
  import('@/laboratories/neuropath/NeuropathWorkspace').then((module) => ({
    default: module.NeuropathWorkspace,
  })),
);
const NeuroscapeWorkspace = lazy(() =>
  import('@/laboratories/neuroscape/NeuroscapeWorkspace').then((module) => ({
    default: module.NeuroscapeWorkspace,
  })),
);
const NeurochemWorkspace = lazy(() =>
  import('@/laboratories/neurochem/NeurochemWorkspace').then((module) => ({
    default: module.NeurochemWorkspace,
  })),
);
const DiscoveryWorkspace = lazy(() =>
  import('@/laboratories/discovery/DiscoveryWorkspace').then((module) => ({
    default: module.DiscoveryWorkspace,
  })),
);
const NeuroguideWorkspace = lazy(() =>
  import('@/laboratories/neuroguide/NeuroguideWorkspace').then((module) => ({
    default: module.NeuroguideWorkspace,
  })),
);

function WorkspaceLoadFallback() {
  return <PageLoading className="min-h-[40vh]" />;
}

/** Resolves /labs/:labId to a lazy runnable workspace, an honest status page, or a 404. */
export default function LaboratoryPage() {
  const { labId } = useParams();
  const laboratory = labId ? getLaboratory(labId) : undefined;

  usePageTitle(
    laboratory
      ? laboratory.availability === 'in-development'
        ? `${laboratory.name} · In development`
        : laboratory.availability === 'available'
          ? `${laboratory.name} · Workspace`
          : `${laboratory.name} · Workspace preview`
      : 'Page not found',
  );

  if (!laboratory) return <NotFoundPage />;

  if (laboratory.availability === 'available') {
    let workspace = null;
    if (laboratory.id === 'neurogenesis') workspace = <NeurogenesisWorkspace />;
    else if (laboratory.id === 'memora') workspace = <MemoraWorkspace />;
    else if (laboratory.id === 'neurosynth') workspace = <NeurosynthWorkspace />;
    else if (laboratory.id === 'cognition') workspace = <CognitionWorkspace />;
    else if (laboratory.id === 'waves') workspace = <WavesWorkspace />;
    else if (laboratory.id === 'neuropath') workspace = <NeuropathWorkspace />;
    else if (laboratory.id === 'neuroscape') workspace = <NeuroscapeWorkspace />;
    else if (laboratory.id === 'neurochem') workspace = <NeurochemWorkspace />;
    else if (laboratory.id === 'discovery') workspace = <DiscoveryWorkspace />;
    else if (laboratory.id === 'neuroguide') workspace = <NeuroguideWorkspace />;
    if (workspace) {
      return (
        <ErrorBoundary
          resetKey={laboratory.id}
          fallback={
            <div className="mx-auto w-full max-w-[860px] px-5 py-16 sm:px-8">
              <p className="label-mono text-orange-text">Workspace error</p>
              <h1 className="mt-2 font-display text-3xl leading-tight text-ink">
                This laboratory workspace could not be loaded.
              </h1>
              <p className="mt-3 max-w-[60ch] text-sm leading-relaxed text-ink-soft">
                The workspace module failed to load or render. Reload the page to try again. Your
                local experiment history is kept in this browser.
              </p>
            </div>
          }
        >
          <Suspense fallback={<WorkspaceLoadFallback />}>{workspace}</Suspense>
        </ErrorBoundary>
      );
    }
  }

  return <LaboratoryStatusPage laboratory={laboratory} />;
}
