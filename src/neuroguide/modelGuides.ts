import { getReference } from '@/research/referenceRegistry';
import { CELLULAR_MEMORY_GUIDES } from './guides-cellular';
import { NETWORK_GUIDES } from './guides-networks';
import { SYSTEMS_GUIDES } from './guides-systems';
import type { ModelGuide } from './types';

export type { ModelGuide } from './types';

export const MODEL_GUIDES: readonly ModelGuide[] = [...CELLULAR_MEMORY_GUIDES, ...NETWORK_GUIDES, ...SYSTEMS_GUIDES];

export function getModelGuide(modelId: string): ModelGuide | undefined {
  return MODEL_GUIDES.find((guide) => guide.modelId === modelId);
}

export function listModelGuides(): readonly ModelGuide[] {
  return MODEL_GUIDES;
}

export function guidesForLaboratory(laboratoryId: string): readonly ModelGuide[] {
  return MODEL_GUIDES.filter((guide) => guide.laboratoryId === laboratoryId);
}

export interface ResolvedModelReference {
  readonly id: string;
  readonly authors: string;
  readonly year: number;
  readonly title: string;
  readonly source: string;
  readonly kind: string;
  readonly doi: string | null;
  readonly url: string | null;
}

/**
 * Resolve stored reference IDs against the verified reference registry.
 * Unknown IDs are never displayed as if they were verified.
 */
export function resolveGuideReferences(guide: ModelGuide): { resolved: ResolvedModelReference[]; missing: string[] } {
  const resolved: ResolvedModelReference[] = [];
  const missing: string[] = [];
  for (const id of guide.references) {
    const reference = getReference(id);
    if (!reference) {
      missing.push(id);
      continue;
    }
    resolved.push({
      id: reference.id,
      authors: reference.authors.join(', '),
      year: reference.year,
      title: reference.title,
      source: reference.source,
      kind: reference.kind,
      doi: reference.doi ?? null,
      url: reference.url ?? null,
    });
  }
  return { resolved, missing };
}

export function searchModelGuides(query: string): readonly ModelGuide[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return MODEL_GUIDES;
  return MODEL_GUIDES.filter((guide) => {
    const haystack = [
      guide.modelName,
      guide.modelId,
      guide.laboratoryName,
      guide.concept,
      guide.biologicalMeaning,
      guide.description,
      ...guide.parameters.map((parameter) => `${parameter.label} ${parameter.key} ${parameter.description}`),
      ...Object.values(guide.parameterNotes).flatMap((note) => [note.meaning, note.increase, note.decrease, note.caveat]),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });
}
