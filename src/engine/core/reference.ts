/**
 * A scientific reference cited by a model, an experiment, or an explanation.
 * Bibliographic data lives in the research layer (src/research).
 */

export type ReferenceKind =
  | 'journal-article'
  | 'book'
  | 'book-chapter'
  | 'preprint'
  | 'report'
  | 'software'
  | 'web';

export interface ScientificReference {
  /** Stable kebab-case identifier, for example `hodgkin-huxley-1952`. */
  readonly id: string;
  readonly kind: ReferenceKind;
  /** Author names in "Family, G. I." form. */
  readonly authors: readonly string[];
  readonly year: number;
  readonly title: string;
  /** Journal name for articles; publisher for books and reports. */
  readonly source: string;
  readonly volume?: string;
  readonly issue?: string;
  readonly pages?: string;
  readonly edition?: string;
  readonly doi?: string;
  readonly url?: string;
  /** Laboratory IDs whose material cites this reference. */
  readonly laboratoryIds: readonly string[];
  /** Optional note about how the reference is used. */
  readonly note?: string;
}
