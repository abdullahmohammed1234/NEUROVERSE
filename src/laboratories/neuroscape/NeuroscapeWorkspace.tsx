import { lazy, Suspense, useMemo, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import {
  BRAIN_CONNECTION_TYPE_META,
  BRAIN_CONNECTION_TYPE_ORDER,
  BRAIN_CONNECTIONS,
  BRAIN_GUIDED_PATHS,
  BRAIN_REGION_BY_ID,
  BRAIN_REGION_GROUP_LABELS,
  BRAIN_REGIONS,
  BRAIN_SCHEMATIC_NOTE,
  BRAIN_STRUCTURE_CLASS_BY_ID,
  BRAIN_STRUCTURE_CLASS_LABELS,
  auditBrainAtlas,
  connectionsForRegion,
  filterBrainRegions,
  regionCoordinateSummary,
  regionHemisphereLabel,
  type BrainConnection,
  type BrainConnectionType,
  type BrainRegionGroup,
  type BrainRegionId,
} from '@/research';
import { cn } from '@/utils/cn';
import {
  buildGuidedTour,
  clampTourStepIndex,
  CONNECTION_TYPE_FILTERS,
  connectionRelationLabel,
  connectionTypeCounts,
  connectionsByDirectionForRegion,
  directionLabel,
  explorationLinksForRegion,
  filterConnectionsByType,
  findRegionTourStep,
  relatedModelLinksForRegion,
  type ConnectionTypeFilter,
  type RegionConnectionDirection,
} from './atlasHelpers';

const BrainViewer3D = lazy(() => import('./BrainViewer3D'));

/**
 * NEUROSCAPE — interactive 3D brain anatomy and connectivity explorer.
 *
 * NEUROSCAPE is a viewing and study instrument, not a simulation model. It is
 * intentionally absent from the scientific model registry and experiment
 * history, and its exploration state is not recorded as a scientific run.
 * Region data, connection types, and references come from
 * src/research/brainAnatomy.ts.
 */

type GroupFilter = BrainRegionGroup | 'all';

function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function LineSample({ type, className }: { readonly type: BrainConnectionType; readonly className?: string }) {
  const stroke =
    type === 'anatomical'
      ? 'var(--viz-node-jade)'
      : type === 'educational-pathway'
        ? 'var(--viz-signal)'
        : 'var(--viz-node-inhib)';
  const dash = type === 'anatomical' ? undefined : type === 'educational-pathway' ? '7 4' : '1.5 4';
  return (
    <svg width="30" height="8" viewBox="0 0 30 8" aria-hidden="true" className={cn('shrink-0', className)}>
      <line
        x1="1"
        y1="4"
        x2="29"
        y2="4"
        stroke={stroke}
        strokeWidth="2.2"
        strokeDasharray={dash}
        strokeLinecap={type === 'functional-association' ? 'round' : 'butt'}
      />
    </svg>
  );
}

function arrowFor(connection: BrainConnection): string {
  return connection.directed ? '→' : '↔';
}

const GROUP_FILTERS: readonly { readonly id: GroupFilter; readonly label: string }[] = [
  { id: 'all', label: 'All regions' },
  { id: 'cerebral-cortex', label: 'Cerebral cortex' },
  { id: 'subcortical', label: 'Subcortical' },
  { id: 'hindbrain', label: 'Hindbrain' },
  { id: 'brainstem', label: 'Brainstem' },
];

function fallbackGroup(connections: readonly BrainConnection[]): string {
  if (connections.length === 0) return 'None';
  return connections.map((connection) => connection.label).join(' · ');
}

function ThreeDFallback({ message, selectedRegionId }: { readonly message: string; readonly selectedRegionId: BrainRegionId }) {
  const region = BRAIN_REGION_BY_ID[selectedRegionId];
  const groups = useMemo(() => connectionsByDirectionForRegion(selectedRegionId), [selectedRegionId]);
  return (
    <div
      data-testid="ns-3d-fallback"
      className="flex min-h-[320px] items-center justify-center bg-[var(--viz-surface)] px-4 py-8 sm:min-h-[420px] sm:px-6 sm:py-10"
    >
      <div className="w-full max-w-[60ch] text-left">
        <p className="label-mono text-center text-orange-text">3D view unavailable</p>
        <p className="mt-2 text-center text-sm leading-relaxed text-ink-soft">{message}</p>
        <p className="mt-2 text-center text-xs leading-relaxed text-muted">
          The region list, region details, connection list, and guided paths work without 3D. Select
          regions from the navigator to explore the same atlas data.
        </p>
        <div
          data-testid="ns-fallback-summary"
          className="mt-4 rounded-sm border border-line bg-raised px-3.5 py-3 text-xs leading-relaxed text-ink-soft"
        >
          <p className="label-mono text-muted">Accessible atlas summary · current selection</p>
          <p className="mt-1.5 font-medium text-ink">{region.name}</p>
          <p data-testid="ns-fallback-structure" className="mt-0.5 text-[11px] text-muted">
            {BRAIN_STRUCTURE_CLASS_LABELS[BRAIN_STRUCTURE_CLASS_BY_ID[selectedRegionId]]} ·{' '}
            {regionHemisphereLabel(region)}
          </p>
          <dl className="mt-2 space-y-1.5">
            <div>
              <dt className="inline font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted">Outgoing ({groups.outgoing.length}): </dt>
              <dd className="inline">{fallbackGroup(groups.outgoing)}</dd>
            </div>
            <div>
              <dt className="inline font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted">Incoming ({groups.incoming.length}): </dt>
              <dd className="inline">{fallbackGroup(groups.incoming)}</dd>
            </div>
            <div>
              <dt className="inline font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted">Reciprocal ({groups.reciprocal.length}): </dt>
              <dd className="inline">{fallbackGroup(groups.reciprocal)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-[11px] text-muted">
            Directions are relative to the selected region. No anatomical edge is implied for a
            functional association.
          </p>
        </div>
      </div>
    </div>
  );
}

export function NeuroscapeWorkspace() {
  const [selectedRegionId, setSelectedRegionId] = useState<BrainRegionId>('frontal');
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [activePathId, setActivePathId] = useState<string | null>(null);
  const [tourStepIndex, setTourStepIndex] = useState(0);
  const [connectionTypeFilter, setConnectionTypeFilter] = useState<ConnectionTypeFilter>('all');
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const webglAvailable = useMemo(() => supportsWebGL(), []);
  const atlasAudit = useMemo(() => auditBrainAtlas(), []);

  const region = BRAIN_REGION_BY_ID[selectedRegionId];
  const regionStructureClass = BRAIN_STRUCTURE_CLASS_BY_ID[selectedRegionId];
  const regionStructureLabel = BRAIN_STRUCTURE_CLASS_LABELS[regionStructureClass];
  const regionCoordinates = useMemo(() => regionCoordinateSummary(BRAIN_REGION_BY_ID[selectedRegionId]), [selectedRegionId]);
  const activePath = activePathId ? BRAIN_GUIDED_PATHS.find((path) => path.id === activePathId) ?? null : null;
  const filteredRegions = useMemo(() => filterBrainRegions(query, groupFilter), [query, groupFilter]);
  const regionConnections = useMemo(() => connectionsForRegion(selectedRegionId), [selectedRegionId]);
  const regionConnectionGroups = useMemo(
    () => connectionsByDirectionForRegion(selectedRegionId),
    [selectedRegionId],
  );
  const connectionCounts = useMemo(() => connectionTypeCounts(BRAIN_CONNECTIONS), []);
  const visibleConnections = useMemo(
    () => filterConnectionsByType(BRAIN_CONNECTIONS, connectionTypeFilter),
    [connectionTypeFilter],
  );
  const tourSteps = useMemo(() => (activePath ? buildGuidedTour(activePath) : []), [activePath]);
  const safeTourStepIndex = activePath ? clampTourStepIndex(activePath, tourStepIndex) : 0;
  const currentTourStep = tourSteps[safeTourStepIndex] ?? null;
  const selectedConnection = selectedConnectionId
    ? BRAIN_CONNECTIONS.find((connection) => connection.id === selectedConnectionId) ?? null
    : null;
  const relatedModels = relatedModelLinksForRegion(selectedRegionId);
  const explorationLinks = explorationLinksForRegion(selectedRegionId);
  const regionConnectionSections: readonly {
    readonly direction: RegionConnectionDirection;
    readonly title: string;
    readonly empty: string;
    readonly connections: readonly BrainConnection[];
  }[] = [
    {
      direction: 'outgoing',
      title: `${directionLabel('outgoing')} from this region`,
      empty: 'No directed connection leaves this region in the curated set.',
      connections: regionConnectionGroups.outgoing,
    },
    {
      direction: 'incoming',
      title: `${directionLabel('incoming')} to this region`,
      empty: 'No directed connection enters this region in the curated set.',
      connections: regionConnectionGroups.incoming,
    },
    {
      direction: 'reciprocal',
      title: 'Reciprocal (both directions)',
      empty: 'No reciprocal curated connection.',
      connections: regionConnectionGroups.reciprocal,
    },
  ];

  const highlightedConnectionIds = useMemo(() => {
    if (activePath) {
      const pathIds = activePath.connectionIds.filter((id) => {
        if (connectionTypeFilter === 'all') return true;
        const connection = BRAIN_CONNECTIONS.find((candidate) => candidate.id === id);
        return connection?.type === connectionTypeFilter;
      });
      if (selectedConnectionId && !pathIds.includes(selectedConnectionId)) pathIds.push(selectedConnectionId);
      return pathIds;
    }
    const ids = regionConnections
      .filter((connection) => connectionTypeFilter === 'all' || connection.type === connectionTypeFilter)
      .map((connection) => connection.id);
    if (selectedConnectionId && !ids.includes(selectedConnectionId)) ids.push(selectedConnectionId);
    return ids;
  }, [activePath, connectionTypeFilter, regionConnections, selectedConnectionId]);

  const activeRegionIds = useMemo(() => {
    if (activePath) {
      const ids = new Set<BrainRegionId>(activePath.regionIds);
      ids.add(selectedRegionId);
      return [...ids];
    }
    return [selectedRegionId];
  }, [activePath, selectedRegionId]);

  const selectRegion = (id: BrainRegionId) => {
    setSelectedRegionId(id);
    setSelectedConnectionId(null);
    setActivePathId(null);
    setTourStepIndex(0);
  };

  const selectConnection = (connection: BrainConnection) => {
    setActivePathId(null);
    setTourStepIndex(0);
    setSelectedRegionId(connection.from);
    setSelectedConnectionId(connection.id);
  };

  const selectPath = (pathId: string) => {
    const path = BRAIN_GUIDED_PATHS.find((candidate) => candidate.id === pathId);
    if (!path) return;
    const steps = buildGuidedTour(path);
    const firstStep = steps[0] ?? null;
    setActivePathId(path.id);
    setTourStepIndex(0);
    setSelectedConnectionId(null);
    setSelectedRegionId(firstStep?.regionId ?? (path.regionIds[0] as BrainRegionId));
  };

  const goToTourStep = (pathId: string, requestedIndex: number) => {
    const path = BRAIN_GUIDED_PATHS.find((candidate) => candidate.id === pathId);
    if (!path) return;
    const steps = buildGuidedTour(path);
    const index = clampTourStepIndex(path, requestedIndex);
    const step = steps[index];
    if (!step) return;
    setActivePathId(path.id);
    setTourStepIndex(index);
    setSelectedRegionId(step.regionId);
    setSelectedConnectionId(step.connectionId);
  };

  const selectPathRegion = (pathId: string, id: BrainRegionId) => {
    const path = BRAIN_GUIDED_PATHS.find((candidate) => candidate.id === pathId);
    setSelectedRegionId(id);
    setSelectedConnectionId(null);
    if (!path) return;
    const regionStep = findRegionTourStep(path, id);
    if (regionStep !== null) setTourStepIndex(regionStep);
  };

  const handleTourKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!activePath) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToTourStep(activePath.id, safeTourStepIndex + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToTourStep(activePath.id, safeTourStepIndex - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      goToTourStep(activePath.id, 0);
    } else if (event.key === 'End') {
      event.preventDefault();
      goToTourStep(activePath.id, tourSteps.length - 1);
    }
  };

  const handleRegionKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = Math.min(filteredRegions.length - 1, index + 1);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      nextIndex = Math.max(0, index - 1);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = filteredRegions.length - 1;
    }
    if (nextIndex === null) return;
    const nextRegion = filteredRegions[nextIndex];
    if (!nextRegion) return;
    event.preventDefault();
    selectRegion(nextRegion.id);
    if (typeof document !== 'undefined') {
      document.getElementById(`ns-region-option-${nextRegion.id}`)?.focus();
    }
  };

  const clearPath = () => {
    setActivePathId(null);
    setTourStepIndex(0);
  };

  const resetFilters = () => {
    setQuery('');
    setGroupFilter('all');
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:py-10">
      <header className="border-b border-line pb-6">
        <p className="label-mono text-orange-text">NEUROSCAPE · Anatomy &amp; connectivity explorer</p>
        <div className="mt-3 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[52rem]">
            <h1 className="font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-ink">
              Brain Anatomy Explorer
            </h1>
            <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              Explore ten major brain regions in a simplified interactive 3D schematic. Select a region to
              read its location, broad functional associations, incoming and outgoing connections,
              anatomical nuance, and references. Step through guided tours, filter by connection type,
              and compare anatomical connections with simplified educational pathways and functional
              associations.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-3 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive" dot>
                Available · M4
              </Badge>
              <Badge tone="info">Atlas enhanced · M13</Badge>
              <Badge tone="neutral">Atlas explorer · not a simulation</Badge>
              <Badge tone="neutral">
                {BRAIN_REGIONS.length} regions · {BRAIN_CONNECTIONS.length} connections
              </Badge>
            </div>
          </div>
        </div>
      </header>

      <p className="mt-5 rounded-sm border border-orange/40 bg-orange-wash px-4 py-3 text-xs leading-relaxed text-ink-soft">
        {BRAIN_SCHEMATIC_NOTE}
      </p>

      <div className="mt-6 grid gap-x-8 gap-y-8 lg:grid-cols-12">
        <div className="min-w-0 space-y-8 lg:col-span-8">
          {/* 01 · 3D explorer */}
          <section aria-labelledby="ns-3d-heading" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <h2 id="ns-3d-heading" className="label-mono flex items-baseline gap-2.5 text-muted">
                <span className="text-orange-text">01</span>
                <span>3D schematic</span>
              </h2>
              <span className="font-mono text-[10.5px] text-muted">Left and right hemispheres shown · hover or click a region</span>
            </div>
            <figure className="overflow-hidden rounded-sm border border-line bg-raised">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line px-4 py-2.5 sm:px-5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="label-mono text-orange-text">Fig. S-01</span>
                  <span className="label-mono text-muted">Simplified 3D brain schematic · interactive</span>
                </div>
                <Badge tone="orange">Static geometry · not medical data</Badge>
              </div>
              {webglAvailable ? (
                <ErrorBoundary
                  fallback={
                    <ThreeDFallback
                      selectedRegionId={selectedRegionId}
                      message="The 3D scene could not be rendered in this browser. This usually means WebGL is unavailable or blocked."
                    />
                  }
                >
                  <Suspense
                    fallback={
                      <div className="flex min-h-[320px] items-center justify-center bg-[var(--viz-surface)] px-6 text-center sm:min-h-[420px]">
                        <p className="label-mono text-muted">Loading 3D viewer…</p>
                      </div>
                    }
                  >
                    <BrainViewer3D
                      selectedRegionId={selectedRegionId}
                      selectedConnectionId={selectedConnectionId}
                      highlightedConnectionIds={highlightedConnectionIds}
                      activeRegionIds={activeRegionIds}
                      onSelectRegion={selectRegion}
                    />
                  </Suspense>
                </ErrorBoundary>
              ) : (
                <ThreeDFallback
                  selectedRegionId={selectedRegionId}
                  message="The 3D view needs WebGL, which is not available in this browser."
                />
              )}
              <figcaption className="border-t border-line px-4 py-3 text-[0.8125rem] leading-relaxed text-ink-soft sm:px-5">
                The brain is a simplified 3D schematic: a unified folded cortical shell with two
                hemispheres, labelled lobes, a cerebellum, and a brainstem, plus coarse deep-structure
                volumes. The shell is solid until a deep structure or its connections are selected, then
                fades so the internal shapes and highlighted tubes can be inspected. The geometry is a
                deliberately simplified educational representation, not an anatomical scan, not to scale,
                and not a registered brain atlas. Highlighted tubes show the connections of the selected
                region or guided path: jade = anatomical connection, orange = simplified educational
                pathway, grey = functional association. Arrows mark direction on directed entries;
                reciprocal entries have no arrow, and the lists below label incoming, outgoing, and
                reciprocal connections relative to the selected region. Drag to rotate, use the zoom and
                Reset view buttons or the mouse wheel, or pick regions from the navigator.
              </figcaption>
            </figure>
            {selectedConnection ? (
              <div
                data-testid="ns-selected-connection"
                className="mt-3 rounded-sm border border-line bg-raised px-4 py-3"
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <LineSample type={selectedConnection.type} />
                  <span className="text-sm font-medium text-ink">{selectedConnection.label}</span>
                  <Badge tone={selectedConnection.type === 'anatomical' ? 'info' : selectedConnection.type === 'educational-pathway' ? 'orange' : 'neutral'}>
                    {BRAIN_CONNECTION_TYPE_META[selectedConnection.type].label}
                  </Badge>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{selectedConnection.description}</p>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {BRAIN_CONNECTION_TYPE_META[selectedConnection.type].description}
                </p>
              </div>
            ) : null}
          </section>

          {/* 02 · Guided paths */}
          <section aria-labelledby="ns-paths-heading" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <h2 id="ns-paths-heading" className="label-mono flex items-baseline gap-2.5 text-muted">
                <span className="text-orange-text">02</span>
                <span>Guided exploration paths</span>
              </h2>
              {activePath ? (
                <Button variant="ghost" size="sm" onClick={clearPath}>
                  Clear guided path
                </Button>
              ) : (
                <span className="font-mono text-[10.5px] text-muted">Optional · highlights regions and connections</span>
              )}
            </div>
            <div role="group" aria-label="Guided exploration paths" className="flex flex-wrap gap-1.5">
              {BRAIN_GUIDED_PATHS.map((path) => {
                const active = activePath?.id === path.id;
                return (
                  <button
                    key={path.id}
                    type="button"
                    data-testid={`ns-path-option-${path.id}`}
                    aria-pressed={active}
                    onClick={() => selectPath(path.id)}
                    className={cn(
                      'inline-flex min-h-9 items-center rounded-sm border px-3 py-1.5 text-left text-xs transition-colors',
                      active
                        ? 'border-ink bg-ink font-medium text-paper'
                        : 'border-line bg-raised text-ink-soft hover:border-line-strong hover:text-ink',
                    )}
                  >
                    {path.title}
                  </button>
                );
              })}
            </div>
            {activePath ? (
              <div data-testid="ns-active-path" className="mt-3 rounded-sm border border-line bg-raised px-4 py-4">
                <h3 className="font-display text-2xl leading-tight text-ink">{activePath.title}</h3>
                <p className="mt-2 max-w-[72ch] text-sm leading-relaxed text-ink-soft">{activePath.description}</p>
                {currentTourStep ? (
                  <div
                    data-testid="ns-tour"
                    className="mt-3 rounded-sm border border-line bg-paper px-3.5 py-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <p className="label-mono text-orange-text">
                        Step {safeTourStepIndex + 1} of {tourSteps.length} · {currentTourStep.kind === 'region' ? 'Region' : 'Connection'}
                      </p>
                      <span className="font-mono text-[10px] text-muted">{currentTourStep.meta}</span>
                    </div>
                    <p
                      data-testid="ns-tour-step"
                      aria-live="polite"
                      className="mt-2 text-sm font-medium text-ink"
                    >
                      {currentTourStep.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-soft">{currentTourStep.detail}</p>
                    {currentTourStep.kind === 'connection' ? (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                        {currentTourStep.connectionId
                          ? BRAIN_CONNECTION_TYPE_META[
                              BRAIN_CONNECTIONS.find((connection) => connection.id === currentTourStep.connectionId)?.type ?? 'anatomical'
                            ].label
                          : null}{' '}
                        · Direction labels in the region detail are relative to the selected region.
                      </p>
                    ) : null}
                    <div
                      role="group"
                      aria-label="Guided tour step navigation"
                      aria-describedby="ns-tour-keyboard-hint"
                      data-testid="ns-tour-controls"
                      tabIndex={0}
                      onKeyDown={handleTourKeyDown}
                      className="mt-3 flex flex-wrap items-center gap-2"
                    >
                      <Button
                        variant="secondary"
                        size="sm"
                        data-testid="ns-tour-prev"
                        disabled={safeTourStepIndex <= 0}
                        onClick={() => goToTourStep(activePath.id, safeTourStepIndex - 1)}
                      >
                        Previous step
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        data-testid="ns-tour-next"
                        disabled={safeTourStepIndex >= tourSteps.length - 1}
                        onClick={() => goToTourStep(activePath.id, safeTourStepIndex + 1)}
                      >
                        Next step
                      </Button>
                      <span id="ns-tour-keyboard-hint" className="font-mono text-[10px] text-muted">
                        Focus this group, then use Left, Right, Home, or End to move between steps
                      </span>
                    </div>
                  </div>
                ) : null}
                <ol className="mt-3 flex flex-wrap items-center gap-1.5">
                  {activePath.regionIds.map((id) => (
                    <li key={id} className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => selectPathRegion(activePath.id, id)}
                        aria-pressed={id === selectedRegionId}
                        className={cn(
                          'inline-flex min-h-8 items-center rounded-sm border px-2.5 text-xs transition-colors',
                          id === selectedRegionId
                            ? 'border-orange bg-orange-wash text-orange-text'
                            : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
                        )}
                      >
                        {BRAIN_REGION_BY_ID[id].name}
                      </button>
                    </li>
                  ))}
                </ol>
                <ul className="mt-3 space-y-1.5">
                  {activePath.connectionIds.map((id) => {
                    const connection = BRAIN_CONNECTIONS.find((candidate) => candidate.id === id);
                    if (!connection) return null;
                    const active = connection.id === selectedConnectionId;
                    return (
                      <li key={id} className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => selectConnection(connection)}
                          aria-pressed={active}
                          className={cn(
                            'inline-flex min-h-8 items-center gap-2 rounded-sm border px-2.5 text-left text-xs transition-colors',
                            active
                              ? 'border-orange bg-orange-wash text-orange-text'
                              : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
                          )}
                        >
                          <LineSample type={connection.type} />
                          <span>{connection.label}</span>
                        </button>
                        <span className="text-[11px] text-muted">{BRAIN_CONNECTION_TYPE_META[connection.type].label}</span>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-3 rounded-sm border border-line bg-paper px-3 py-2 text-xs leading-relaxed text-muted">
                  {activePath.note}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Choose a guided path to highlight its regions and connections in the 3D view and in the
                connection list. Every path is a teaching simplification; its note states what is compressed
                or omitted.
              </p>
            )}
          </section>

          {/* 03 · Connection list */}
          <section aria-labelledby="ns-connections-heading" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <h2 id="ns-connections-heading" className="label-mono flex items-baseline gap-2.5 text-muted">
                <span className="text-orange-text">03</span>
                <span>Curated connections &amp; legend</span>
              </h2>
              <span className="font-mono text-[10.5px] text-muted">{BRAIN_CONNECTIONS.length} curated entries</span>
            </div>
            <div className="grid gap-2 rounded-sm border border-line bg-raised p-3 sm:grid-cols-3">
              {BRAIN_CONNECTION_TYPE_ORDER.map((type) => (
                <div key={type}
                  className="min-w-0">
                  <div className="flex items-center gap-2">
                    <LineSample type={type} />
                    <span className="text-xs font-medium text-ink">{BRAIN_CONNECTION_TYPE_META[type].label}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    {BRAIN_CONNECTION_TYPE_META[type].legendLine}. {BRAIN_CONNECTION_TYPE_META[type].description}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-sm border border-line bg-raised px-3.5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="label-mono text-muted">Filter connections by type</p>
                <span className="font-mono text-[10.5px] text-muted">
                  {visibleConnections.length} of {BRAIN_CONNECTIONS.length} shown
                </span>
              </div>
              <div
                data-testid="ns-connection-filter"
                role="group"
                aria-label="Filter connections by type"
                className="mt-2 flex flex-wrap gap-1.5"
              >
                {CONNECTION_TYPE_FILTERS.map((filter) => {
                  const active = connectionTypeFilter === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      data-testid={`ns-connection-type-filter-${filter.id}`}
                      aria-pressed={active}
                      onClick={() => setConnectionTypeFilter(filter.id)}
                      className={cn(
                        'inline-flex min-h-9 items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs transition-colors',
                        active
                          ? 'border-ink bg-ink font-medium text-paper'
                          : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
                      )}
                    >
                      <span>{filter.label}</span>
                      <span className={cn('font-mono text-[10px]', active ? 'text-paper/80' : 'text-muted')}>
                        ({connectionCounts[filter.id]})
                      </span>
                    </button>
                  );
                })}
              </div>
              <p role="status" aria-live="polite" className="mt-2 text-[11px] leading-relaxed text-muted">
                {connectionTypeFilter === 'all'
                  ? 'Showing all curated entries. Direction labels below are relative to the selected region.'
                  : `Showing ${BRAIN_CONNECTION_TYPE_META[connectionTypeFilter].label.toLowerCase()} entries only. Filtering changes the list and highlighted set, never the curated classifications.`}
              </p>
            </div>

            <div data-testid="ns-connections-list" className="mt-4 space-y-5">
              {visibleConnections.length === 0 ? (
                <p className="rounded-sm border border-dashed border-line-strong bg-raised px-4 py-5 text-sm text-ink-soft">
                  No curated connections match this filter.
                </p>
              ) : null}
              {BRAIN_CONNECTION_TYPE_ORDER.filter(
                (type) => connectionTypeFilter === 'all' || connectionTypeFilter === type,
              ).map((type) => {
                const connections = visibleConnections.filter((connection) => connection.type === type);
                return (
                  <div key={type}>
                    <h3 className="label-mono flex items-center gap-2 text-muted">
                      <LineSample type={type} />
                      {BRAIN_CONNECTION_TYPE_META[type].label}
                      <span className="font-mono text-[10px] normal-case tracking-normal text-muted">
                        ({connections.length})
                      </span>
                    </h3>
                    <ul className="mt-2 divide-y divide-line rounded-sm border border-line bg-raised">
                      {connections.map((connection) => {
                        const active = connection.id === selectedConnectionId;
                        const relation = connectionRelationLabel(connection, selectedRegionId);
                        return (
                          <li key={connection.id} data-testid={`ns-connection-item-${connection.id}`}>
                            <button
                              type="button"
                              data-testid={`ns-connection-option-${connection.id}`}
                              aria-pressed={active}
                              onClick={() => selectConnection(connection)}
                              className={cn(
                                'flex min-h-10 w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2 text-left text-sm transition-colors',
                                active ? 'bg-orange-wash text-ink' : 'text-ink-soft hover:bg-paper hover:text-ink',
                              )}
                            >
                              <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
                                <span aria-hidden="true" className="font-mono text-xs text-jade-text">
                                  {arrowFor(connection)}
                                </span>
                                <span className="font-medium text-ink">{connection.label}</span>
                                {relation ? (
                                  <span
                                    data-testid={`ns-connection-relation-${connection.id}`}
                                    className="rounded-xs border border-line px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.06em] text-muted"
                                  >
                                    {relation}
                                  </span>
                                ) : null}
                              </span>
                              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                                {BRAIN_REGION_BY_ID[connection.from].shortLabel} {arrowFor(connection)}{' '}
                                {BRAIN_REGION_BY_ID[connection.to].shortLabel}
                              </span>
                            </button>
                            {active ? (
                              <div className="border-t border-line bg-paper px-3.5 py-2.5">
                                <p className="text-sm leading-relaxed text-ink-soft">{connection.description}</p>
                                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                                  {BRAIN_CONNECTION_TYPE_META[connection.type].description}
                                </p>
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Side column · region navigator and detail */}
        <div className="min-w-0 space-y-8 lg:col-span-4">
          <section aria-labelledby="ns-navigator-heading" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <h2 id="ns-navigator-heading" className="label-mono flex items-baseline gap-2.5 text-muted">
                <span className="text-orange-text">04</span>
                <span>Region navigator</span>
              </h2>
              <span className="font-mono text-[10.5px] text-muted">Works without 3D</span>
            </div>
            <div className="rounded-sm border border-line bg-raised p-3.5">
              <label htmlFor="ns-region-search" className="label-mono block text-muted">
                Search regions
              </label>
              <input
                id="ns-region-search"
                data-testid="ns-region-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="e.g. memory, visual, striatum"
                className="mt-1.5 h-9 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink placeholder:text-muted"
              />
              <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter regions by group">
                {GROUP_FILTERS.map((filter) => {
                  const active = groupFilter === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      data-testid={`ns-group-filter-${filter.id}`}
                      aria-pressed={active}
                      onClick={() => setGroupFilter(filter.id)}
                      className={cn(
                        'inline-flex min-h-8 items-center rounded-sm border px-2.5 py-1 text-xs transition-colors',
                        active
                          ? 'border-ink bg-ink font-medium text-paper'
                          : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
              <p role="status" aria-live="polite" className="mt-2.5 font-mono text-[10.5px] text-muted">
                {filteredRegions.length} of {BRAIN_REGIONS.length} regions shown
              </p>
              {filteredRegions.length === 0 ? (
                <div data-testid="ns-empty-filter" className="mt-2 rounded-sm border border-dashed border-line-strong px-3 py-4 text-sm leading-relaxed text-ink-soft">
                  No regions match &ldquo;{query.trim()}&rdquo;
                  {groupFilter !== 'all' ? ` in ${BRAIN_REGION_GROUP_LABELS[groupFilter]}` : ''}. Try a
                  broader term or reset the filters.{' '}
                  <button type="button" onClick={resetFilters} className="link-editorial font-medium text-jade-text">
                    Reset filters
                  </button>
                </div>
              ) : (
                <>
                  <p id="ns-region-keyboard-hint" className="mt-2 text-[11px] leading-relaxed text-muted">
                    Keyboard: Tab enters the list, arrow keys move between regions, Home / End jump to the
                    ends, and Enter or Space selects.
                  </p>
                  <ul
                    data-testid="ns-region-list"
                    aria-label="Brain regions"
                    aria-describedby="ns-region-keyboard-hint"
                    className="mt-2 space-y-1"
                  >
                  {filteredRegions.map((candidate, index) => {
                    const selected = candidate.id === selectedRegionId;
                    const selectedInList = filteredRegions.some((item) => item.id === selectedRegionId);
                    const tabbable = selected || (!selectedInList && index === 0);
                    return (
                      <li key={candidate.id}>
                        <button
                          id={`ns-region-option-${candidate.id}`}
                          type="button"
                          data-testid={`ns-region-option-${candidate.id}`}
                          aria-pressed={selected}
                          tabIndex={tabbable ? 0 : -1}
                          onKeyDown={(event) => handleRegionKeyDown(event, index)}
                          onClick={() => selectRegion(candidate.id)}
                          className={cn(
                            'flex min-h-10 w-full items-center justify-between gap-2 rounded-sm border px-2.5 py-1.5 text-left text-sm transition-colors',
                            selected
                              ? 'border-orange bg-orange-wash text-ink'
                              : 'border-transparent text-ink-soft hover:border-line hover:bg-paper hover:text-ink',
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block font-medium leading-tight text-ink">{candidate.name}</span>
                            <span className="mt-0.5 block text-[10.5px] leading-tight text-muted">
                              {BRAIN_REGION_GROUP_LABELS[candidate.group]} · {candidate.bilateral ? 'bilateral' : 'midline'} ·{' '}
                              {BRAIN_STRUCTURE_CLASS_LABELS[BRAIN_STRUCTURE_CLASS_BY_ID[candidate.id]]}
                            </span>
                          </span>
                          {selected ? (
                            <span className="label-mono shrink-0 text-orange-text">Selected</span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                  </ul>
                </>
              )}
            </div>
          </section>

          <section aria-labelledby="ns-detail-heading" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <h2 id="ns-detail-heading" className="label-mono flex items-baseline gap-2.5 text-muted">
                <span className="text-orange-text">05</span>
                <span>Region detail</span>
              </h2>
              <span className="font-mono text-[10.5px] text-muted">Curated · referenced</span>
            </div>
            <article data-testid="ns-region-detail" className="rounded-sm border border-line bg-raised">
              <div className="border-b border-line px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{BRAIN_REGION_GROUP_LABELS[region.group]}</Badge>
                  <Badge tone="neutral">{region.bilateral ? 'Bilateral representation' : 'Midline representation'}</Badge>
                  <Badge tone="neutral">
                    <span data-testid="ns-region-structure-badge">{regionStructureLabel}</span>
                  </Badge>
                </div>
                <h3 data-testid="ns-region-name" className="mt-2 font-display text-3xl leading-none text-ink">
                  {region.name}
                </h3>
              </div>
              <div className="space-y-4 px-4 py-4 text-sm">
                <div
                  data-testid="ns-region-structure"
                  className="rounded-sm border border-line bg-paper px-3 py-2.5"
                >
                  <h4 className="label-mono text-orange-text">Schematic structure &amp; display coordinates</h4>
                  <dl className="mt-1.5 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="inline text-muted">Structure class: </dt>
                      <dd className="inline text-ink-soft">{regionStructureLabel}</dd>
                    </div>
                    <div>
                      <dt className="inline text-muted">Hemispheres: </dt>
                      <dd className="inline text-ink-soft">{regionHemisphereLabel(region)}</dd>
                    </div>
                    <div>
                      <dt className="inline text-muted">Mean display centre (x, y, z): </dt>
                      <dd className="inline font-mono text-ink-soft">
                        {regionCoordinates.centroid.map((value) => value.toFixed(2)).join(', ')}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline text-muted">Display shapes: </dt>
                      <dd className="inline text-ink-soft">{regionCoordinates.shapeCount}</dd>
                    </div>
                  </dl>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                    Schematic display units, not millimetres and not MNI or Talairach coordinates.
                  </p>
                </div>
                <div>
                  <h4 className="label-mono text-orange-text">Anatomical location</h4>
                  <p className="mt-1.5 leading-relaxed text-ink-soft">{region.location}</p>
                </div>
                <div>
                  <h4 className="label-mono text-orange-text">Broad functional associations</h4>
                  <ul className="mt-1.5 space-y-1.5">
                    {region.functions.map((item) => (
                      <li key={item} className="border-l-2 border-line-strong pl-3 leading-relaxed text-ink-soft">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="label-mono text-orange-text">Connections of this region</h4>
                  <p
                    role="status"
                    aria-live="polite"
                    data-testid="ns-selection-status"
                    className="mt-1.5 text-xs leading-relaxed text-ink-soft"
                  >
                    {regionConnectionGroups.outgoing.length} outgoing · {regionConnectionGroups.incoming.length}{' '}
                    incoming · {regionConnectionGroups.reciprocal.length} reciprocal (relative to {region.name}).
                  </p>
                  {regionConnections.length === 0 ? (
                    <p className="mt-1.5 text-xs text-muted">No curated connection reaches this region.</p>
                  ) : (
                    <div data-testid="ns-region-connections" className="mt-2 space-y-3">
                      {regionConnectionSections.map((section) => (
                        <div key={section.direction} data-testid={`ns-region-connections-${section.direction}`}>
                          <h5 className="label-mono text-[10px] text-muted">
                            {section.title}{' '}
                            <span className="font-mono normal-case tracking-normal">({section.connections.length})</span>
                          </h5>
                          {section.connections.length === 0 ? (
                            <p className="mt-1 text-[11px] leading-relaxed text-muted">{section.empty}</p>
                          ) : (
                            <ul className="mt-1.5 space-y-1.5">
                              {section.connections.map((connection) => {
                                const active = connection.id === selectedConnectionId;
                                return (
                                  <li key={connection.id}>
                                    <button
                                      type="button"
                                      data-testid={`ns-region-connection-${section.direction}-${connection.id}`}
                                      onClick={() => selectConnection(connection)}
                                      aria-pressed={active}
                                      className={cn(
                                        'flex min-h-9 w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-sm border px-2.5 py-1.5 text-left text-xs transition-colors',
                                        active
                                          ? 'border-orange bg-orange-wash text-orange-text'
                                          : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
                                      )}
                                    >
                                      <LineSample type={connection.type} />
                                      <span className="font-medium text-ink">{connection.label}</span>
                                      <span className="text-[10.5px] text-muted">
                                        {BRAIN_CONNECTION_TYPE_META[connection.type].label}
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    Direction is relative to {region.name}. Solid = anatomical, dashed = simplified
                    educational pathway, dotted = functional association (not drawn as an anatomical edge).
                    Reciprocal entries apply in both directions.
                  </p>
                </div>
                <div data-testid="ns-related-study">
                  <h4 className="label-mono text-orange-text">Related models, labs &amp; experiments</h4>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                    These are conceptual or laboratory associations, not simulations of {region.name}.
                    NEUROSCAPE is not a registered model and does not run in DISCOVERY.
                  </p>
                  {relatedModels.length > 0 ? (
                    <ul className="mt-2 space-y-2">
                      {relatedModels.map((model) => (
                        <li key={model.modelId} className="rounded-sm border border-line bg-paper px-2.5 py-2">
                          <Link
                            to={`/labs/neuroguide?model=${model.modelId}`}
                            className="link-editorial font-medium text-jade-text"
                          >
                            {model.modelName}
                          </Link>
                          <p className="mt-1 text-[11px] leading-relaxed text-muted">{model.note}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 rounded-sm border border-line bg-paper px-2.5 py-2 text-[11px] leading-relaxed text-muted">
                      No registered computational model in NEUROVERSE targets this region&rsquo;s circuitry.
                      The atlas does not invent a model link.
                    </p>
                  )}
                  <ul className="mt-2 space-y-1.5">
                    {explorationLinks.map((link) => (
                      <li key={link.to} className="text-xs leading-relaxed">
                        <Link to={link.to} className="link-editorial font-medium text-ink-soft hover:text-jade-text">
                          {link.label}
                          <span className="sr-only"> for {region.name}</span>
                        </Link>
                        <span className="block text-[11px] text-muted">{link.note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="label-mono text-orange-text">Anatomical nuance &amp; limits</h4>
                  <ul className="mt-1.5 space-y-2">
                    {region.nuance.map((note) => (
                      <li key={note} className="border-l-2 border-orange/50 pl-3 leading-relaxed text-ink-soft">
                        {note}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="label-mono text-orange-text">References</h4>
                  <ReferenceList referenceIds={region.references} className="mt-2" />
                </div>
              </div>
            </article>
          </section>
        </div>
      </div>

      {/* Scientific notes */}
      <section aria-labelledby="ns-notes-heading" className="mt-10 min-w-0">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
          <h2 id="ns-notes-heading" className="label-mono flex items-baseline gap-2.5 text-muted">
            <span className="text-orange-text">06</span>
            <span>Scientific notes &amp; limitations</span>
          </h2>
          <span className="font-mono text-[10.5px] text-muted">Exploration, not an experiment</span>
        </div>
        <div className="rounded-sm border border-line bg-raised">
          <div className="grid grid-cols-1 gap-8 p-5 sm:p-6 lg:grid-cols-12 lg:gap-10">
            <div className="min-w-0 lg:col-span-7">
              <h3 className="font-display text-2xl leading-tight text-ink">What NEUROSCAPE is, and what it is not</h3>
              <p className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-ink-soft">
                NEUROSCAPE is an anatomical and connectivity visualization for orientation and study. It
                represents ten coarse regions as simplified 3D shapes and draws a small curated set of
                connections between them. It is not a simulation model, is not part of the scientific model
                registry, and does not record runs in experiment history: viewing regions is exploration,
                not a scientific experiment. No numerical parameters or measured coordinates are attached
                to the shapes.
              </p>

              <h3 className="mt-7 font-display text-2xl leading-tight text-ink">How connections are classified</h3>
              <dl className="mt-3 divide-y divide-line border-t border-line">
                {BRAIN_CONNECTION_TYPE_ORDER.map((type) => (
                  <div key={type} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[11rem_1fr]">
                    <dt>
                      <span className="flex items-center gap-2 text-sm font-medium text-ink">
                        <LineSample type={type} />
                        {BRAIN_CONNECTION_TYPE_META[type].label}
                      </span>
                      <span className="mt-1 block text-xs text-muted">{BRAIN_CONNECTION_TYPE_META[type].legendLine}</span>
                    </dt>
                    <dd className="text-sm leading-relaxed text-ink-soft">
                      {BRAIN_CONNECTION_TYPE_META[type].description}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Connections are drawn only when the curated data lists them with a description and
                references. Two regions that are functionally related are not drawn as connected unless a
                documented anatomical projection or a clearly labelled functional association is included.
                The list is deliberately small: it is not a connectome and does not show most white-matter
                tracts or subcortical nuclei.
              </p>

              <h3 className="mt-7 font-display text-2xl leading-tight text-ink">Representation and data provenance</h3>
              <ul className="mt-3 space-y-2.5">
                {[
                  'The outer brain is a procedural folded cortical shell with two hemispheres, four lobe labels, a shaped cerebellum, and a tapered brainstem. Four regions are mapped to cortical lobes on the shell; the other six use coarse display volumes from the anatomy registry (nine regions are bilateral and the brainstem is midline). Centres, radii, and lobe boundaries are display parameters chosen to make the schematic readable, not stereotaxic coordinates or measurements.',
                  'The cortical shell is solid by default. It becomes translucent when a deep region, a deep connection, or a guided path involving a deep structure is selected so that internal shapes and connection tubes can be inspected. This is a viewing aid, not an anatomical cutaway through a real brain.',
                  'Region descriptions, connection descriptions, and guided paths were written from standard neuroscience textbooks and the primary literature listed in the reference registry. Reference metadata and DOIs were checked against publisher and DOI records. Descriptions emphasise broad associations, distributed networks, and the limits of simple localisation.',
                  'NEUROSCAPE uses the same Three.js and React Three Fiber infrastructure as the neuron preview in NEUROGENESIS. The 3D viewer is loaded lazily, renders only on demand, disposes its geometry on unmount or when highlighted edges change, and has no continuous animation. Hovering a shape shows its region name, structure class, and hemisphere; keyboard and non-3D access use the region navigator.',
                ].map((note) => (
                  <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                    {note}
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 lg:col-span-5">
              <div className="rounded-sm border border-orange/40 bg-orange-wash px-4 py-3.5">
                <p className="label-mono text-orange-text">Interpretation caution</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  This is a simplified study schematic. It is not a radiological image, an anatomical
                  atlas, a connectome, or a surgical reference, and it must not be used for diagnosis,
                  surgery, or any clinical decision. Functions are described as broad associations, not as
                  single-purpose centres. Every region and connection involves many other structures that
                  are not shown.
                </p>
              </div>

              <div
                data-testid="ns-atlas-audit"
                className="mt-7 rounded-sm border border-line bg-paper px-3.5 py-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h3 className="label-mono text-muted">Atlas consistency check</h3>
                  <span
                    data-testid="ns-audit-status"
                    className={cn(
                      'font-mono text-[10px] uppercase tracking-[0.08em]',
                      atlasAudit.ok ? 'text-jade-text' : 'text-orange-text',
                    )}
                  >
                    {atlasAudit.ok
                      ? 'No internal issues found'
                      : `${atlasAudit.issues.length} internal issue${atlasAudit.issues.length === 1 ? '' : 's'} found`}
                  </span>
                </div>
                <dl
                  data-testid="ns-audit-counts"
                  className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-ink-soft sm:grid-cols-3"
                >
                  {[
                    ['Regions', atlasAudit.counts.regions],
                    ['Cortical lobes', atlasAudit.counts.corticalLobes],
                    ['Cerebellum', atlasAudit.counts.cerebellum],
                    ['Brainstem', atlasAudit.counts.brainstem],
                    ['Deep structures', atlasAudit.counts.deepStructures],
                    ['Bilateral', atlasAudit.counts.bilateral],
                    ['Midline', atlasAudit.counts.midline],
                    ['Connections', atlasAudit.counts.connections],
                    ['Anatomical', atlasAudit.counts.anatomical],
                    ['Educational pathways', atlasAudit.counts.educationalPathways],
                    ['Functional associations', atlasAudit.counts.functionalAssociations],
                    ['Guided paths', atlasAudit.counts.guidedPaths],
                  ].map(([label, value]) => (
                    <div key={String(label)}>
                      <dt className="inline text-muted">{label}: </dt>
                      <dd className="inline">{value}</dd>
                    </div>
                  ))}
                </dl>
                {atlasAudit.issues.length > 0 ? (
                  <ul
                    data-testid="ns-audit-issues"
                    className="mt-2 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-orange-text"
                  >
                    {atlasAudit.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                ) : null}
                <details className="mt-2">
                  <summary className="cursor-pointer text-[11px] font-medium text-ink-soft">
                    Scope and cautions ({atlasAudit.cautions.length})
                  </summary>
                  <ul
                    data-testid="ns-audit-cautions"
                    className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-muted"
                  >
                    {atlasAudit.cautions.map((caution) => (
                      <li key={caution}>{caution}</li>
                    ))}
                  </ul>
                </details>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  This check verifies internal consistency of the curated schematic data only: unique
                  IDs, complete metadata, mirrored bilateral shapes, finite in-bounds display
                  coordinates, valid connection endpoints, and valid guided-path references. It does
                  not check anatomy against a stereotaxic atlas, scan, or connectome.
                </p>
              </div>

              <h3 className="label-mono mt-7 text-muted">Limitations of this explorer</h3>
              <ul className="mt-3 space-y-2.5">
                {[
                  'Ten regions is a small fraction of the brain. Brainstem nuclei, individual thalamic nuclei, striatal subregions, cortical areas, and white-matter tracts are collapsed or omitted.',
                  'Functional associations are broad summaries. They do not imply that a region is solely responsible for a function, and they do not replace the primary literature.',
                  'The 3D shell, lobe boundaries, and deep volumes are simplified schematic forms with no claim of anatomical precision. Use a validated atlas for stereotaxic or morphological questions.',
                  'No 3D viewer state, viewing history, or selection is stored. Exploration is not recorded as an experiment because it produces no scientific run.',
                ].map((note) => (
                  <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                    {note}
                  </li>
                ))}
              </ul>

              <h3 className="label-mono mt-7 text-muted">References</h3>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Sources consulted for the region and connection summaries. Bibliographic details and DOIs
                were checked against publisher and DOI records.
              </p>
              <ReferenceList
                referenceIds={[
                  'kandel-2021',
                  'purves-neuroscience',
                  'albin-1989',
                  'delong-1990',
                  'gerfen-surmeier-2011',
                ]}
                className="mt-3"
              />
              <p className="mt-4 text-xs leading-relaxed text-muted">
                Full notes: <span className="font-mono">docs/science/brain-anatomy-connectivity.md</span>.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
