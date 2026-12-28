import { Suspense, lazy, useRef, type KeyboardEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { MembraneCircuitDiagram } from '@/components/visualization/MembraneCircuitDiagram';
import { NeuronSchematic } from '@/components/visualization/NeuronSchematic';
import { useWorkspaceStore, type PreviewFigure } from '@/stores/workspaceStore';
import { cn } from '@/utils/cn';

const NeuronSpatialView = lazy(() => import('@/components/visualization/NeuronSpatialView'));

const FIGURES: readonly {
  id: PreviewFigure;
  label: string;
  figureId: string;
  title: string;
  caption: string;
}[] = [
  {
    id: 'neuron',
    label: 'Neuron schematic',
    figureId: 'Fig. N-04a',
    title: 'Multipolar neuron · anatomical schematic',
    caption:
      'Schematic anatomy of a multipolar neuron with the direction of action-potential propagation marked. Simplified and not to scale. It shows the cell type that the model abstracts.',
  },
  {
    id: 'circuit',
    label: 'Membrane circuit',
    figureId: 'Fig. N-04b',
    title: 'Passive membrane · equivalent circuit',
    caption:
      'Lumped circuit of the passive membrane that the leaky integrate-and-fire model is built from. Threshold and reset are applied as a rule after integration and are described in the notes.',
  },
  {
    id: 'spatial',
    label: 'Spatial view (3D)',
    figureId: 'Fig. N-04c',
    title: 'Neuronal network · 3D schematic',
    caption:
      'Illustrative 3D schematic of connected neurons, loaded on demand as a preview of the spatial visualization layer. The shapes and connections are not anatomical measurements and not simulation data.',
  },
];

function SpatialViewFallback() {
  return (
    <div className="flex h-[320px] items-center justify-center px-6 text-center sm:h-[400px]">
      <p className="max-w-[44ch] text-sm leading-relaxed text-ink-soft">
        The 3D view needs WebGL, which is not available in this browser. Select the neuron schematic
        or membrane circuit tab instead. The 3D scene is an illustrative schematic, not simulation
        data.
      </p>
    </div>
  );
}

/**
 * Static reference plates kept from M0: neuron schematic, membrane circuit,
 * and the lazily loaded 3D schematic. These are labeled illustrative/reference
 * figures and are never presented as computed results.
 */
export function ReferencePlates() {
  const previewFigure = useWorkspaceStore((state) => state.previewFigure);
  const setPreviewFigure = useWorkspaceStore((state) => state.setPreviewFigure);
  const tabListRef = useRef<HTMLDivElement>(null);

  const activeFigure = FIGURES.find((figure) => figure.id === previewFigure) ?? FIGURES[0];

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(
      tabListRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [],
    );
    const currentIndex = buttons.findIndex((button) => button === document.activeElement);
    if (currentIndex === -1) return;
    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % buttons.length;
    if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = buttons.length - 1;
    const nextFigure = FIGURES[nextIndex];
    buttons[nextIndex]?.focus();
    setPreviewFigure(nextFigure.id);
  };

  return (
    <FigureFrame
      figureId={activeFigure.figureId}
      title={activeFigure.title}
      aside={<Badge tone="orange">Static · not data</Badge>}
      caption={activeFigure.caption}
    >
      <div
        ref={tabListRef}
        role="tablist"
        aria-label="Reference figures"
        onKeyDown={handleTabKeyDown}
        className="flex gap-1 overflow-x-auto border-b border-line bg-raised px-3 py-2"
      >
        {FIGURES.map((figure, index) => {
          const selected = figure.id === activeFigure.id;
          return (
            <button
              key={figure.id}
              type="button"
              role="tab"
              id={`figure-tab-${figure.id}`}
              aria-selected={selected}
              aria-controls="figure-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => setPreviewFigure(figure.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setPreviewFigure(figure.id);
                }
              }}
              className={cn(
                'inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-sm px-3 text-sm transition-colors',
                selected
                  ? 'bg-ink font-medium text-paper'
                  : 'text-ink-soft hover:bg-deep hover:text-ink',
              )}
            >
              <span className="font-mono text-[10px] opacity-70">{index + 1}</span>
              {figure.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id="figure-panel"
        aria-labelledby={`figure-tab-${activeFigure.id}`}
        tabIndex={0}
        className="focus-visible:outline-offset-[-3px]"
      >
        {activeFigure.id === 'neuron' ? (
          <div className="p-3 sm:p-5">
            <NeuronSchematic />
          </div>
        ) : null}
        {activeFigure.id === 'circuit' ? (
          <div className="p-3 sm:p-5">
            <MembraneCircuitDiagram />
          </div>
        ) : null}
        {activeFigure.id === 'spatial' ? (
          <ErrorBoundary resetKey={activeFigure.id} fallback={<SpatialViewFallback />}>
            <Suspense
              fallback={
                <div role="status" className="flex h-[320px] items-center justify-center sm:h-[400px]">
                  <p className="label-mono text-muted">Loading 3D view</p>
                </div>
              }
            >
              <NeuronSpatialView />
            </Suspense>
          </ErrorBoundary>
        ) : null}
      </div>
    </FigureFrame>
  );
}
