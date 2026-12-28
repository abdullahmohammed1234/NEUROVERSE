export type ClassValue = string | false | null | undefined;

/** Join class names and drop empty values. */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ');
}
