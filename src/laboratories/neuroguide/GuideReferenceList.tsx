import { getReference } from '@/research/referenceRegistry';
import type { ReferenceKind } from '@/engine/core';

export const REFERENCE_KIND_LABELS: Readonly<Record<ReferenceKind, string>> = {
  'journal-article': 'Research literature · journal article',
  book: 'Book / reference text',
  'book-chapter': 'Book chapter / reference text',
  preprint: 'Research literature · preprint',
  report: 'Research / technical report',
  software: 'Software resource',
  web: 'Web resource',
};

export function referenceKindLabel(kind: string): string {
  return REFERENCE_KIND_LABELS[kind as ReferenceKind] ?? 'Reference';
}

/**
 * Displays verified references from the repository reference registry.
 * Unknown IDs are never shown as verified sources; they are listed as
 * unresolved so a broken link is visible instead of hidden.
 */
export function GuideReferenceList({
  referenceIds,
  emptyMessage = 'No verified references are attached to this entry.',
  compact = false,
}: {
  readonly referenceIds: readonly string[];
  readonly emptyMessage?: string;
  readonly compact?: boolean;
}) {
  const resolved = [];
  const missing: string[] = [];
  for (const id of referenceIds) {
    const reference = getReference(id);
    if (reference) resolved.push(reference);
    else missing.push(id);
  }

  if (resolved.length === 0 && missing.length === 0) {
    return <p className="mt-2 text-sm leading-relaxed text-muted">{emptyMessage}</p>;
  }

  return (
    <div className="mt-3">
      {resolved.length > 0 ? (
        <ol className={compact ? 'space-y-2.5' : 'space-y-4'} data-testid="guide-references">
          {resolved.map((reference, index) => {
            const url = reference.doi ? `https://doi.org/${reference.doi}` : reference.url ?? null;
            return (
              <li
                key={reference.id}
                data-reference-id={reference.id}
                className="grid grid-cols-[1.75rem_1fr] gap-x-1 text-sm leading-relaxed text-ink-soft"
              >
                <span className="label-mono pt-1 text-muted" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span>{reference.authors.join(', ')}</span> ({reference.year}). <span className="italic">{reference.title}</span>. {reference.source}.
                  {reference.volume ? ` ${reference.volume}${reference.issue ? `(${reference.issue})` : ''}${reference.pages ? `, ${reference.pages}` : ''}.` : ''}
                  {reference.edition ? ` ${reference.edition} ed.` : ''}{' '}
                  <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                    {referenceKindLabel(reference.kind)}
                  </span>
                  {url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="link-editorial mt-0.5 inline-block font-mono text-xs text-jade-text"
                    >
                      {reference.doi ? `doi:${reference.doi}` : url}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : (
                    <span className="mt-0.5 block text-[11px] text-muted">No DOI or URL recorded in the reference registry.</span>
                  )}
                  {reference.note ? (
                    <span className="mt-1 block text-xs leading-relaxed text-muted">{reference.note}</span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
      {missing.length > 0 ? (
        <p className="mt-2 text-xs leading-relaxed text-warning">
          Unresolved reference IDs (not displayed as verified sources): {missing.join(', ')}.
        </p>
      ) : null}
    </div>
  );
}
