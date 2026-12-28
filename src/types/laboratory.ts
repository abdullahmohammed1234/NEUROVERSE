export type LaboratoryId =
  | 'neurogenesis'
  | 'memora'
  | 'neurosynth'
  | 'cognition'
  | 'neuropath'
  | 'neuroscape'
  | 'waves'
  | 'neurochem'
  | 'discovery'
  | 'neuroguide';

/**
 * `available`: a registered scientific model runs in the browser.
 * `preview`: a workspace or partial feature exists, clearly labeled and without a complete model yet.
 * `in-development`: no working functionality yet; the page explains planned scope only.
 */
export type LaboratoryAvailability = 'available' | 'preview' | 'in-development';

export type LaboratoryIconId = LaboratoryId;

export interface PlannedExperiment {
  readonly title: string;
  readonly description: string;
  /** Milestone when the experiment is planned, for example `M1`. */
  readonly milestone: string;
}

export interface LaboratoryDefinition {
  readonly id: LaboratoryId;
  /** Editorial position in the laboratory index, 1 to 10. */
  readonly index: number;
  readonly name: string;
  readonly category: string;
  /** One-line description used in navigation and catalogs. */
  readonly shortDescription: string;
  /** Two-sentence description used on the discovery page and laboratory page. */
  readonly description: string;
  readonly icon: LaboratoryIconId;
  readonly route: `/labs/${LaboratoryId}`;
  readonly availability: LaboratoryAvailability;
  /** Milestone for the first runnable model, for example `M1`. */
  readonly milestone: string;
  readonly topics: readonly string[];
  readonly plannedExperiments: readonly PlannedExperiment[];
  /** What exists today. Required when availability is `available` or `preview`. */
  readonly statusSummary?: string;
  /** Honest limit the reader must see before using results from this laboratory. */
  readonly integrityNote?: string;
  readonly featured?: boolean;
}

export interface AvailabilityMeta {
  readonly label: string;
  readonly shortLabel: string;
  readonly detail: string;
  readonly tone: 'positive' | 'neutral';
}

export type LaboratoryStatus = 'open' | 'upcoming';
