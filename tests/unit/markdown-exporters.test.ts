import { beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import type { SimulationParameters } from '@/engine/core';
import {
  buildExperimentReport,
  clonedDefaultParameters,
  executeExperiment,
  getExperimentAdapter,
  type ExperimentRecord,
} from '@/experiments';
import {
  createProtocolFromDraft,
  emptyProtocolDraft,
  protocolToMarkdown,
  type ExperimentProtocol,
} from '@/experiments/protocol';
import {
  buildResearchReport,
  type ResearchReportExtras,
} from '@/experiments/reportStudio';
import { executeSweep, registerSweepIds } from '@/experiments/sweep';

/**
 * Parse a GFM pipe-table row into raw cell text. A pipe is a separator only
 * when it is preceded by an even number of backslashes.
 */
function parseMarkdownRow(line: string): string[] {
  expect(line.startsWith('|') && line.endsWith('|')).toBe(true);
  const cells: string[] = [];
  let current = '';
  let backslashes = 0;
  for (let index = 1; index < line.length - 1; index += 1) {
    const character = line[index]!;
    if (character === '|' && backslashes % 2 === 0) {
      cells.push(current.trim());
      current = '';
    } else {
      current += character;
    }
    backslashes = character === '\\' ? backslashes + 1 : 0;
  }
  cells.push(current.trim());
  return cells;
}

/** Every row in each Markdown table must have the same column count as its header. */
function assertConsistentTables(markdown: string): void {
  const lines = markdown.split('\n');
  let index = 0;
  let tableCount = 0;
  while (index < lines.length) {
    if (!lines[index]!.startsWith('|')) {
      index += 1;
      continue;
    }
    const block: string[] = [];
    while (index < lines.length && lines[index]!.startsWith('|')) {
      block.push(lines[index]!);
      index += 1;
    }
    tableCount += 1;
    expect(block.length).toBeGreaterThanOrEqual(2);
    const columnCount = parseMarkdownRow(block[0]!).length;
    expect(block[1]).toBe(`| ${Array.from({ length: columnCount }, () => '---').join(' | ')} |`);
    for (const row of block.slice(2)) {
      expect(parseMarkdownRow(row), `row: ${row}`).toHaveLength(columnCount);
    }
  }
  expect(tableCount).toBeGreaterThan(0);
}

function makeRecord(id: string, title: string, currentAmplitude: number): ExperimentRecord {
  const adapter = getExperimentAdapter('neurogenesis-lif')!;
  const parameters = { ...clonedDefaultParameters('neurogenesis-lif'), currentAmplitude } as SimulationParameters;
  return executeExperiment(
    {
      title,
      researchQuestion: 'How does current amplitude change spiking?',
      description: 'Unit-test record for Markdown escaping.',
      modelId: 'neurogenesis-lif',
      parameters,
      settings: adapter.defaultSettings(parameters),
      initialCondition: adapter.defaultInitialValue(parameters),
    },
    {
      id,
      createdAt: '2026-12-29T00:00:00.000Z',
      executedAt: '2026-12-29T00:00:00.000Z',
      computeTimeMs: 1,
      appVersion: APP_VERSION,
      origin: 'local',
    },
  ).record;
}

function validProtocolDraft() {
  return {
    ...emptyProtocolDraft('neurogenesis-lif'),
    independentVariableKey: 'currentAmplitude',
    independentMin: 0,
    independentMax: 5,
    plannedValue: 2,
    title: 'LIF | protocol \\ α',
    researchQuestion: 'How does current | amplitude change spiking?',
    hypothesis: 'More injected current will increase spike count.',
    dependentVariable: 'spikeCount',
    plannedAnalysis: 'Compare spike count across the planned range.',
  };
}

async function makeLifSweep(fixedId: string) {
  registerSweepIds([fixedId]);
  const sweep = await executeSweep({
    title: 'LIF | sweep \\ α',
    researchQuestion: 'How does current amplitude change spiking?',
    modelId: 'neurogenesis-lif',
    parameterKey: 'currentAmplitude',
    min: 1,
    max: 2,
    pointCount: 2,
    seedPolicy: { mode: 'fixed', baseSeed: 0 },
  });
  return { ...sweep, id: fixedId };
}

beforeEach(() => {
  localStorage.clear();
  registerSweepIds([]);
});

describe('Markdown exporters use shared table escaping', () => {
  it('escapes identity-table cells in the experiment report without double escaping', () => {
    const title = 'LIF | α \\ path\nsecond line';
    const record = makeRecord('exp-escape', title, 2);
    const markdown = buildExperimentReport(record).markdown;
    const titleLine = markdown.split('\n').find((line) => line.startsWith('| Title |'));
    expect(titleLine).toBe(String.raw`| Title | LIF \| α \\ path<br>second line |`);
    assertConsistentTables(markdown);
  });

  it('escapes parameter-range cells in the protocol Markdown export', () => {
    const base = createProtocolFromDraft(validProtocolDraft());
    const protocol: ExperimentProtocol = {
      ...base,
      parameterRanges: [
        {
          key: 'current|key',
          label: 'Current | amplitude \\ α',
          min: 0,
          max: 5,
          unit: 'nA\nline',
        },
        { key: 'empty', label: '', min: 1, max: 2, unit: '' },
      ],
    };
    const markdown = protocolToMarkdown(protocol);
    expect(markdown).toContain(
      String.raw`| Current \| amplitude \\ α | current\|key | 0–5 | nA<br>line |`,
    );
    expect(markdown).toContain('|  | empty | 1–2 | — |');
    assertConsistentTables(markdown);
  });

  it('escapes sweep and comparison tables in the research report, including pipe header labels', async () => {
    const titleA = 'Amplitude | two \\ α\nline';
    const recordA = makeRecord('exp-a', titleA, 2);
    const recordB = makeRecord('exp-b', 'Amplitude | four \\ β', 4);
    const protocol = createProtocolFromDraft(validProtocolDraft());
    const sweepA = await makeLifSweep('escape-sweep-a');
    const sweepB = await makeLifSweep('escape-sweep-b');
    const extras: ResearchReportExtras = {
      protocol,
      comparisonExperiment: recordB,
      sweeps: [sweepA, sweepB],
      analystNotes: 'Higher current | spiking \\ model output.',
    };
    const report = buildResearchReport(recordA, extras, '2026-12-29T03:00:00.000Z');

    expect(report.comparisonResult?.comparable).toBe(true);
    expect(report.sweepComparison?.comparable).toBe(true);
    const markdown = report.markdown;
    // Base experiment table cells stay escaped exactly once after embedding.
    expect(markdown).toContain(String.raw`| Title | Amplitude \| two \\ α<br>line |`);
    expect(markdown).not.toContain(String.raw`Amplitude \\\| two`);
    // Sweep comparison headers contain validation-style pipe labels.
    expect(markdown).toContain(
      String.raw`| Metric | A range | B range | Maximum \|B − A\| | Mean \|B − A\| |`,
    );
    expect(markdown).toContain(String.raw`| Index | Parameter value | Seed applied | Seed used | Status | Metrics (derived JSON view) |`);
    assertConsistentTables(markdown);
  });
});
