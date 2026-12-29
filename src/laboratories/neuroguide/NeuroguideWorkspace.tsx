import { useMemo } from 'react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import type { SimulationParameterSpec } from '@/engine/core';
import { BRAIN_CONNECTIONS, BRAIN_REGIONS, type BrainRegionId } from '@/research/brainAnatomy';
import { listReferences } from '@/research/referenceRegistry';
import { cn } from '@/utils/cn';
import { GuideReferenceList, referenceKindLabel } from './GuideReferenceList';
import { NeuroscapeAtlasGuide } from './NeuroscapeAtlasGuide';
import { LAB_GUIDES, getLabGuide } from '@/neuroguide/labGuides';
import {
  guidesForLaboratory,
  listModelGuides,
  searchModelGuides,
  type ModelGuide,
} from '@/neuroguide/modelGuides';

type GuideSection = 'models' | 'labs' | 'atlas' | 'references';

function displayValue(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => displayValue(item)).join(', ')}]`;
  if (typeof value === 'number') {
    const rounded = Math.round(value * 1e6) / 1e6;
    return String(Object.is(rounded, -0) ? 0 : rounded);
  }
  if (typeof value === 'string' || typeof value === 'boolean') return String(value);
  if (value === null || value === undefined) return '—';
  return JSON.stringify(value);
}

function rangeText(spec: SimulationParameterSpec): string {
  if (spec.options && spec.options.length > 0) return `Options: ${spec.options.join(', ')}`;
  const hasMin = typeof spec.min === 'number';
  const hasMax = typeof spec.max === 'number';
  if (hasMin && hasMax) return `${spec.min} to ${spec.max}${spec.unit ? ` ${spec.unit}` : ''}`;
  if (hasMin) return `≥ ${spec.min}${spec.unit ? ` ${spec.unit}` : ''}`;
  if (hasMax) return `≤ ${spec.max}${spec.unit ? ` ${spec.unit}` : ''}`;
  return 'Checked by the model validator; no numeric range declared in the schema';
}

function anchorButtonClass(selected: boolean): string {
  return cn(
    'block w-full rounded-sm border px-3 py-2.5 text-left transition-colors',
    selected ? 'border-jade bg-jade-wash' : 'border-line bg-paper hover:border-line-strong',
  );
}

/* ------------------------------------------------------------------- models */

function ModelGuideDetail({ guide, onOpenLab }: { readonly guide: ModelGuide; readonly onOpenLab: (labId: string) => void }) {
  return (
    <article data-testid="neuroguide-model-detail" data-model-id={guide.modelId} className="min-w-0 space-y-6">
      <div className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info">{guide.laboratoryName}</Badge>
          <Badge tone="neutral">Model v{guide.modelVersion}</Badge>
          <Badge tone="neutral">Registered model</Badge>
        </div>
        <h2 className="mt-3 font-display text-[clamp(2rem,4vw,2.75rem)] leading-[1.03] text-ink">
          {guide.modelName}
        </h2>
        <p className="mt-1 break-words font-mono text-xs text-muted">{guide.modelId} · v{guide.modelVersion}</p>
        <p className="mt-3 max-w-[76ch] text-[0.9375rem] leading-relaxed text-ink-soft">{guide.description}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <Link to={`/labs/${guide.laboratoryId}`} className="link-editorial inline-flex items-center gap-1.5 text-jade-text">
            Open {guide.laboratoryName} workspace
            <Icon name="arrow-up-right" className="h-3.5 w-3.5" />
          </Link>
          <button type="button" onClick={() => onOpenLab(guide.laboratoryId)} className="link-editorial text-jade-text">
            Laboratory concepts for {guide.laboratoryName}
          </button>
          <Link to="/labs/discovery" className="link-editorial text-jade-text">
            Run this model in DISCOVERY
          </Link>
        </div>
      </div>

      <section aria-labelledby="guide-concept-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
        <h2 id="guide-concept-heading" className="label-mono text-orange-text">01 · Concept</h2>
        <h3 className="mt-2 font-display text-2xl leading-tight text-ink">What the model represents</h3>
        <p className="mt-2 max-w-[84ch] text-sm leading-relaxed text-ink-soft">{guide.concept}</p>
        <h3 className="mt-4 font-display text-xl leading-tight text-ink">Biological or computational meaning</h3>
        <p className="mt-1.5 max-w-[84ch] text-sm leading-relaxed text-ink-soft">{guide.biologicalMeaning}</p>
      </section>

      <section aria-labelledby="guide-equations-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
        <h2 id="guide-equations-heading" className="label-mono text-orange-text">02 · Mathematical formulation &amp; variables</h2>
        <div tabIndex={0} role="region" aria-label="Scrollable equations" className="mt-3 space-y-1.5 overflow-x-auto rounded-sm border border-line bg-paper px-4 py-3.5 font-mono text-[12.5px] leading-relaxed text-ink">
          {guide.equations.map((equation) => (
            <p key={equation} className="min-w-0 whitespace-pre-wrap break-words">{equation}</p>
          ))}
        </div>
        <h3 className="label-mono mt-4 text-muted">Variables &amp; units</h3>
        <div tabIndex={0} role="region" aria-label="Scrollable variables and units table" className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[460px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line-strong">
                <th scope="col" className="label-mono py-2 pr-4 text-muted">Symbol</th>
                <th scope="col" className="label-mono py-2 pr-4 text-muted">Meaning</th>
                <th scope="col" className="label-mono py-2 text-muted">Unit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {guide.variables.map((variable) => (
                <tr key={`${variable.symbol}-${variable.meaning}`}>
                  <th scope="row" className="whitespace-nowrap py-2 pr-4 align-top font-mono text-xs font-medium text-jade-text">{variable.symbol}</th>
                  <td className="py-2 pr-4 align-top leading-relaxed text-ink-soft">{variable.meaning}</td>
                  <td className="whitespace-nowrap py-2 align-top font-mono text-xs text-muted">{variable.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="guide-assumptions-heading" className="min-w-0 rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
          <h2 id="guide-assumptions-heading" className="label-mono text-orange-text">03 · Model assumptions</h2>
          <ul className="mt-3 space-y-2.5">
            {guide.assumptions.map((assumption) => (
              <li key={assumption} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {assumption}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="guide-numerical-heading" className="min-w-0 rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
          <h2 id="guide-numerical-heading" className="label-mono text-orange-text">04 · Numerical method</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">{guide.numericalMethod}</p>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            The engine implements this method. DISCOVERY calls the existing runner without changing the equations or numerical conventions.
          </p>
        </section>
      </div>

      <section aria-labelledby="guide-outputs-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
        <h2 id="guide-outputs-heading" className="label-mono text-orange-text">05 · Outputs and how to read them</h2>
        <div className="mt-3 grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="label-mono text-muted">Outputs produced</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
              {guide.outputs.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="label-mono text-muted">Grounded interpretation of actual results</h3>
            <ul className="mt-2 space-y-2">
              {guide.outputInterpretation.map((item) => (
                <li key={item} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              After a run, DISCOVERY and saved reports apply these model-specific rules to the actual stored values; they never infer results that are not present in the data.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="guide-parameters-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
        <h2 id="guide-parameters-heading" className="label-mono text-orange-text">06 · Configurable parameters</h2>
        <p className="mt-2 max-w-[84ch] text-sm leading-relaxed text-ink-soft">
          Every row matches an entry in the actual {guide.modelId} v{guide.modelVersion} parameter schema. Defaults and ranges are read from the model; direction notes describe behaviour inside this simplified model and are not universal biological laws.
        </p>
        <div className="mt-4 space-y-4" data-testid="neuroguide-parameter-list">
          {guide.parameters.map((spec) => {
            const note = guide.parameterNotes[spec.key];
            return (
              <div key={spec.key} data-parameter-key={spec.key} className="rounded-sm border border-line bg-paper px-3.5 py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h3 className="font-display text-xl leading-tight text-ink">{spec.label}</h3>
                  <code className="font-mono text-[11px] text-jade-text">{spec.key}</code>
                </div>
                <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="label-mono text-[10px] text-muted">Unit</dt>
                    <dd className="mt-0.5 text-ink-soft">{spec.unit || 'Dimensionless / none declared'}</dd>
                  </div>
                  <div>
                    <dt className="label-mono text-[10px] text-muted">Default value</dt>
                    <dd className="mt-0.5 break-words font-mono text-ink-soft">{displayValue(spec.defaultValue)}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="label-mono text-[10px] text-muted">Valid range / options in schema</dt>
                    <dd className="mt-0.5 break-words font-mono text-ink-soft">{rangeText(spec)}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{spec.description}</p>
                {note ? (
                  <dl className="mt-3 grid gap-3 border-t border-line pt-3 text-sm leading-relaxed lg:grid-cols-2">
                    <div>
                      <dt className="label-mono text-[10px] text-muted">Scientific meaning</dt>
                      <dd className="mt-0.5 text-ink-soft">{note.meaning}</dd>
                    </div>
                    <div>
                      <dt className="label-mono text-[10px] text-muted">Caveats &amp; conditionality</dt>
                      <dd className="mt-0.5 text-ink-soft">{note.caveat}</dd>
                    </div>
                    <div>
                      <dt className="label-mono text-[10px] text-muted">Increasing the value generally</dt>
                      <dd className="mt-0.5 text-ink-soft">{note.increase}</dd>
                    </div>
                    <div>
                      <dt className="label-mono text-[10px] text-muted">Decreasing the value generally</dt>
                      <dd className="mt-0.5 text-ink-soft">{note.decrease}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-3 border-t border-line pt-2 text-xs text-warning">
                    No curated interpretation note exists for this schema key yet. The schema description above is shown without extrapolation.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="guide-limitations-heading" className="min-w-0 rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
          <h2 id="guide-limitations-heading" className="label-mono text-orange-text">07 · Limitations · what the model does not represent</h2>
          <ul className="mt-3 space-y-2.5">
            {guide.limitations.map((limitation) => (
              <li key={limitation} className="border-l-2 border-orange/60 pl-3 text-sm leading-relaxed text-ink-soft">
                {limitation}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Limitations come from the registered model metadata. This model is a simplified computational representation and does not accurately reproduce the complete biological system it is inspired by.
          </p>
        </section>

        <section aria-labelledby="guide-references-heading" className="min-w-0 rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
          <h2 id="guide-references-heading" className="label-mono text-orange-text">08 · Scientific references</h2>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Reference IDs attached to the registered model metadata, resolved against the verified repository reference registry. Missing bibliographic fields are never invented.
          </p>
          <GuideReferenceList referenceIds={guide.references} compact />
          <p className="mt-4 font-mono text-[11px] text-muted">Model note: {guide.docPath}</p>
        </section>
      </div>
    </article>
  );
}

/* --------------------------------------------------------------- workspace */

export function NeuroguideWorkspace() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [modelQuery, setModelQuery] = useState('');
  const [labQuery, setLabQuery] = useState('');
  const [referenceQuery, setReferenceQuery] = useState('');

  const sectionParam = searchParams.get('section');
  const modelParam = searchParams.get('model');
  const labParam = searchParams.get('lab');
  const regionParam = searchParams.get('region');
  const connectionParam = searchParams.get('connection');

  const section: GuideSection =
    sectionParam === 'labs' || sectionParam === 'atlas' || sectionParam === 'references'
      ? sectionParam
      : sectionParam === 'models'
        ? 'models'
        : modelParam
          ? 'models'
          : labParam
            ? 'labs'
            : regionParam || connectionParam
              ? 'atlas'
              : 'models';

  const allGuides = listModelGuides();
  const selectedGuide = (modelParam ? allGuides.find((guide) => guide.modelId === modelParam) : undefined) ?? allGuides[0]!;
  const selectedLab = (labParam ? getLabGuide(labParam) : undefined) ?? LAB_GUIDES[0]!;
  const selectedRegionId: BrainRegionId | null =
    regionParam && BRAIN_REGIONS.some((region) => region.id === regionParam) ? (regionParam as BrainRegionId) : null;
  const selectedConnectionId: string | null =
    connectionParam && BRAIN_CONNECTIONS.some((connection) => connection.id === connectionParam) ? connectionParam : null;

  const filteredGuides = searchModelGuides(modelQuery);
  const filteredLabs = LAB_GUIDES.filter((lab) =>
    `${lab.labName} ${lab.overview} ${lab.questions.map((item) => `${item.question} ${item.answer}`).join(' ')}`
      .toLowerCase()
      .includes(labQuery.trim().toLowerCase()),
  );

  const setSection = (next: GuideSection) => {
    const params = new URLSearchParams();
    params.set('section', next);
    if (next === 'models') params.set('model', selectedGuide.modelId);
    if (next === 'labs') params.set('lab', selectedLab.labId);
    if (next === 'atlas' && selectedRegionId) params.set('region', selectedRegionId);
    if (next === 'atlas' && selectedConnectionId) params.set('connection', selectedConnectionId);
    setSearchParams(params);
  };

  const selectModel = (id: string) => setSearchParams({ section: 'models', model: id });
  const selectLab = (id: string) => setSearchParams({ section: 'labs', lab: id });
  const selectRegion = (id: BrainRegionId) => setSearchParams({ section: 'atlas', region: id });
  const selectConnection = (id: string) => setSearchParams({ section: 'atlas', connection: id });

  const allReferences = listReferences();
  const filteredReferences = allReferences.filter((reference) =>
    `${reference.authors.join(' ')} ${reference.year} ${reference.title} ${reference.source} ${reference.doi ?? ''} ${reference.url ?? ''} ${reference.note ?? ''}`
      .toLowerCase()
      .includes(referenceQuery.trim().toLowerCase()),
  );
  const researchReferences = filteredReferences.filter((reference) =>
    reference.kind === 'journal-article' || reference.kind === 'preprint' || reference.kind === 'report',
  );
  const bookReferences = filteredReferences.filter((reference) => reference.kind === 'book' || reference.kind === 'book-chapter');
  const otherReferences = filteredReferences.filter((reference) => reference.kind === 'software' || reference.kind === 'web');

  const relatedGuides = guidesForLaboratory(selectedLab.labId);
  const labReferenceIds = useMemo(() => {
    if (selectedLab.labId === 'neuroscape') {
      const ids = new Set<string>();
      for (const region of BRAIN_REGIONS) for (const id of region.references) ids.add(id);
      for (const connection of BRAIN_CONNECTIONS) for (const id of connection.references) ids.add(id);
      return [...ids];
    }
    const ids = new Set<string>();
    for (const guide of relatedGuides) for (const id of guide.references) ids.add(id);
    return [...ids];
  }, [selectedLab.labId, relatedGuides]);

  const tab = (id: GuideSection, label: string, extra: string) => (
    <button
      key={id}
      type="button"
      aria-pressed={section === id}
      onClick={() => setSection(id)}
      data-testid={`neuroguide-tab-${id}`}
      className={cn(
        'inline-flex min-h-10 items-center gap-2 rounded-sm border px-3.5 text-sm font-medium transition-colors',
        section === id
          ? 'border-ink bg-ink text-paper'
          : 'border-line bg-raised text-ink-soft hover:border-line-strong hover:text-ink',
      )}
    >
      {label}
      <span className={cn('font-mono text-[10px]', section === id ? 'text-paper/80' : 'text-muted')}>{extra}</span>
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:py-10" data-testid="neuroguide-workspace">
      <header className="border-b border-line pb-6">
        <p className="label-mono text-orange-text">NEUROVERSE · NEUROGUIDE · M5 · Scientific explanation &amp; reference</p>
        <div className="mt-3 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[54rem]">
            <h1 className="font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-ink">
              Scientific Companion
            </h1>
            <p className="mt-3 max-w-[72ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              A grounded explanation environment connecting the ten registered models and ten laboratories to the concepts behind them. Read model-specific equations, variables, assumptions, parameter interpretations, numerical methods, outputs, limitations, and verified references. NEUROSCAPE region and connection explanations come from its actual anatomy registry. Everything here is deterministic, local, and curated; there is no chatbot, AI service, network call, or API key.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2.5 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive" dot>Available · M5</Badge>
              <Badge tone="neutral">10 model guides</Badge>
              <Badge tone="neutral">10 laboratory guides</Badge>
              <Badge tone="neutral">{allReferences.length} verified references</Badge>
            </div>
            <p className="max-w-[40ch] text-xs leading-relaxed text-muted lg:text-right">
              Established scientific concepts are kept distinct from the assumptions of each implemented model. Explanations never replace the primary literature and never provide medical or diagnostic guidance.
            </p>
          </div>
        </div>

        <nav aria-label="NEUROGUIDE sections" className="mt-6 flex flex-wrap items-center gap-2">
          {tab('models', 'Model guides', '10')}
          {tab('labs', 'Laboratory concepts', '10')}
          {tab('atlas', 'NEUROSCAPE atlas', `${BRAIN_REGIONS.length + BRAIN_CONNECTIONS.length}`)}
          {tab('references', 'References', String(allReferences.length))}
        </nav>
      </header>

      <div className="mt-6">
        {section === 'models' ? (
          <div className="grid gap-8 lg:grid-cols-12">
            <aside className="min-w-0 lg:col-span-4 xl:col-span-3" aria-label="Model guide index">
              <div className="rounded-sm border border-line bg-raised px-4 py-4">
                <label htmlFor="neuroguide-model-search" className="label-mono block text-muted">
                  Search model guides
                </label>
                <input
                  id="neuroguide-model-search"
                  type="search"
                  value={modelQuery}
                  onChange={(event) => setModelQuery(event.target.value)}
                  placeholder="Model, parameter, concept…"
                  className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
                />
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  {filteredGuides.length} of {allGuides.length} registered models
                </p>
                {filteredGuides.length === 0 ? (
                  <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                    No model guide matches this search. Clear the search to browse all ten registered models.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {filteredGuides.map((guide) => {
                      const selected = guide.modelId === selectedGuide.modelId;
                      return (
                        <li key={guide.modelId}>
                          <button
                            type="button"
                            aria-pressed={selected}
                            onClick={() => selectModel(guide.modelId)}
                            data-testid="neuroguide-model-item"
                            data-model-id={guide.modelId}
                            className={anchorButtonClass(selected)}
                          >
                            <span className="label-mono block text-[10px] text-muted">
                              {guide.laboratoryName} · v{guide.modelVersion}
                            </span>
                            <span className="mt-0.5 block font-display text-xl leading-tight text-ink">{guide.modelName}</span>
                            <span className="mt-0.5 block break-words font-mono text-[10px] text-muted">{guide.modelId}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <p className="mt-3 px-1 text-[11px] leading-relaxed text-muted">
                Need a specific region or connection?{' '}
                <button type="button" onClick={() => setSection('atlas')} className="link-editorial text-jade-text">
                  Open the NEUROSCAPE atlas guide
                </button>
                . For contextual questions from a lab, choose that lab in Laboratory concepts.
              </p>
            </aside>
            <div className="min-w-0 lg:col-span-8 xl:col-span-9">
              <ModelGuideDetail guide={selectedGuide} onOpenLab={selectLab} />
            </div>
          </div>
        ) : null}

        {section === 'labs' ? (
          <div className="grid gap-8 lg:grid-cols-12">
            <aside className="min-w-0 lg:col-span-4 xl:col-span-3" aria-label="Laboratory guide index">
              <div className="rounded-sm border border-line bg-raised px-4 py-4">
                <label htmlFor="neuroguide-lab-search" className="label-mono block text-muted">
                  Search laboratory concepts
                </label>
                <input
                  id="neuroguide-lab-search"
                  type="search"
                  value={labQuery}
                  onChange={(event) => setLabQuery(event.target.value)}
                  placeholder="Question, concept, lab…"
                  className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
                />
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  {filteredLabs.length} of {LAB_GUIDES.length} laboratories · all ten covered
                </p>
                <ul className="mt-3 space-y-2">
                  {filteredLabs.map((lab) => {
                    const selected = lab.labId === selectedLab.labId;
                    return (
                      <li key={lab.labId}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => selectLab(lab.labId)}
                          data-testid="neuroguide-lab-item"
                          data-lab-id={lab.labId}
                          className={anchorButtonClass(selected)}
                        >
                          <span className="font-display text-xl leading-tight text-ink">{lab.labName}</span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                            {lab.questions.length} contextual questions
                            {lab.modelIds.length > 0 ? ` · ${lab.modelIds.length} model${lab.modelIds.length === 1 ? '' : 's'}` : ' · explorer/workflow'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {filteredLabs.length === 0 ? (
                  <p className="mt-3 text-sm leading-relaxed text-ink-soft">No laboratory guide matches this search.</p>
                ) : null}
              </div>
            </aside>

            <div className="min-w-0 lg:col-span-8 xl:col-span-9">
              <article data-testid="neuroguide-lab-detail" data-lab-id={selectedLab.labId} className="space-y-6">
                <div className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="info">Laboratory guide</Badge>
                    <Badge tone="neutral">{selectedLab.labId}</Badge>
                    {selectedLab.labId === 'neuroscape' ? <Badge tone="warning">Explorer · not a simulation model</Badge> : null}
                  </div>
                  <h2 className="mt-3 font-display text-[clamp(2rem,4vw,2.75rem)] leading-[1.03] text-ink">
                    {selectedLab.labName}
                  </h2>
                  <p className="mt-3 max-w-[78ch] text-[0.9375rem] leading-relaxed text-ink-soft">{selectedLab.overview}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <Link to={`/labs/${selectedLab.labId}`} className="link-editorial inline-flex items-center gap-1.5 text-jade-text">
                      Open {selectedLab.labName} workspace
                      <Icon name="arrow-up-right" className="h-3.5 w-3.5" />
                    </Link>
                    {selectedLab.labId === 'neuroscape' ? (
                      <button type="button" onClick={() => setSection('atlas')} className="link-editorial text-jade-text">
                        Browse region &amp; connection explanations
                      </button>
                    ) : null}
                    {selectedLab.labId === 'discovery' ? (
                      <Link to="/labs/discovery" className="link-editorial text-jade-text">Open Experiment Studio</Link>
                    ) : null}
                    {selectedLab.labId === 'neuroguide' ? (
                      <button type="button" onClick={() => setSection('references')} className="link-editorial text-jade-text">
                        Browse all verified references
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-3 font-mono text-[11px] text-muted">
                    Documentation: {selectedLab.docPaths.join(' · ')}
                  </p>
                </div>

                <section aria-labelledby="lab-questions-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
                  <h2 id="lab-questions-heading" className="label-mono text-orange-text">Contextual questions &amp; explanations</h2>
                  <div className="mt-4 space-y-5">
                    {selectedLab.questions.map((item, index) => (
                      <div key={item.id} className="border-b border-line pb-5 last:border-b-0 last:pb-0">
                        <h3 className="font-display text-xl leading-snug text-ink">
                          <span className="mr-2 font-mono text-xs text-orange-text">{String(index + 1).padStart(2, '0')}</span>
                          {item.question}
                        </h3>
                        <p className="mt-2 max-w-[84ch] text-sm leading-relaxed text-ink-soft">{item.answer}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {relatedGuides.length > 0 ? (
                  <section aria-labelledby="lab-models-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
                    <h2 id="lab-models-heading" className="label-mono text-orange-text">Registered models in this laboratory</h2>
                    <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                      {relatedGuides.map((guide) => (
                        <li key={guide.modelId}>
                          <button
                            type="button"
                            onClick={() => selectModel(guide.modelId)}
                            className="block h-full w-full rounded-sm border border-line bg-paper px-3.5 py-3 text-left transition-colors hover:border-line-strong"
                          >
                            <span className="label-mono block text-[10px] text-muted">Model v{guide.modelVersion}</span>
                            <span className="mt-0.5 block font-display text-xl leading-tight text-ink">{guide.modelName}</span>
                            <span className="mt-1 block break-words font-mono text-[10px] text-muted">{guide.modelId}</span>
                            <span className="mt-1.5 block text-xs leading-relaxed text-ink-soft">{guide.concept}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                <section aria-labelledby="lab-references-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
                  <h2 id="lab-references-heading" className="label-mono text-orange-text">Verified references for this laboratory</h2>
                  {selectedLab.labId === 'discovery' || selectedLab.labId === 'neuroguide' ? (
                    <p className="mt-2 max-w-[84ch] text-sm leading-relaxed text-ink-soft">
                      {selectedLab.labId === 'discovery'
                        ? 'DISCOVERY is a research workflow environment, not a scientific model. Each experiment report attaches the verified references of the executed model from the repository reference registry.'
                        : 'NEUROGUIDE is an explanation layer over the registered models. Its model guides cite the verified references from model metadata; the References tab lists every entry in the repository reference registry.'}
                    </p>
                  ) : (
                    <GuideReferenceList referenceIds={labReferenceIds} compact />
                  )}
                </section>
              </article>
            </div>
          </div>
        ) : null}

        {section === 'atlas' ? (
          <NeuroscapeAtlasGuide
            selectedRegionId={selectedRegionId}
            selectedConnectionId={selectedConnectionId}
            onSelectRegion={selectRegion}
            onSelectConnection={selectConnection}
          />
        ) : null}

        {section === 'references' ? (
          <div className="space-y-6" data-testid="neuroguide-references">
            <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
              <label htmlFor="neuroguide-reference-search" className="label-mono block text-muted">
                Search verified references
              </label>
              <input
                id="neuroguide-reference-search"
                type="search"
                value={referenceQuery}
                onChange={(event) => setReferenceQuery(event.target.value)}
                placeholder="Author, year, title, journal, DOI…"
                className="mt-1.5 h-10 w-full max-w-xl rounded-sm border border-line bg-paper px-3 text-sm text-ink"
              />
              <p className="mt-2 max-w-[84ch] text-xs leading-relaxed text-muted">
                {filteredReferences.length} of {allReferences.length} entries shown. Every entry is resolved from the repository reference registry and was checked against its publisher, PubMed, Crossref, or DOI record. Research literature (journal articles, preprints, reports) is listed separately from books and reference texts used for educational background; journal articles include primary studies and reviews, as indicated by their titles and notes. No missing bibliographic field is invented, and links appear only when a verified DOI or URL exists in the registry.
              </p>
            </div>

            {filteredReferences.length === 0 ? (
              <p className="rounded-sm border border-line bg-raised px-4 py-5 text-sm text-ink-soft">
                No reference matches this search. Clear the search to list all {allReferences.length} verified references.
              </p>
            ) : (
              <>
                {researchReferences.length > 0 ? (
                  <section aria-labelledby="refs-research-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
                    <h2 id="refs-research-heading" className="font-display text-2xl leading-tight text-ink">
                      Research literature
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {referenceKindLabel('journal-article')} · {referenceKindLabel('preprint')} · {referenceKindLabel('report')} · {researchReferences.length} entries
                    </p>
                    <GuideReferenceList referenceIds={researchReferences.map((reference) => reference.id)} compact />
                  </section>
                ) : null}
                {bookReferences.length > 0 ? (
                  <section aria-labelledby="refs-books-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
                    <h2 id="refs-books-heading" className="font-display text-2xl leading-tight text-ink">
                      Books &amp; reference texts
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {referenceKindLabel('book')} · {referenceKindLabel('book-chapter')} · educational and background sources · {bookReferences.length} entries
                    </p>
                    <GuideReferenceList referenceIds={bookReferences.map((reference) => reference.id)} compact />
                  </section>
                ) : null}
                {otherReferences.length > 0 ? (
                  <section aria-labelledby="refs-other-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
                    <h2 id="refs-other-heading" className="font-display text-2xl leading-tight text-ink">
                      Other verified resources
                    </h2>
                    <GuideReferenceList referenceIds={otherReferences.map((reference) => reference.id)} compact />
                  </section>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
