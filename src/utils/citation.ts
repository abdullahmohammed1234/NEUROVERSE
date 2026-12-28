import type { ScientificReference } from '@/engine/core';

/** Author list in narrative form: "Hodgkin & Huxley", "A, B, & C". */
export function formatAuthorList(authors: readonly string[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) return `${authors[0]} & ${authors[1]}`;
  return `${authors.slice(0, -1).join(', ')}, & ${authors[authors.length - 1]}`;
}

export function referenceUrl(reference: ScientificReference): string | undefined {
  if (reference.doi) return `https://doi.org/${reference.doi}`;
  return reference.url;
}

/** Full citation in a compact APA-like style for reference lists. */
export function formatReferenceCitation(reference: ScientificReference): string {
  const parts: string[] = [];
  parts.push(`${formatAuthorList(reference.authors)} (${reference.year}). ${reference.title}.`);
  let source = reference.source;
  if (reference.edition) source += ` (${reference.edition} ed.)`;
  if (reference.volume) source += `, ${reference.volume}`;
  if (reference.issue) source += ` (${reference.issue})`;
  if (reference.pages) source += `, ${reference.pages}`;
  parts.push(`${source}.`);
  return parts.join(' ');
}
