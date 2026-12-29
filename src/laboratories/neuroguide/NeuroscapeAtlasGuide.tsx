import { useMemo, useState } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import {
  BRAIN_CONNECTION_TYPE_META,
  BRAIN_CONNECTIONS,
  BRAIN_REGIONS,
  BRAIN_REGION_GROUP_LABELS,
  BRAIN_SCHEMATIC_NOTE,
  connectionsForRegion,
  type BrainConnection,
  type BrainConnectionType,
  type BrainRegion,
  type BrainRegionId,
} from '@/research/brainAnatomy';
import { GuideReferenceList } from './GuideReferenceList';

interface NeuroscapeAtlasGuideProps {
  readonly selectedRegionId: BrainRegionId | null;
  readonly selectedConnectionId: string | null;
  readonly onSelectRegion: (id: BrainRegionId) => void;
  readonly onSelectConnection: (id: string) => void;
}

const TYPE_TONES: Record<BrainConnectionType, BadgeTone> = {
  anatomical: 'positive',
  'educational-pathway': 'warning',
  'functional-association': 'info',
};

function regionName(id: BrainRegionId): string {
  return BRAIN_REGIONS.find((region) => region.id === id)?.name ?? id;
}

function regionReferences(regionId: BrainRegionId): string[] {
  const ids = new Set<string>();
  for (const region of BRAIN_REGIONS) {
    if (region.id === regionId) for (const id of region.references) ids.add(id);
  }
  for (const connection of connectionsForRegion(regionId)) {
    for (const id of connection.references) ids.add(id);
  }
  return [...ids];
}

/**
 * NEUROGUIDE explanations for NEUROSCAPE. Every description, group, type,
 * function, caveat, and reference comes directly from the brain anatomy
 * registry that also drives the NEUROSCAPE explorer. No connection or region
 * is invented here.
 */
export function NeuroscapeAtlasGuide({
  selectedRegionId,
  selectedConnectionId,
  onSelectRegion,
  onSelectConnection,
}: NeuroscapeAtlasGuideProps) {
  const [query, setQuery] = useState('');

  const normalized = query.trim().toLowerCase();
  const regions = useMemo(() => {
    if (!normalized) return BRAIN_REGIONS;
    return BRAIN_REGIONS.filter((region) =>
      [
        region.name,
        region.shortLabel,
        BRAIN_REGION_GROUP_LABELS[region.group],
        region.location,
        ...region.functions,
        ...region.nuance,
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalized),
    );
  }, [normalized]);

  const connections = useMemo(() => {
    if (!normalized) return BRAIN_CONNECTIONS;
    return BRAIN_CONNECTIONS.filter((connection) =>
      [
        connection.label,
        connection.description,
        BRAIN_CONNECTION_TYPE_META[connection.type].label,
        regionName(connection.from),
        regionName(connection.to),
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalized),
    );
  }, [normalized]);

  const region: BrainRegion | null = selectedRegionId
    ? BRAIN_REGIONS.find((item) => item.id === selectedRegionId) ?? null
    : null;
  const connection: BrainConnection | null = selectedConnectionId
    ? BRAIN_CONNECTIONS.find((item) => item.id === selectedConnectionId) ?? null
    : null;

  return (
    <div className="space-y-6" data-testid="neuroscape-guide">
      <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
        <p className="label-mono text-orange-text">NEUROSCAPE · anatomical registry explanations</p>
        <p className="mt-2 max-w-[84ch] text-sm leading-relaxed text-ink-soft">{BRAIN_SCHEMATIC_NOTE}</p>
        <p className="mt-2 max-w-[84ch] text-sm leading-relaxed text-ink-soft">
          Every entry below is read from the same curated registry that drives NEUROSCAPE: {BRAIN_REGIONS.length} brain
          regions and {BRAIN_CONNECTIONS.length} connections. NEUROSCAPE is an anatomy and connectivity explorer, not a
          registered computational model, so it has no simulation parameters, numerical solver, or model equations.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(BRAIN_CONNECTION_TYPE_META) as BrainConnectionType[]).map((type) => (
            <span key={type} className="inline-flex flex-wrap items-center gap-2 text-xs text-muted">
              <Badge tone={TYPE_TONES[type]}>{BRAIN_CONNECTION_TYPE_META[type].label}</Badge>
              {BRAIN_CONNECTION_TYPE_META[type].legendLine}
            </span>
          ))}
        </div>
      </div>

      {connection ? (
        <section aria-labelledby="guide-connection-heading" data-testid="connection-detail" className="rounded-sm border border-line bg-raised">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 id="guide-connection-heading" className="font-display text-2xl leading-tight text-ink">
              {connection.label}
            </h2>
            <Badge tone={TYPE_TONES[connection.type]}>{BRAIN_CONNECTION_TYPE_META[connection.type].label}</Badge>
          </div>
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="label-mono text-muted">Direction</dt>
                <dd className="mt-0.5 text-ink-soft">
                  {connection.directed
                    ? `${regionName(connection.from)} → ${regionName(connection.to)} (directed)`
                    : `${regionName(connection.from)} ↔ ${regionName(connection.to)} (reciprocal / shown without arrow)`}
                </dd>
              </div>
              <div>
                <dt className="label-mono text-muted">Connection ID</dt>
                <dd className="mt-0.5 break-words font-mono text-xs text-ink-soft">{connection.id}</dd>
              </div>
            </dl>
            <div>
              <h3 className="label-mono text-muted">What this connection represents</h3>
              <p className="mt-1.5 max-w-[84ch] text-sm leading-relaxed text-ink-soft">{connection.description}</p>
            </div>
            <div className="rounded-sm border border-line bg-paper px-3.5 py-3">
              <p className="text-sm leading-relaxed text-ink-soft">
                <span className="font-medium text-ink">Connection type · {BRAIN_CONNECTION_TYPE_META[connection.type].label}.</span>{' '}
                {BRAIN_CONNECTION_TYPE_META[connection.type].description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="label-mono text-muted">Endpoint regions</span>
              <button
                type="button"
                onClick={() => onSelectRegion(connection.from)}
                className="link-editorial rounded-sm text-sm text-jade-text"
              >
                {regionName(connection.from)}
              </button>
              <button
                type="button"
                onClick={() => onSelectRegion(connection.to)}
                className="link-editorial rounded-sm text-sm text-jade-text"
              >
                {regionName(connection.to)}
              </button>
            </div>
            <div>
              <h3 className="label-mono text-muted">Verified references</h3>
              <GuideReferenceList referenceIds={connection.references} compact />
            </div>
          </div>
        </section>
      ) : null}

      {region ? (
        <section aria-labelledby="guide-region-heading" data-testid="region-detail" className="rounded-sm border border-line bg-raised">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 id="guide-region-heading" className="font-display text-2xl leading-tight text-ink">
              {region.name}
            </h2>
            <Badge tone="info">{BRAIN_REGION_GROUP_LABELS[region.group]}</Badge>
          </div>
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="label-mono text-muted">Registry ID</dt>
                <dd className="mt-0.5 font-mono text-xs text-ink-soft">{region.id}</dd>
              </div>
              <div>
                <dt className="label-mono text-muted">Schematic representation</dt>
                <dd className="mt-0.5 text-ink-soft">
                  {region.bilateral ? 'Bilateral representation' : 'Midline representation'} · {region.shapes.length} ellipsoid{region.shapes.length === 1 ? '' : 's'} · display geometry only
                </dd>
              </div>
            </dl>
            <div>
              <h3 className="label-mono text-muted">Anatomical location</h3>
              <p className="mt-1.5 max-w-[84ch] text-sm leading-relaxed text-ink-soft">{region.location}</p>
            </div>
            <div>
              <h3 className="label-mono text-muted">Broad functional associations</h3>
              <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
                {region.functions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="label-mono text-muted">Anatomical nuance and limits of this explanation</h3>
              <ul className="mt-1.5 space-y-2">
                {region.nuance.map((item) => (
                  <li key={item} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="label-mono text-muted">Connections involving this region ({connectionsForRegion(region.id).length})</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {connectionsForRegion(region.id).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectConnection(item.id)}
                      className="rounded-sm border border-line bg-paper px-2.5 py-1.5 text-left text-xs text-ink-soft hover:border-line-strong hover:text-ink"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="label-mono text-muted">Verified references</h3>
              <GuideReferenceList referenceIds={regionReferences(region.id)} compact />
            </div>
          </div>
        </section>
      ) : null}

      {!region && !connection ? (
        <p className="rounded-sm border border-line bg-raised px-4 py-3 text-sm leading-relaxed text-ink-soft">
          Select a region or connection below to read its grounded explanation. Region explanations include location,
          broad functions, nuance, incident connections, and verified references; connection explanations include the
          connection type definition, endpoints, direction, description, and references.
        </p>
      ) : null}

      <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
        <label htmlFor="atlas-guide-search" className="label-mono block text-muted">
          Search regions and connections
        </label>
        <input
          id="atlas-guide-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="For example: hippocampus, thalamus, visual stream, functional association…"
          className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="atlas-regions-heading" className="min-w-0 rounded-sm border border-line bg-raised">
          <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-3">
            <h2 id="atlas-regions-heading" className="font-display text-2xl leading-tight text-ink">
              Regions
            </h2>
            <span className="font-mono text-[11px] text-muted">{regions.length} / {BRAIN_REGIONS.length}</span>
          </div>
          {regions.length === 0 ? (
            <p className="px-4 py-4 text-sm text-muted">No regions match this search.</p>
          ) : (
            <ul className="divide-y divide-line">
              {regions.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectRegion(item.id)}
                    aria-pressed={selectedRegionId === item.id}
                    className={`block w-full px-4 py-3 text-left transition-colors hover:bg-deep ${
                      selectedRegionId === item.id ? 'bg-jade-wash' : ''
                    }`}
                  >
                    <span className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-display text-xl leading-tight text-ink">{item.name}</span>
                      <span className="label-mono text-[10px] text-muted">{BRAIN_REGION_GROUP_LABELS[item.group]}</span>
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-ink-soft">
                      {item.functions[0]}
                    </span>
                    <span className="mt-1 block font-mono text-[10px] text-muted">
                      {connectionsForRegion(item.id).length} connections · {item.references.length} references
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="atlas-connections-heading" className="min-w-0 rounded-sm border border-line bg-raised">
          <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-3">
            <h2 id="atlas-connections-heading" className="font-display text-2xl leading-tight text-ink">
              Connections
            </h2>
            <span className="font-mono text-[11px] text-muted">{connections.length} / {BRAIN_CONNECTIONS.length}</span>
          </div>
          {connections.length === 0 ? (
            <p className="px-4 py-4 text-sm text-muted">No connections match this search.</p>
          ) : (
            <ul className="divide-y divide-line">
              {connections.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectConnection(item.id)}
                    aria-pressed={selectedConnectionId === item.id}
                    className={`block w-full px-4 py-3 text-left transition-colors hover:bg-deep ${
                      selectedConnectionId === item.id ? 'bg-jade-wash' : ''
                    }`}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-ink">{item.label}</span>
                      <Badge tone={TYPE_TONES[item.type]}>{BRAIN_CONNECTION_TYPE_META[item.type].label}</Badge>
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-ink-soft">{item.description}</span>
                    <span className="mt-1 block font-mono text-[10px] text-muted">
                      {item.id} · {item.directed ? 'directed' : 'reciprocal'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
