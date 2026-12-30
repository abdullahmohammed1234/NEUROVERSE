/**
 * Shared Markdown table helpers for every NEUROVERSE exporter.
 *
 * Callers must pass raw values. Escaping happens exactly once, inside these
 * helpers, so already-escaped values must never be passed in.
 */

export type MarkdownTableCellValue = string | number | boolean | null | undefined;

/**
 * Escape one raw table-cell value for a GFM pipe table.
 *
 * - Backslashes are doubled first so escape characters are preserved.
 * - Pipes are escaped so they cannot start a new column.
 * - Line breaks become `<br>` so one value stays on one row.
 * - Unicode text, empty values, and long values are preserved.
 */
export function escapeMarkdownTableCell(value: MarkdownTableCellValue): string {
  const text = value === null || value === undefined ? '' : String(value);
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\r\n|\r|\n/g, '<br>');
}

/** Build one pipe-table row from raw cell values. */
export function markdownTableRow(cells: readonly MarkdownTableCellValue[]): string {
  return `| ${cells.map(escapeMarkdownTableCell).join(' | ')} |`;
}

/** Build a GFM pipe table with raw headers and raw body rows. */
export function markdownTable(
  headers: readonly MarkdownTableCellValue[],
  rows: readonly (readonly MarkdownTableCellValue[])[],
): string {
  return [
    markdownTableRow(headers),
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map(markdownTableRow),
  ].join('\n');
}
