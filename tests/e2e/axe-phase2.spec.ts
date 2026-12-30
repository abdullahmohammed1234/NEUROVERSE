import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoReady } from './support/navigation';

/**
 * Phase 2 accessibility regression coverage: Research Packages, Parameter Lab
 * (1-D seeded, 2-D completed and incomplete grids), Signal Lab (two and four
 * channels, import validation), Circuit Builder (baseline, selected node,
 * selected connection, rejected edit, results, confirmation dialog), and
 * NEUROSCAPE (3-D viewer, selected region, hover label, guided tour, audit
 * panel, and the non-WebGL fallback).
 *
 * Every scan uses the same WCAG 2.2 A/AA tag set as axe.spec.ts, with no
 * excludes and no rule suppressions. Each scan is recorded as an `axe-scan`
 * annotation so the exact number of executed scans can be counted from a JSON
 * reporter output.
 */
const WCAG_22_AA_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22a',
  'wcag22aa',
];

async function scanForViolations(page: Page, label: string): Promise<void> {
  test.info().annotations.push({ type: 'axe-scan', description: label });
  await page.waitForTimeout(250);
  const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze();
  const details = results.violations
    .map((violation) => {
      const nodes = violation.nodes
        .slice(0, 8)
        .map((node) => `    - ${node.target.join(' ')}: ${(node.failureSummary ?? '').split('\n').slice(1, 2).join(' ').trim()}`)
        .join('\n');
      return `  ${violation.id} [${violation.impact ?? 'unknown'}] ${violation.help} (${violation.nodes.length} node${violation.nodes.length === 1 ? '' : 's'})\n${nodes}`;
    })
    .join('\n');
  expect(results.violations, `${label} has accessibility violations:\n${details}`).toEqual([]);
}

async function createLifExperiment(page: Page, title: string): Promise<void> {
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'New experiment' }).click();
  await main.getByLabel('Experiment title').fill(title);
  await main.getByLabel('Research question or hypothesis').fill('How does current amplitude change LIF spiking?');
  await main.getByRole('radio', { name: /Leaky integrate-and-fire/i }).check();
  await main.getByRole('spinbutton', { name: /^Current amplitude/ }).fill('4');
  await main.getByTestId('run-experiment').click();
  await expect(main.getByTestId('studio-results')).toBeVisible();
  await main.getByTestId('save-experiment').click();
  await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();
}

async function importPackageFile(page: Page, name: string, text: string): Promise<void> {
  const main = page.getByRole('main');
  await main.getByTestId('import-package-file').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
}

async function themeButton(page: Page, theme: 'light' | 'dark'): Promise<Locator> {
  return page.getByRole('button', { name: theme === 'dark' ? 'Dark theme' : 'Light theme' }).first();
}

async function setTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  const html = page.locator('html');
  if ((await html.getAttribute('data-theme')) === theme) return;
  await (await themeButton(page, theme)).click();
  await expect(html).toHaveAttribute('data-theme', theme);
}

test.describe('Phase 2 axe WCAG 2.2 AA state coverage', () => {
  test('Research Packages: empty, inspector, imported, archived, import error, and delete dialog (light and dark)', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await gotoReady(page, '/labs/discovery', page.getByRole('button', { name: 'New experiment' }));
    await createLifExperiment(page, 'Axe package experiment');
    const main = page.getByRole('main');

    await main.getByRole('button', { name: 'Packages', exact: true }).click();
    const workspace = main.getByTestId('research-packages');
    await expect(workspace).toBeVisible();
    await scanForViolations(page, 'Research Packages empty library (light)');

    // Populate the library from a saved experiment.
    await main.getByTestId('package-experiment-select').selectOption({ index: 1 });
    await main.getByLabel(/Package title/).fill('Axe packaged LIF');
    await main.getByLabel(/Hypothesis/).fill('Larger current raises the firing rate.');
    await main.getByTestId('create-package-from-experiment').click();
    await expect(main.getByTestId('package-inspector')).toBeVisible();
    await expect(main.getByTestId('package-origin')).toHaveText('Original stored results');
    await scanForViolations(page, 'Research Packages populated library and inspector (light)');

    // Delete confirmation dialog: focus moves to Cancel, Escape closes it, focus returns.
    const entry = main.locator('[data-package-id]').first();
    const deleteButton = entry.getByTestId('delete-package');
    await deleteButton.click();
    const dialog = entry.getByTestId('package-delete-confirmation');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'alertdialog');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await scanForViolations(page, 'Research Packages delete alertdialog (light)');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(deleteButton).toBeFocused();

    const created = await page.evaluate(() => {
      const raw = window.localStorage.getItem('neuroverse.research-packages');
      return raw ? (JSON.parse(raw) as { state: { packages: Record<string, unknown>[] } }).state.packages[0] : null;
    });
    expect(created).not.toBeNull();
    type MutablePackage = Record<string, unknown> & {
      packageId: string;
      title: string;
      engineSpecVersion: string;
      provenance: Record<string, unknown>;
      subject: { experiment?: { execution: { engineVersion?: string } } };
    };
    const imported = JSON.parse(JSON.stringify(created)) as MutablePackage;
    imported.packageId = 'pkg-axe-imported';
    imported.title = 'Axe imported package';
    imported.provenance = { origin: 'original', notes: [] };
    delete imported.exportedAt;
    delete imported.reportMarkdown;
    await importPackageFile(page, 'axe-imported.json', JSON.stringify(imported, null, 2));
    await expect(main.getByTestId('package-origin')).toHaveText('Imported stored results');
    await scanForViolations(page, 'Research Packages imported package inspector (light)');

    await importPackageFile(page, 'axe-malformed.json', '{"format":"not-a-neuroverse-package"}');
    await expect(main.getByTestId('package-import-errors')).toBeVisible();
    await scanForViolations(page, 'Research Packages import validation error (light)');

    await setTheme(page, 'dark');
    await scanForViolations(page, 'Research Packages imported package inspector (dark)');

    const archived = JSON.parse(JSON.stringify(created)) as MutablePackage;
    archived.packageId = 'pkg-axe-archived';
    archived.title = 'Axe archived package';
    archived.engineSpecVersion = '0.1.0';
    if (archived.subject.experiment) archived.subject.experiment.execution.engineVersion = '0.1.0';
    archived.provenance = { origin: 'original', notes: [] };
    delete archived.exportedAt;
    delete archived.reportMarkdown;
    await importPackageFile(page, 'axe-archived.json', JSON.stringify(archived, null, 2));
    await expect(main.getByTestId('package-origin')).toHaveText('Archived / unsupported stored results');
    await expect(main.getByTestId('package-archived-note')).toBeVisible();
    await scanForViolations(page, 'Research Packages archived package inspector (dark)');
    await setTheme(page, 'light');
    await scanForViolations(page, 'Research Packages archived package inspector (light)');
  });

  test('Parameter Lab: 1D multi-seed results, 2D completed grid, failed grid cell, and delete dialog (light and dark)', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await gotoReady(page, '/labs/discovery?tab=parameter', page.getByRole('heading', { level: 2, name: 'Parameter Lab' }));
    const main = page.getByRole('main');

    // 1-D seeded sweep with replicate statistics.
    await main.locator('#sweep-model').selectOption('memora-hopfield');
    await main.getByLabel(/^Minimum/).fill('0.2');
    await main.getByLabel(/^Maximum/).fill('0.4');
    await main.getByLabel('Number of sweep points').fill('2');
    await main.getByTestId('sweep-replicates').fill('3');
    await main.getByTestId('run-sweep').click();
    const results = main.getByTestId('sweep-results');
    await expect(results).toBeVisible({ timeout: 45_000 });
    await results.getByTestId('sweep-statistics').locator('summary').click();
    await expect(results.getByTestId('sweep-statistics-table')).toBeVisible();
    await expect(results.getByTestId('sensitivity-ranking')).toBeVisible();
    await scanForViolations(page, 'Parameter Lab 1D multi-seed results with statistics and uncertainty bands (light)');
    await setTheme(page, 'dark');
    await scanForViolations(page, 'Parameter Lab 1D multi-seed results with statistics and uncertainty bands (dark)');
    await setTheme(page, 'light');

    // Sweep delete confirmation dialog.
    await results.getByTestId('save-sweep').click();
    await expect(main.getByTestId('sweep-library-entry')).toHaveCount(1);
    await main.getByTestId('delete-sweep').click();
    const sweepDialog = main.getByTestId('sweep-delete-confirmation');
    await expect(sweepDialog).toBeVisible();
    await expect(sweepDialog).toHaveAttribute('role', 'alertdialog');
    await expect(sweepDialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await scanForViolations(page, 'Parameter Lab sweep delete alertdialog (light)');
    await page.keyboard.press('Escape');
    await expect(sweepDialog).toHaveCount(0);
    await expect(main.getByTestId('delete-sweep')).toBeFocused();

    // 2-D completed grid.
    await main.getByTestId('parameter-mode-2d').click();
    const panel = main.getByTestId('grid-sweep-panel');
    await expect(panel).toBeVisible();
    await panel.getByLabel('Points on X axis').fill('3');
    await panel.getByLabel('Points on Y axis').fill('3');
    await panel.getByTestId('run-grid-sweep').click();
    const gridResults = panel.getByTestId('grid-results');
    await expect(gridResults).toBeVisible({ timeout: 45_000 });
    await expect(gridResults).toContainText('9 completed · 0 failed');
    await scanForViolations(page, 'Parameter Lab 2D completed grid, heatmaps, and marginal summaries (light)');
    await setTheme(page, 'dark');
    await scanForViolations(page, 'Parameter Lab 2D completed grid, heatmaps, and marginal summaries (dark)');

    // Export the grid and re-import it with one explicit failed cell.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      gridResults.getByTestId('export-grid-sweep').click(),
    ]);
    const gridPath = await download.path();
    const parsed = JSON.parse(readFileSync(gridPath, 'utf8')) as {
      exportedAt: string;
      twoParameterSweep: {
        cells: {
          status: string;
          error: string | null;
          metrics: Record<string, number | null>;
          summary: unknown;
          execution: unknown;
          randomness: unknown;
          seedUsed: unknown;
          replicates?: unknown;
          statistics?: unknown;
        }[];
      };
    };
    parsed.exportedAt = new Date().toISOString();
    const failedCell = parsed.twoParameterSweep.cells[4]!;
    failedCell.status = 'failed';
    failedCell.error = 'Axe test injected failure for an incomplete-grid state.';
    failedCell.metrics = Object.fromEntries(Object.keys(failedCell.metrics).map((key) => [key, null]));
    failedCell.summary = null;
    failedCell.execution = null;
    failedCell.randomness = null;
    failedCell.seedUsed = null;
    delete failedCell.replicates;
    delete failedCell.statistics;
    await panel.getByTestId('import-grid-file').setInputFiles({
      name: 'axe-grid-failed.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(parsed, null, 2)),
    });
    await expect(panel.getByTestId('grid-results')).toContainText('8 completed · 1 failed', { timeout: 15_000 });
    await scanForViolations(page, 'Parameter Lab 2D grid with one failed cell (dark)');
    await setTheme(page, 'light');
    await scanForViolations(page, 'Parameter Lab 2D grid with one failed cell (light)');
  });

  test('Signal Lab: two-channel configuration, two- and four-channel results, and import validation error (light and dark)', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await gotoReady(page, '/labs/waves', page.getByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' }));
    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Signal Lab', exact: true }).click();
    const lab = main.getByTestId('signal-lab');
    await expect(lab).toBeVisible();

    await scanForViolations(page, 'Signal Lab two-channel configuration (light)');
    await main.getByTestId('signal-lab-channel-1-metadata').fill('synthetic proxy A');
    await lab.getByRole('button', { name: 'Run analysis' }).click();
    const results = lab.getByTestId('signal-lab-results');
    await expect(results).toBeVisible({ timeout: 20_000 });
    await scanForViolations(page, 'Signal Lab two-channel analysis results, plots, and correlations (light)');
    await setTheme(page, 'dark');
    await scanForViolations(page, 'Signal Lab two-channel analysis results, plots, and correlations (dark)');
    await setTheme(page, 'light');

    // Four-channel configuration and results.
    await lab.getByRole('button', { name: 'Add channel' }).click();
    await lab.getByRole('button', { name: 'Add channel' }).click();
    await expect(main.getByTestId('signal-lab-channel-config-4')).toBeVisible();
    await main.getByTestId('signal-lab-channel-4-metadata').fill('synthetic proxy D');
    await scanForViolations(page, 'Signal Lab four-channel configuration (light)');
    await lab.getByRole('button', { name: 'Run analysis' }).click();
    // Four channels produce 4 × 3 / 2 = 6 pairwise cross-correlation rows.
    await expect(results.getByTestId('signal-lab-cross-correlation-table').locator('tbody tr')).toHaveCount(6, { timeout: 20_000 });
    await scanForViolations(page, 'Signal Lab four-channel analysis results and correlation tables (light)');
    await setTheme(page, 'dark');
    await scanForViolations(page, 'Signal Lab four-channel analysis results and correlation tables (dark)');
    await setTheme(page, 'light');

    // Import validation error.
    await main.getByTestId('signal-import-file').setInputFiles({
      name: 'axe-malformed-signal.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"wrong","exportSchemaVersion":99}'),
    });
    await expect(lab.getByTestId('signal-lab-transfer-errors')).toBeVisible();
    await scanForViolations(page, 'Signal Lab import validation error (light)');
  });

  test('Circuit Builder: baseline, selected population, selected connection, validation error, results, and delete dialog (light and dark)', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await gotoReady(page, '/labs/neuropath', page.getByTestId('open-circuit-builder'));
    const main = page.getByRole('main');
    await main.getByTestId('open-circuit-builder').click();
    const builder = main.getByTestId('circuit-builder');
    await expect(builder).toBeVisible();

    await scanForViolations(page, 'Circuit Builder baseline preset (light)');

    // Select a population and make a valid edit.
    await builder.getByTestId('circuit-node-list-cortex').click();
    await expect(builder.getByTestId('circuit-node-inspector')).toContainText('Cortex');
    await builder.getByTestId('circuit-node-tau').fill('20');
    await expect(builder.getByTestId('undo-circuit')).toBeEnabled();
    await scanForViolations(page, 'Circuit Builder selected population with a valid edit (light)');

    // Rejected edit: visible validation error, then selecting a connection clears it.
    await builder.getByTestId('circuit-node-tau').fill('99999');
    await builder.getByTestId('circuit-node-tau').blur();
    await expect(builder.getByTestId('circuit-edit-error')).toContainText('Change rejected.');
    await scanForViolations(page, 'Circuit Builder rejected edit validation error (light)');

    await builder.getByTestId('circuit-edge-list-cortex-to-direct').click();
    await expect(builder.getByTestId('circuit-edge-inspector')).toBeVisible();
    await expect(builder.getByTestId('circuit-edit-error')).toHaveCount(0);
    await scanForViolations(page, 'Circuit Builder selected connection (light)');
    await setTheme(page, 'dark');
    await scanForViolations(page, 'Circuit Builder selected connection (dark)');
    await setTheme(page, 'light');

    // Simulation results.
    await builder.getByTestId('run-circuit').click();
    const results = builder.getByTestId('circuit-results');
    await expect(results).toBeVisible({ timeout: 30_000 });
    await scanForViolations(page, 'Circuit Builder simulation results (light)');
    await setTheme(page, 'dark');
    await scanForViolations(page, 'Circuit Builder simulation results (dark)');
    await setTheme(page, 'light');

    // Save and open the inline delete confirmation.
    await builder.getByTestId('save-circuit-record').click();
    const entry = builder.getByTestId('circuit-library-entry').first();
    await expect(entry).toBeVisible();
    const deleteButton = entry.getByTestId('delete-circuit');
    await deleteButton.click();
    const dialog = entry.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await scanForViolations(page, 'Circuit Builder delete alertdialog (light)');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(deleteButton).toBeFocused();
  });

  test('NEUROSCAPE: 3D viewer, selected deep region, hover label, guided tour, and audit panel (light and dark)', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const main = page.getByRole('main');
    const surface = main.locator('[data-testid="ns-3d-viewer"], [data-testid="ns-3d-fallback"]').first();
    await gotoReady(page, '/labs/neuroscape', surface);
    const viewer = main.getByTestId('ns-3d-viewer');
    test.skip((await viewer.count()) === 0, 'WebGL is unavailable in this browser; the non-WebGL fallback test covers this environment.');

    await expect(viewer).toBeVisible();
    await expect(main.getByTestId('ns-atlas-audit')).toBeVisible();
    await scanForViolations(page, 'NEUROSCAPE 3D viewer, region detail, and audit panel (light)');

    // Hover label over a real rendered cortical mesh.
    await viewer.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    const box = await viewer.boundingBox();
    expect(box).not.toBeNull();
    let hoverPoint: { x: number; y: number; name: string } | null = null;
    if (box) {
      const columns = 16;
      const rows = 11;
      for (let row = 0; row < rows && !hoverPoint; row += 1) {
        for (let column = 0; column < columns && !hoverPoint; column += 1) {
          const x = box.x + (box.width * (column + 0.5)) / columns;
          const y = box.y + (box.height * (row + 0.5)) / rows;
          await page.mouse.move(x, y);
          await page.waitForTimeout(35);
          const hover = main.getByTestId('ns-3d-hover');
          if ((await hover.count()) > 0) {
            const name = (await hover.innerText()).split('\n')[0]?.trim() ?? '';
            if (name) hoverPoint = { x, y, name };
          }
        }
      }
    }
    expect(hoverPoint, 'Expected the 3D viewer to show a hover label over a supported region.').not.toBeNull();
    const hoverLabel = main.getByTestId('ns-3d-hover');
    await expect(hoverLabel).toBeVisible();
    await expect(hoverLabel).toContainText(hoverPoint!.name);
    await expect(hoverLabel).toContainText(/Cortical lobe|Cerebellum|Brainstem|Deep structure/);
    await scanForViolations(page, 'NEUROSCAPE 3D viewer with hover label (light)');
    await page.mouse.move(5, 5);
    await expect(hoverLabel).toHaveCount(0);

    // Selected deep region.
    await main.getByTestId('ns-region-option-hippocampus').click();
    await expect(main.getByTestId('ns-region-name')).toHaveText('Hippocampus');
    await expect(main.getByTestId('ns-region-structure-badge')).toBeVisible();
    await scanForViolations(page, 'NEUROSCAPE with selected deep region (light)');

    // Guided tour with keyboard controls.
    await main.getByTestId('ns-path-option-basal-ganglia-loop').click();
    await expect(main.getByTestId('ns-tour')).toBeVisible();
    await main.getByTestId('ns-tour-next').click();
    await expect(main.getByTestId('ns-tour-prev')).toBeEnabled();
    await scanForViolations(page, 'NEUROSCAPE guided tour and connection overlay (light)');

    await setTheme(page, 'dark');
    await scanForViolations(page, 'NEUROSCAPE 3D viewer with selected deep region and guided tour (dark)');
  });

  test('NEUROSCAPE: non-WebGL fallback navigator with selected region (light and dark)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (type.includes('webgl')) return null;
        return (original as (...args: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    const main = page.getByRole('main');
    await gotoReady(page, '/labs/neuroscape', main.locator('[data-testid="ns-3d-fallback"], [data-testid="ns-3d-viewer"]').first());
    await expect(main.getByTestId('ns-3d-fallback')).toBeVisible();
    await expect(main.getByTestId('ns-3d-viewer')).toHaveCount(0);
    await main.getByTestId('ns-region-option-cerebellum').click();
    await expect(main.getByTestId('ns-region-name')).toHaveText('Cerebellum');
    await expect(main.getByTestId('ns-fallback-structure')).toContainText('Cerebellum');
    await scanForViolations(page, 'NEUROSCAPE non-WebGL fallback with selected region (light)');
    await setTheme(page, 'dark');
    await scanForViolations(page, 'NEUROSCAPE non-WebGL fallback with selected region (dark)');
  });
});
