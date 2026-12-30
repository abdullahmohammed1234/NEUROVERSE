import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoReady } from './support/navigation';

/**
 * Final-audit dark-theme accessibility coverage.
 *
 * The Phase 2 spec already scans these states in dark mode: Parameter Lab
 * multi-seed results and the incomplete two-parameter grid, Signal Lab
 * four-channel results, Circuit Builder selected connection and simulation
 * results, Research Packages imported and archived inspectors, and the
 * NEUROSCAPE guided tour and non-WebGL fallback. This spec adds the dark
 * states that were still missing or only covered incidentally:
 *
 * 1. Research Packages populated library with the original inspector.
 * 2. Signal Lab four-channel results.
 * 3. Signal Lab import validation error.
 * 4. Circuit Builder selected population with a valid edit.
 * 5. Circuit Builder rejected edit validation error.
 * 6. NEUROSCAPE selected region with the audit panel.
 *
 * Every scan uses the same WCAG 2.2 A/AA tag set as axe.spec.ts, with no
 * excludes and no rule suppressions. Each scan pushes an `axe-scan`
 * annotation so the exact number of executed scans can be counted from a
 * JSON reporter output.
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

async function setTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  const html = page.locator('html');
  if ((await html.getAttribute('data-theme')) === theme) return;
  const button = page.getByRole('button', { name: theme === 'dark' ? 'Dark theme' : 'Light theme' }).first();
  await button.click();
  await expect(html).toHaveAttribute('data-theme', theme);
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

async function openCircuitBuilder(page: Page): Promise<Locator> {
  const main = page.getByRole('main');
  await gotoReady(page, '/labs/neuropath', main.getByTestId('open-circuit-builder'));
  await main.getByTestId('open-circuit-builder').click();
  const builder = main.getByTestId('circuit-builder');
  await expect(builder).toBeVisible();
  return builder;
}

test.describe('Final audit · dark-theme axe WCAG 2.2 AA coverage', () => {
  test('Research Packages: populated library and original inspector (dark)', async ({ page }) => {
    test.setTimeout(180_000);
    await gotoReady(page, '/labs/discovery', page.getByRole('button', { name: 'New experiment' }));
    await createLifExperiment(page, 'Dark audit package experiment');
    const main = page.getByRole('main');

    await setTheme(page, 'dark');
    await main.getByRole('button', { name: 'Packages', exact: true }).click();
    await expect(main.getByTestId('research-packages')).toBeVisible();
    await main.getByTestId('package-experiment-select').selectOption({ index: 1 });
    await main.getByLabel(/Package title/).fill('Dark audit packaged LIF');
    await main.getByLabel(/Hypothesis/).fill('Larger current raises the firing rate.');
    await main.getByTestId('create-package-from-experiment').click();
    const inspector = main.getByTestId('package-inspector');
    await expect(inspector).toBeVisible();
    await expect(main.getByTestId('package-origin')).toHaveText('Original stored results');
    await expect(main.locator('[data-package-id]')).toHaveCount(1);
    await expect(main.getByTestId('package-import-errors')).toHaveCount(0);

    await scanForViolations(page, 'Research Packages populated library and original inspector (dark)');
  });

  test('Signal Lab: four-channel results and import validation error (dark)', async ({ page }) => {
    test.setTimeout(180_000);
    const main = page.getByRole('main');
    await gotoReady(page, '/labs/waves', main.getByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' }));
    await setTheme(page, 'dark');
    await main.getByRole('button', { name: 'Signal Lab', exact: true }).click();
    const lab = main.getByTestId('signal-lab');
    await expect(lab).toBeVisible();

    await lab.getByRole('button', { name: 'Add channel' }).click();
    await lab.getByRole('button', { name: 'Add channel' }).click();
    await expect(main.getByTestId('signal-lab-channel-config-4')).toBeVisible();
    await main.getByTestId('signal-lab-channel-4-metadata').fill('synthetic proxy D');
    await lab.getByRole('button', { name: 'Run analysis' }).click();
    const results = lab.getByTestId('signal-lab-results');
    await expect(results).toBeVisible({ timeout: 20_000 });
    // Four channels produce 4 × 3 / 2 = 6 pairwise cross-correlation rows.
    await expect(
      results.getByTestId('signal-lab-cross-correlation-table').locator('tbody tr'),
    ).toHaveCount(6, { timeout: 20_000 });
    await scanForViolations(page, 'Signal Lab four-channel analysis results and correlation tables (dark)');

    await main.getByTestId('signal-import-file').setInputFiles({
      name: 'dark-audit-malformed-signal.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"wrong","exportSchemaVersion":99}'),
    });
    await expect(lab.getByTestId('signal-lab-transfer-errors')).toBeVisible();
    await expect(results).toBeVisible();
    await scanForViolations(page, 'Signal Lab four-channel results with import validation error (dark)');
  });

  test('Circuit Builder: selected population and rejected edit validation error (dark)', async ({ page }) => {
    test.setTimeout(180_000);
    await gotoReady(page, '/labs/neuropath', page.getByTestId('open-circuit-builder'));
    await setTheme(page, 'dark');
    const builder = await openCircuitBuilder(page);

    // Selected population with a valid edit.
    await builder.getByTestId('circuit-node-list-cortex').click();
    await expect(builder.getByTestId('circuit-node-inspector')).toContainText('Cortex');
    await builder.getByTestId('circuit-node-tau').fill('20');
    await expect(builder.getByTestId('undo-circuit')).toBeEnabled();
    await expect(builder.getByTestId('circuit-edit-error')).toHaveCount(0);
    await scanForViolations(page, 'Circuit Builder selected population with a valid edit (dark)');

    // Rejected edit: visible validation error on the selected population.
    await builder.getByTestId('circuit-node-tau').fill('99999');
    await builder.getByTestId('circuit-node-tau').blur();
    await expect(builder.getByTestId('circuit-edit-error')).toContainText('Change rejected.');
    await scanForViolations(page, 'Circuit Builder rejected edit validation error (dark)');
  });

  test('NEUROSCAPE: selected region with audit panel (dark)', async ({ page }) => {
    test.setTimeout(180_000);
    const main = page.getByRole('main');
    const surface = main.locator('[data-testid="ns-3d-viewer"], [data-testid="ns-3d-fallback"]').first();
    await gotoReady(page, '/labs/neuroscape', surface);
    await setTheme(page, 'dark');
    await expect(surface).toBeVisible();
    await main.getByTestId('ns-region-option-hippocampus').click();
    await expect(main.getByTestId('ns-region-name')).toHaveText('Hippocampus');
    await expect(main.getByTestId('ns-region-structure-badge')).toBeVisible();
    await expect(main.getByTestId('ns-atlas-audit')).toBeVisible();
    await expect(main.getByTestId('ns-audit-status')).toHaveText('No internal issues found');
    await scanForViolations(page, 'NEUROSCAPE selected region with atlas audit panel (dark)');
  });
});
