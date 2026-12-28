import { getReference } from '@/research';
import { cn } from '@/utils/cn';
import { formatReferenceCitation, referenceUrl } from '@/utils/citation';

interface ReferenceListProps {
  referenceIds: readonly string[];
  className?: string;
  emptyMessage?: string;
}

/** Numbered citation list. Unknown IDs are skipped so one bad link never breaks a page. */
export function ReferenceList({
  referenceIds,
  className,
  emptyMessage = 'No references are linked yet.',
}: ReferenceListProps) {
  const references = referenceIds
    .map((id) => getReference(id))
    .filter((reference): reference is NonNullable<typeof reference> => reference !== undefined);

  if (references.length === 0) {
    return <p className={cn('text-sm text-muted', className)}>{emptyMessage}</p>;
  }

  return (
    <ol className={cn('space-y-4', className)}>
      {references.map((reference, index) => {
        const url = referenceUrl(reference);
        return (
          <li
            key={reference.id}
            className="grid grid-cols-[1.75rem_1fr] gap-x-1 text-sm leading-relaxed text-ink-soft"
          >
            <span className="label-mono pt-1 text-muted" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span>{formatReferenceCitation(reference)}</span>
              {url ? (
                <>
                  {' '}
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="link-editorial font-mono text-xs text-jade-text"
                  >
                    {reference.doi ? `doi:${reference.doi}` : url}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </>
              ) : null}
              {reference.note ? (
                <span className="mt-1 block text-xs text-muted">{reference.note}</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
