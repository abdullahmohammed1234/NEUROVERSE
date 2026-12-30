import { describe, expect, it } from 'vitest';
import {
  escapeMarkdownTableCell,
  markdownTable,
  markdownTableRow,
} from '@/utils/markdownTable';

describe('shared Markdown table escaping', () => {
  it('escapes pipes, newlines, and backslashes in the correct order', () => {
    expect(escapeMarkdownTableCell('a|b')).toBe(String.raw`a\|b`);
    expect(escapeMarkdownTableCell('a\\b')).toBe(String.raw`a\\b`);
    expect(escapeMarkdownTableCell(String.raw`a\|b`)).toBe(String.raw`a\\\|b`);
    expect(escapeMarkdownTableCell('line one\nline two')).toBe('line one<br>line two');
    expect(escapeMarkdownTableCell('line one\r\nline two\rline three')).toBe(
      'line one<br>line two<br>line three',
    );
  });

  it('preserves Unicode, empty values, falsy primitives, and long strings', () => {
    const unicode = 'αβγ · 神经元 · 🧠 | evidence';
    expect(escapeMarkdownTableCell(unicode)).toBe('αβγ · 神经元 · 🧠 \\| evidence');
    expect(escapeMarkdownTableCell('')).toBe('');
    expect(escapeMarkdownTableCell(null)).toBe('');
    expect(escapeMarkdownTableCell(undefined)).toBe('');
    expect(escapeMarkdownTableCell(0)).toBe('0');
    expect(escapeMarkdownTableCell(false)).toBe('false');
    const long = `start|${'x'.repeat(12_000)}|end`;
    const escaped = escapeMarkdownTableCell(long);
    expect(escaped).toBe(`start\\|${'x'.repeat(12_000)}\\|end`);
    expect(escaped).not.toContain('\n');
  });

  it('escapes headers and cells exactly once when building a table', () => {
    const raw = String.raw`cell | with \ slash` + '\nand newline';
    const table = markdownTable(
      ['Head | one', 'Head\\two'],
      [[raw, ''], ['α|β', 0]],
    );
    expect(table).toBe(
      [
        String.raw`| Head \| one | Head\\two |`,
        '| --- | --- |',
        `| ${escapeMarkdownTableCell(raw)} |  |`,
        String.raw`| α\|β | 0 |`,
      ].join('\n'),
    );
    // The builder calls the escape function once per raw value. A second escape
    // would turn every escaped pipe into an extra backslash, so assert that the
    // raw value appears with one escape level only.
    expect(table).toContain(String.raw`| cell \| with \\ slash<br>and newline |`);
    expect(table).not.toContain(String.raw`cell \\\|`);
  });

  it('builds consistent rows for empty tables and rows with many cells', () => {
    expect(markdownTableRow([])).toBe('|  |');
    expect(markdownTable(['Only'], [])).toBe('| Only |\n| --- |');
    const wide = Array.from({ length: 12 }, (_, index) => `v${index}|x`);
    const table = markdownTable(wide, [wide]);
    const lines = table.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(`| ${wide.map(() => '---').join(' | ')} |`);
    expect(lines[2]!.match(/(?<!\\)\|/g)).toHaveLength(13);
  });
});
