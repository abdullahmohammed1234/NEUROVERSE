import { lazy, Suspense, useMemo, useState } from 'react';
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
  connectionsForRegion,
  filterBrainRegions,
  type BrainConnection,
  type BrainConnectionType,
  type BrainRegionGroup,
  type BrainRegionId,
} from '@/research';
import { cn } from '@/utils/cn';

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

function ThreeDFallback({ message }: { readonly message: string }) {
  return (
    <div
      data-testid="ns-3d-fallback"
      className="flex min-h-[320px] items-center justify-center bg-[var(--viz-surface)] px-6 py-10 text-center sm:min-h-[420px]"
    >
      <div className="max-w-[48ch]">
        <p className="label-mono text-orange-text">3D view unavailable</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{message}</p>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          The region list, region details, connection list, and guided paths work without 3D. Select
          regions from the navigator to explore the same atlas data.
        </p>
      </div>
    </div>
  );
}

export function NeuroscapeWorkspace() {
  const [selectedRegionId, setSelectedRegionId] = useState<BrainRegionId>('frontal');
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [activePathId, setActivePathId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const webglAvailable = useMemo(() => supportsWebGL(), []);

  const region = BRAIN_REGION_BY_ID[selectedRegionId];
  const activePath = activePathId ? BRAIN_GUIDED_PATHS.find((path) => path.id === activePathId) ?? null : null;
  const filteredRegions = useMemo(() => filterBrainRegions(query, groupFilter), [query, groupFilter]);
  const regionConnections = useMemo(() => connectionsForRegion(selectedRegionId), [selectedRegionId]);
  const selectedConnection = selectedConnectionId
    ? BRAIN_CONNECTIONS.find((connection) => connection.id === selectedConnectionId) ?? null
    : null;

  const highlightedConnectionIds = useMemo(() => {
    if (activePath) return activePath.connectionIds;
    const ids = regionConnections.map((connection) => connection.id);
    if (selectedConnectionId && !ids.includes(selectedConnectionId)) ids.push(selectedConnectionId);
    return ids;
  }, [activePath, regionConnections, selectedConnectionId]);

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
  };

  const selectConnection = (connection: BrainConnection) => {
    setActivePathId(null);
    setSelectedRegionId(connection.from);
    setSelectedConnectionId(connection.id);
  };

  const selectPath = (pathId: string) => {
    const path = BRAIN_GUIDED_PATHS.find((candidate) => candidate.id === pathId);
    if (!path) return;
    setActivePathId(path.id);
    setSelectedConnectionId(null);
    setSelectedRegionId(path.regionIds[0] as BrainRegionId);
  };

  const clearPath = () => {
    setActivePathId(null);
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
              read its location, broad functional associations, connections, anatomical nuance, and
              references. Follow guided paths to trace selected circuits, and compare anatomical
              connections with simplified educational pathways and functional associations.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-3 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive" dot>
                Available · M4
              </Badge>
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
              <span className="font-mono text-[10.5px] text-muted">Left and right hemispheres shown · click a region</span>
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
                    <ThreeDFallback message="The 3D scene could not be rendered in this browser. This usually means WebGL is unavailable or blocked." />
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
                <ThreeDFallback message="The 3D view needs WebGL, which is not available in this browser." />
              )}
              <figcaption className="border-t border-line px-4 py-3 text-[0.8125rem] leading-relaxed text-ink-soft sm:px-5">
                Each region is drawn as one or two ellipsoids positioned to suggest its location; cortical
                lobes are semi-transparent so deeper structures remain visible. The geometry is a
                deliberately simplified educational representation, not an anatomical scan, not to scale,
                and not a registered brain atlas. Highlighted tubes show the connections of the selected
                region or guided path: jade = anatomical connection, orange = simplified educational
                pathway, grey = functional association. Drag to rotate, use the zoom and Reset view buttons
                or the mouse wheel, or pick regions from the navigator.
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
                <ol className="mt-3 flex flex-wrap items-center gap-1.5">
                  {activePath.regionIds.map((id) => (
                    <li key={id} className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedRegionId(id)}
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
                <div key={type} className="min-w-0">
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

            <div data-testid="ns-connections-list" className="mt-4 space-y-5">
              {BRAIN_CONNECTION_TYPE_ORDER.map((type) => {
                const connections = BRAIN_CONNECTIONS.filter((connection) => connection.type === type);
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
                              <span className="inline-flex min-w-0 items-center gap-2">
                                <span aria-hidden="true" className="font-mono text-xs text-jade-text">
                                  {arrowFor(connection)}
                                </span>
                                <span className="font-medium text-ink">{connection.label}</span>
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
                <ul data-testid="ns-region-list" className="mt-2 space-y-1">
                  {filteredRegions.map((candidate) => {
                    const selected = candidate.id === selectedRegionId;
                    return (
                      <li key={candidate.id}>
                        <button
                          type="button"
                          data-testid={`ns-region-option-${candidate.id}`}
                          aria-pressed={selected}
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
                              {BRAIN_REGION_GROUP_LABELS[candidate.group]} · {candidate.bilateral ? 'bilateral' : 'midline'}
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
                </div>
                <h3 data-testid="ns-region-name" className="mt-2 font-display text-3xl leading-none text-ink">
                  {region.name}
                </h3>
              </div>
              <div className="space-y-4 px-4 py-4 text-sm">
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
                  {regionConnections.length === 0 ? (
                    <p className="mt-1.5 text-xs text-muted">No curated connection reaches this region.</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {regionConnections.map((connection) => {
                        const active = connection.id === selectedConnectionId;
                        return (
                          <li key={connection.id}>
                            <button
                              type="button"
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
                              <span className="text-[10.5px] text-muted">{BRAIN_CONNECTION_TYPE_META[connection.type].label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    Solid = anatomical, dashed = simplified educational pathway, dotted = functional
                    association (not drawn as an anatomical edge).
                  </p>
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
                  'Each region is represented by one or two axis-aligned ellipsoids (with optional rotation) whose centres and radii are display parameters chosen to make the schematic readable. Left and right hemispheres are drawn separately for bilateral regions; midline structures are drawn once. Positions are not stereotaxic coordinates and shapes are not anatomically precise.',
                  'Cortical lobes are rendered semi-transparent so that deeper structures remain visible. This is a viewing aid, not an anatomical cutaway through a real brain.',
                  'Region descriptions, connection descriptions, and guided paths were written from standard neuroscience textbooks and the primary literature listed in the reference registry. Reference metadata and DOIs were checked against publisher and DOI records. Descriptions emphasise broad associations, distributed networks, and the limits of simple localisation.',
                  'NEUROSCAPE uses the same Three.js and React Three Fiber infrastructure as the neuron preview in NEUROGENESIS. The 3D viewer is loaded lazily, renders only on demand, disposes its geometry on unmount or when highlighted edges change, and has no continuous animation. A non-3D region navigator provides full access to every region, connection, and guided path.',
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

              <h3 className="label-mono mt-7 text-muted">Limitations of this explorer</h3>
              <ul className="mt-3 space-y-2.5">
                {[
                  'Ten regions is a small fraction of the brain. Brainstem nuclei, individual thalamic nuclei, striatal subregions, cortical areas, and white-matter tracts are collapsed or omitted.',
                  'Functional associations are broad summaries. They do not imply that a region is solely responsible for a function, and they do not replace the primary literature.',
                  'The 3D shapes are schematic ellipsoids with no claim of anatomical precision. Use a validated atlas for stereotaxic or morphological questions.',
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
