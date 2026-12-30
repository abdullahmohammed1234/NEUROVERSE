import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { gotoReady } from './support/navigation';

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const visibleWidth = window.visualViewport?.width ?? window.innerWidth;
    return Math.round(document.documentElement.scrollWidth - visibleWidth);
  });
}

async function fillIdentity(page: Page, title: string, question: string): Promise<void> {
  const main = page.getByRole('main');
  await main.getByLabel('Experiment title').fill(title);
  await main.getByLabel('Research question or hypothesis').fill(question);
}

async function createLifExperiment(page: Page, title: string, amplitude: number): Promise<void> {
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'New experiment' }).click();
  await fillIdentity(page, title, 'How does current amplitude change LIF spiking?');
  await main.getByRole('radio', { name: /Leaky integrate-and-fire/i }).check();
  await main.getByRole('spinbutton', { name: /^Current amplitude/ }).fill(String(amplitude));
  await main.getByTestId('run-experiment').click();
  await expect(main.getByTestId('studio-results')).toBeVisible();
  await main.getByTestId('save-experiment').click();
  await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();
}

test.describe('NEUROVERSE 1.0 · M6–M13 research expansion', () => {
  test('M6 Parameter Lab: validates, runs a real sweep, visualises results and sensitivity, and saves to the separate sweep library', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/discovery?tab=parameter');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 2, name: 'Parameter Lab' })).toBeVisible();
    await expect(main.getByTestId('sweep-parameter-metadata')).toContainText('Current amplitude');

    const min = main.getByLabel(/^Minimum/);
    await min.fill('-100');
    await expect(main.getByTestId('validation-errors')).toContainText(/Minimum must be at least -5/);
    await expect(main.getByTestId('run-sweep')).toBeDisabled();
    await min.fill('1');
    await main.getByLabel(/^Maximum/).fill('5');
    await main.getByLabel('Number of sweep points').fill('3');
    await expect(main.getByTestId('run-sweep')).toBeEnabled();
    await main.getByTestId('run-sweep').click();

    const results = main.getByTestId('sweep-results');
    await expect(results).toBeVisible({ timeout: 10_000 });
    await expect(results).toContainText('3 completed · 0 failed');
    await expect(results.getByTestId('sweep-chart-firingRateHz')).toBeVisible();
    await expect(results.getByTestId('sweep-results-table')).toContainText('5.000');
    await expect(results.getByTestId('sensitivity-firingRateHz')).toContainText(/Finite-difference sensitivity/i);
    await expect(results).toContainText(/Sensitivity is not causation/i);
    await expect(results).toContainText('Points are actual engine outputs');

    await results.getByTestId('save-sweep').click();
    await expect(main.getByText('Saved to sweep library')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.sweeps'))).toContain('Current amplitude sweep');
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.experiments'))).toBeNull();
    await expect(main.getByTestId('sweep-library-entry')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('M7 Network Playground: inspects the real architecture, steps a forward pass, and trains the actual network', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neurosynth');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Artificial Feedforward Network' })).toBeVisible();
    await main.getByRole('button', { name: 'Network playground' }).click();
    await expect(main.getByRole('heading', { level: 1, name: 'Neural Network Playground' })).toBeVisible();

    const playground = main.getByTestId('network-playground');
    await expect(playground.getByTestId('np-network-svg')).toBeVisible();
    await expect(playground.getByRole('group', { name: /Network architecture diagram: 2 input units \(I1–I2\), 4 hidden units \(H1–H4\) with tanh activation, and 1 output unit \(O1\)/ })).toBeVisible();
    await expect(playground.getByTestId('np-node-i1')).toContainText('I1 x 0');
    await expect(playground.getByRole('button', { name: 'H1 a —; Hidden neuron H1, activation not yet revealed' })).toBeVisible();
    await expect(playground.getByRole('button', { name: 'O1 a —; Output neuron O1, activation not yet revealed' })).toBeVisible();
    await playground.getByTestId('np-step-forward').click();
    await expect(playground.getByTestId('np-hidden-table')).toBeVisible();
    await playground.getByTestId('np-step-forward').click();
    await expect(playground.getByTestId('np-output-table')).toBeVisible();
    await expect(playground.getByTestId('np-forward-prediction')).toContainText(/Predicted class/);

    await playground.getByTestId('np-train-one').click();
    await expect(playground.getByTestId('np-loss-trace')).not.toContainText('No training epochs have been applied yet.');
    await playground.getByTestId('np-train-all').click();
    await expect(playground.getByTestId('np-loss-trace')).toContainText(/Epoch/);
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
    expect(errors).toEqual([]);
  });

  test('M7 Network Playground: neuron labels stay unique, unclipped, and readable on mobile and desktop in light and dark themes', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = collectConsoleErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/labs/neurosynth');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Artificial Feedforward Network' })).toBeVisible();
    await main.getByRole('button', { name: 'Network playground' }).click();
    await expect(main.getByRole('heading', { level: 1, name: 'Neural Network Playground' })).toBeVisible();
    const playground = main.getByTestId('network-playground');
    const svg = playground.getByTestId('np-network-svg');
    await expect(svg).toBeVisible();

    // Worst supported size: 4 inputs, 8 hidden neurons, and 4 outputs.
    await playground.getByRole('button', { name: 'Two clusters', exact: true }).click();
    await playground.getByRole('spinbutton', { name: 'Input units' }).fill('4');
    await playground.getByRole('spinbutton', { name: 'Hidden units' }).fill('8');
    await playground.getByRole('spinbutton', { name: 'Output units' }).fill('4');
    await expect(svg.locator('[data-unit-id]')).toHaveCount(16);
    await expect(svg.getByRole('button')).toHaveCount(12);
    await expect(svg.locator('title')).toHaveCount(0);

    const labelLayout = async () =>
      svg.evaluate((node) => {
        const svgNode = node as SVGSVGElement;
        const viewBox = svgNode.viewBox.baseVal;
        const boxes = [...svgNode.querySelectorAll<SVGGElement>('[data-unit-id]')].map((element) => {
          const box = element.getBBox();
          return {
            id: element.dataset.unitId ?? '',
            left: box.x,
            top: box.y,
            right: box.x + box.width,
            bottom: box.y + box.height,
          };
        });
        const overlaps: string[] = [];
        for (let first = 0; first < boxes.length; first += 1) {
          for (let second = first + 1; second < boxes.length; second += 1) {
            const a = boxes[first]!;
            const b = boxes[second]!;
            if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
              overlaps.push(`${a.id}/${b.id}`);
            }
          }
        }
        const outside = boxes
          .filter((box) => box.left < 0 || box.top < 0 || box.right > viewBox.width || box.bottom > viewBox.height)
          .map((box) => box.id);
        const textOutside = [...svgNode.querySelectorAll('text')]
          .filter((text) => {
            const box = (text as SVGTextElement).getBBox();
            return box.x < 0 || box.y < 0 || box.x + box.width > viewBox.width || box.y + box.height > viewBox.height;
          })
          .map((text) => text.textContent ?? '');
        return { overlaps, outside, textOutside };
      });
    expect(await labelLayout()).toEqual({ overlaps: [], outside: [], textOutside: [] });
    expect(
      await page.evaluate(() =>
        Math.round(document.documentElement.scrollWidth - (window.visualViewport?.width ?? window.innerWidth)),
      ),
    ).toBeLessThanOrEqual(1);

    // Revealed and trained values keep the same identifiers while values update.
    await playground.getByTestId('np-step-forward').click();
    await playground.getByTestId('np-step-forward').click();
    await playground.getByTestId('np-train-one').click();
    await expect(svg.locator('[data-unit-id="H1"]')).toHaveAttribute('aria-label', /^H1 a .+; Hidden neuron H1, activation .+$/);
    await expect(svg.locator('[data-unit-id="O1"]')).toHaveAttribute('aria-label', /^O1 a .+; Output neuron O1, activation .+$/);
    await expect(svg.locator('[data-unit-id="H1"]')).toHaveAttribute('aria-pressed', 'true');

    // Dark theme keeps every label inside the viewBox without overlaps.
    await page
      .getByRole('navigation', { name: 'Workspace mobile' })
      .getByRole('button', { name: 'Switch to dark theme' })
      .click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await labelLayout()).toEqual({ overlaps: [], outside: [], textOutside: [] });

    // Desktop width keeps the same labels and no page overflow.
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(svg).toBeVisible();
    expect(await labelLayout()).toEqual({ overlaps: [], outside: [], textOutside: [] });
    expect(
      await page.evaluate(() =>
        Math.round(document.documentElement.scrollWidth - (window.visualViewport?.width ?? window.innerWidth)),
      ),
    ).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('M8 Signal Lab: runs multi-channel synthetic analysis with plots, spectra, and synthetic labels', async ({ page }) => {
    test.setTimeout(60_000);
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/waves');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' })).toBeVisible();
    await main.getByRole('button', { name: 'Signal Lab' }).click();
    await expect(main.getByTestId('signal-lab')).toBeVisible();
    await expect(main.getByTestId('signal-lab-synthetic-label')).toContainText('Not clinical EEG');

    await main.getByRole('button', { name: 'Run analysis' }).click();
    const results = main.getByTestId('signal-lab-results');
    await expect(results).toBeVisible({ timeout: 10_000 });
    await expect(results.getByTestId('signal-lab-waveform-plot')).toBeVisible();
    await expect(results.getByTestId('signal-lab-spectrum-plot')).toBeVisible();
    await expect(results.getByTestId('signal-lab-band-table')).toContainText('Weighted mix');
    await expect(results.getByTestId('signal-lab-noise-table')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
    expect(errors).toEqual([]);
  });

  test('M9 NeuroChallenges: validates a failed attempt, completes with real output, persists progress, and resets', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors = collectConsoleErrors(page);
    await page.goto('/challenges');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'NeuroChallenges' })).toBeVisible();
    const detail = main.getByTestId('challenge-detail');
    await expect(detail).toHaveAttribute('data-challenge-id', 'make-neuron-fire');

    await detail.getByTestId('run-challenge').click();
    await expect(detail.getByTestId('challenge-result')).toContainText('The neuron stayed below the firing target');
    await expect(detail.getByTestId('challenge-result')).toContainText('Actual: 0 spikes');

    const amplitude = detail.getByRole('spinbutton', { name: 'Constant current amplitude' });
    await amplitude.fill('2.5');
    await detail.getByTestId('run-challenge').click();
    const passed = detail.getByTestId('challenge-result');
    await expect(passed).toContainText('The neuron fires');
    await expect(passed).toContainText('Objective met');
    await expect(passed.getByTestId('challenge-solution')).toContainText(/2\.5 nA|R = 10 MΩ|D\./);

    const stored = await page.evaluate(() => localStorage.getItem('neuroverse.challenges'));
    expect(stored).toContain('make-neuron-fire');
    expect(stored).toContain('"passed":true');
    await page.reload();
    await expect(main.getByTestId('challenge-detail')).toContainText('Completed');
    await main.getByTestId('challenge-detail').getByTestId('reset-challenge').click();
    await expect(main.getByTestId('challenge-detail')).toContainText('Not started');
    expect(errors).toEqual([]);
  });

  test('M10–M12: designer protocol feeds Studio; Comparison Studio and Report Studio use stored results only', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectConsoleErrors(page);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/labs/discovery?tab=designer');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 2, name: 'Experiment Designer' })).toBeVisible();
    await expect(main.getByTestId('save-protocol')).toBeDisabled();

    await main.getByLabel('Protocol title').fill('E2E current amplitude protocol');
    await main.getByLabel('Research question').fill('How does current amplitude change LIF spike count?');
    await main.getByLabel(/Hypothesis or prediction/).fill('Higher current should increase spike count in this model.');
    await main.getByLabel('Independent variable').selectOption('currentAmplitude');
    await main.getByLabel(/^Minimum independent value/).fill('0');
    await main.getByLabel('Maximum independent value').fill('5');
    await main.getByLabel('Planned value for the studio preview').fill('3');
    await main.getByLabel('Dependent variable / output metric').fill('spikeCount');
    await main.getByLabel(/Planned analysis/).fill('Inspect spike count across the planned range.');
    await expect(main.getByTestId('save-protocol')).toBeEnabled();
    await main.getByTestId('save-protocol').click();
    await expect(main.getByTestId('protocol-entry')).toContainText('E2E current amplitude protocol');
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.protocols'))).toContain('E2E current amplitude protocol');

    await main.getByTestId('protocol-use-in-studio').click();
    await expect(main.getByTestId('discovery-studio')).toBeVisible();
    await expect(main.getByLabel('Experiment title')).toHaveValue('E2E current amplitude protocol');
    await expect(main.getByRole('spinbutton', { name: /^Current amplitude/ })).toHaveValue('3');
    await expect(main.getByTestId('studio-results')).toHaveCount(0);
    await main.getByLabel('Research question or hypothesis').fill('How does current amplitude change LIF spike count?');
    await main.getByTestId('run-experiment').click();
    await expect(main.getByTestId('studio-results')).toBeVisible();
    await main.getByTestId('save-experiment').click();
    await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();

    await createLifExperiment(page, 'E2E amplitude four', 4);

    await main.getByRole('button', { name: 'Parameter Lab' }).click();
    await expect(main.getByRole('heading', { level: 2, name: 'Parameter Lab' })).toBeVisible();
    await main.getByLabel(/^Minimum/).fill('1');
    await main.getByLabel(/^Maximum/).fill('5');
    await main.getByLabel('Number of sweep points').fill('3');
    await main.getByTestId('run-sweep').click();
    await expect(main.getByTestId('sweep-results')).toBeVisible({ timeout: 10_000 });
    await main.getByTestId('save-sweep').click();
    await expect(main.getByText('Saved to sweep library')).toBeVisible();

    await main.getByRole('button', { name: 'Compare' }).click();
    await expect(main.getByRole('heading', { level: 2, name: 'Comparison Studio' })).toBeVisible();
    const expSelectA = main.getByLabel('Record A');
    await expSelectA.selectOption({ index: 1 });
    await main.getByLabel('Record B').selectOption({ index: 2 });
    await expect(main.getByTestId('comparison-studio-result')).toContainText(/Same model and version/);
    await expect(main.getByTestId('comparison-studio-result')).toContainText('Derived numeric summary deltas');

    await main.getByRole('button', { name: 'Parameter sweeps' }).click();
    await expect(main.getByText(/Run and save at least two sweeps/)).toBeVisible();

    await main.getByRole('button', { name: 'Report Studio' }).click();
    await expect(main.getByRole('heading', { level: 2, name: 'Research Report Studio' })).toBeVisible();
    await main.getByLabel(/^Experiment \(required\)/).selectOption({ index: 1 });
    await main.getByLabel(/^Research protocol \(optional\)/).selectOption({ index: 1 });
    await main.getByLabel(/^Comparison experiment \(optional\)/).selectOption({ index: 1 });
    await main.getByLabel(/Current amplitude sweep/).check();
    await main.getByLabel(/Analyst notes/).fill('Higher current coincided with more spikes in this model.');
    const report = main.getByTestId('experiment-report');
    await expect(report).toBeVisible();
    for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K']) {
      await expect(report.getByRole('heading', { level: 2, name: new RegExp(`^${letter}\\.`) })).toBeVisible();
    }
    await expect(report).toContainText('Derived section');
    await expect(report).toContainText('Higher current coincided with more spikes');

    const [download] = await Promise.all([page.waitForEvent('download'), main.getByTestId('research-report-download').click()]);
    const path = await download.path();
    const markdown = await readFile(path!, 'utf8');
    expect(markdown).toContain('## A. Experiment identity');
    expect(markdown).toContain('## H. Research protocol');
    expect(markdown).toContain('## I. Comparison and derived statistics');
    expect(markdown).toContain('## J. Related parameter sweeps');
    expect(markdown).toContain('## K. Analyst notes (interpretation, not observation)');

    await main.getByTestId('research-report-export-json').click();
    await expect(main.getByTestId('report-studio-feedback')).toContainText(/Extended research JSON exported/);
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
    expect(errors).toEqual([]);
  });

  test('M13 NEUROATLAS keyboard region navigation works in the browser', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neuroscape');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Brain Anatomy Explorer' })).toBeVisible();
    const frontal = main.getByTestId('ns-region-option-frontal');
    await frontal.focus();
    await page.keyboard.press('ArrowDown');
    await expect(main.getByTestId('ns-region-option-parietal')).toHaveAttribute('aria-pressed', 'true');
    await expect(main.getByTestId('ns-region-name')).toContainText('Parietal lobe');
    await page.keyboard.press('End');
    await expect(main.getByTestId('ns-region-option-basal-ganglia')).toHaveAttribute('aria-pressed', 'true');
    await main.getByTestId('ns-connection-type-filter-functional-association').click();
    await expect(main.locator('[data-testid^="ns-connection-item-"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('responsive and theme QA: no horizontal overflow at 360/390/430/768/1280 across new experiences', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectConsoleErrors(page);
    const routes = [
      '/labs/discovery?tab=parameter',
      '/labs/discovery?tab=designer',
      '/labs/discovery?tab=compare',
      '/labs/discovery?tab=report-studio',
      '/challenges',
      '/labs/neuroscape',
    ];
    for (const width of [360, 390, 430, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of routes) {
        await gotoReady(page, route, page.getByRole('main'), errors);
        const overflow = await horizontalOverflow(page);
        expect(overflow, `${route} at ${width}px`).toBeLessThanOrEqual(1);
      }
    }
    const darkTheme = page.getByRole('button', { name: 'Dark theme' });
    await gotoReady(page, '/labs/discovery?tab=parameter', darkTheme, errors);
    await darkTheme.click();
    await expect(darkTheme).toHaveAttribute('aria-pressed', 'true');
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    await gotoReady(page, '/labs/discovery?tab=parameter', darkTheme, errors);
    await expect(darkTheme).toHaveAttribute('aria-pressed', 'true');
    expect(errors).toEqual([]);
  });
});
