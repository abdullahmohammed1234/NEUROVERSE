import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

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
  await fillIdentity(page, title, 'How does the configuration change the model output?');
  await main.getByRole('radio', { name: /Leaky integrate-and-fire/i }).check();
  await main.getByRole('spinbutton', { name: /^Current amplitude/ }).fill(String(amplitude));
  await main.getByTestId('run-experiment').click();
  await expect(main.getByTestId('studio-results')).toBeVisible();
  await main.getByTestId('save-experiment').click();
  await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();
}

async function createDdmExperiment(page: Page, title: string, trials: number): Promise<void> {
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'New experiment' }).click();
  await fillIdentity(page, title, 'How does the configuration change the model output?');
  await main.getByRole('radio', { name: /Drift diffusion/i }).check();
  await main.getByRole('spinbutton', { name: /^Trials/ }).fill(String(trials));
  await main.getByTestId('run-experiment').click();
  await expect(main.getByTestId('studio-results')).toBeVisible();
  await main.getByTestId('save-experiment').click();
  await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();
}

test.describe('NEUROVERSE M5 · DISCOVERY', () => {
  test('configures LIF through the real schema, validates, runs, saves, and produces a Markdown/print report', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = collectConsoleErrors(page);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/labs/discovery');

    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Experiment Studio' })).toBeVisible();
    await expect(main.getByTestId('discovery-workspace')).toBeVisible();
    await expect(main.getByText('Available · M5')).toBeVisible();
    await expect(main.getByText('10 registered models · NEUROSCAPE excluded')).toBeVisible();
    await expect(main.getByRole('radio')).toHaveCount(10);
    await expect(main.getByRole('radio', { name: /NEUROSCAPE/ })).toHaveCount(0);
    await expect(main.getByTestId('run-experiment')).toBeDisabled();

    await fillIdentity(page, 'E2E LIF amplitude sweep', 'Does a larger current amplitude increase LIF firing rate?');
    await main.getByRole('radio', { name: /Leaky integrate-and-fire/i }).check();
    const amplitude = main.getByRole('spinbutton', { name: /^Current amplitude/ });
    await expect(amplitude).toHaveValue('2');
    await amplitude.fill('6');

    // Invalid threshold blocks Run and explains the problem.
    const threshold = main.getByRole('spinbutton', { name: /^Spike threshold/ });
    await threshold.fill('-70');
    await expect(main.getByTestId('validation-errors')).toContainText(/Threshold must be greater than/);
    await expect(main.getByTestId('run-experiment')).toBeDisabled();
    await threshold.fill('-55');
    await expect(main.getByTestId('validation-errors')).toHaveCount(0);
    await expect(main.getByTestId('run-experiment')).toBeEnabled();

    await main.getByTestId('run-experiment').click();
    const results = main.getByTestId('studio-results');
    await expect(results).toBeVisible();
    await expect(main.getByTestId('studio-status')).toContainText(/Simulation complete: .* ran with \d+ steps/);
    await expect(results).toContainText('Engine output');
    await expect(results).toContainText('Spike count');
    await expect(results).toContainText('Grounded interpretation');
    await expect(main.getByTestId('save-experiment')).toBeEnabled();

    // Nothing is stored until Save experiment; per-lab history stays untouched.
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
    await main.getByTestId('save-experiment').click();
    await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();
    await expect(main.getByTestId('save-experiment')).toBeDisabled();
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.experiments'))).toContain(
      'E2E LIF amplitude sweep',
    );
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();

    // Saved experiment opens a full A–G report built from stored values.
    await main.getByTestId('open-report').click();
    await expect(page).toHaveURL(/\/labs\/discovery\?tab=report&experiment=exp-/);
    const report = main.getByTestId('experiment-report');
    await expect(report).toBeVisible();
    for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
      await expect(report.getByRole('heading', { level: 2, name: new RegExp(`^${letter}\\.`) })).toBeVisible();
    }
    await expect(report).toContainText('E2E LIF amplitude sweep');
    await expect(report).toContainText('Observation vs interpretation');
    await expect(report).toContainText('not a peer-reviewed research paper');
    await expect(report).toContainText('Spike count');
    await expect(report).toContainText('Hodgkin, A. L.');

    // Explicit recomputation on the report runs the current engine and reports agreement.
    await main.getByRole('button', { name: 'Recompute & check summary' }).click();
    await expect(main.getByTestId('report-recompute-notice')).toContainText(/agrees with the stored summary/);
    await expect(report).toContainText('Recomputed in this build');

    // Markdown download.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      main.getByTestId('report-download-markdown').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/-exp-[a-z0-9-]+\.md$/);
    const markdownPath = await download.path();
    const markdown = await readFile(markdownPath!, 'utf8');
    expect(markdown).toContain('# E2E LIF amplitude sweep');
    expect(markdown).toContain('## A. Experiment identity');
    expect(markdown).toContain('not a peer-reviewed research paper');
    await expect(main.getByText('Markdown report downloaded.')).toBeVisible();

    // Copy Markdown.
    await main.getByTestId('report-copy-markdown').click();
    await expect(main.getByText('Markdown report copied to the clipboard.')).toBeVisible();
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain('# E2E LIF amplitude sweep');

    // Print / Save PDF uses window.print and hides application chrome in print media.
    await page.evaluate(() => {
      const holder = window as unknown as { __nvPrinted?: number };
      holder.__nvPrinted = 0;
      window.print = () => {
        holder.__nvPrinted = (holder.__nvPrinted ?? 0) + 1;
      };
    });
    await main.getByTestId('report-print').click();
    await expect(main.getByText(/Opening the browser print dialog/)).toBeVisible();
    expect(
      await page.evaluate(() => (window as unknown as { __nvPrinted?: number }).__nvPrinted),
    ).toBe(1);

    await page.emulateMedia({ media: 'print' });
    await expect(main.locator('#experiment-report-print')).toBeVisible();
    await expect(main.locator('#experiment-report-print header')).toBeVisible();
    await expect(main.locator('#experiment-report-print footer')).toBeVisible();
    await expect(page.locator('header.sticky')).toBeHidden();
    await expect(main.locator('[data-print-hide]').first()).toBeHidden();
    await page.emulateMedia({ media: 'screen' });

    // Saved report survives a reload from the local experiment library.
    await page.reload();
    await expect(main.getByTestId('experiment-report')).toContainText('E2E LIF amplitude sweep');
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
    expect(errors).toEqual([]);
  });

  test('a seeded DDM run records seeded provenance, reports warnings, and exports a versioned envelope', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/discovery');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Experiment Studio' })).toBeVisible();

    await fillIdentity(page, 'E2E seeded DDM run', 'How do the seeded DDM defaults behave on this runtime?');
    await main.getByRole('radio', { name: /Drift diffusion/i }).check();
    await main.getByRole('spinbutton', { name: /^Trials/ }).fill('20');
    await expect(main.getByTestId('seed-summary')).toContainText(/Seeded randomness is active/);
    await main.getByTestId('run-experiment').click();
    const results = main.getByTestId('studio-results');
    await expect(results).toBeVisible();
    await expect(results).toContainText('Grounded interpretation');
    await main.getByTestId('save-experiment').click();
    await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();

    await main.getByTestId('open-report').click();
    const report = main.getByTestId('experiment-report');
    await expect(report).toBeVisible();
    await expect(report.getByText('Executed in this build').first()).toBeVisible();
    await expect(main.getByTestId('report-warnings')).toContainText(
      /Seeded runs are designed to repeat on the same runtime/,
    );

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      main.getByTestId('report-export-json').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.json$/);
    const exportPath = await download.path();
    const envelope = JSON.parse(await readFile(exportPath!, 'utf8')) as {
      format: string;
      exportSchemaVersion: number;
      exportedAt: string;
      application: { name: string; version: string };
      engineSpecVersion: string;
      experiment: {
        schemaVersion: number;
        modelId: string;
        modelVersion: string;
        laboratoryId: string;
        randomness: string;
        seed: number;
        parameters: { trialCount: number; seed: number };
        execution: { status: string; appVersion: string; engineVersion: string };
      };
    };
    expect(envelope.format).toBe('neuroverse.experiment');
    expect(envelope.exportSchemaVersion).toBe(1);
    expect(Date.parse(envelope.exportedAt)).not.toBeNaN();
    expect(envelope.application).toEqual({ name: 'NEUROVERSE', version: '1.0.0' });
    expect(envelope.engineSpecVersion).toBe('0.2.0');
    expect(envelope.experiment.schemaVersion).toBe(1);
    expect(envelope.experiment.modelId).toBe('cognition-ddm');
    expect(envelope.experiment.modelVersion).toBe('1.0.0');
    expect(envelope.experiment.laboratoryId).toBe('cognition');
    expect(envelope.experiment.randomness).toBe('seeded');
    expect(envelope.experiment.seed).toBe(42);
    expect(envelope.experiment.parameters).toMatchObject({ trialCount: 20, seed: 42 });
    expect(envelope.experiment.execution).toMatchObject({
      status: 'completed',
      appVersion: '1.0.0',
      engineVersion: '0.2.0',
    });
    expect(errors).toEqual([]);
  });

  test('library: search, filter, sort, compatible and incompatible compare, export, import, recompute, archive, duplicate, and delete', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = collectConsoleErrors(page);
    const scratch = await mkdtemp(join(tmpdir(), 'neuroverse-e2e-'));
    try {
      await page.goto('/labs/discovery');
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { level: 1, name: 'Experiment Studio' })).toBeVisible();

      await createLifExperiment(page, 'LIF amplitude 4', 4);
      await createLifExperiment(page, 'LIF amplitude 6', 6);
      await createDdmExperiment(page, 'DDM trials check', 20);
      await main.getByRole('button', { name: 'View in library' }).click();

      const library = main.getByTestId('discovery-library');
      await expect(library).toBeVisible();
      await expect(library).toContainText('3 of 24 local experiments saved in this browser');
      await expect(library.getByTestId('library-entry')).toHaveCount(3);

      // Search.
      await library.getByLabel('Search', { exact: true }).fill('DDM');
      await expect(library.getByTestId('library-entry')).toHaveCount(1);
      await expect(library.getByTestId('library-entry')).toContainText('DDM trials check');
      await library.getByLabel('Search', { exact: true }).fill('');

      // Laboratory filter, then clear filters.
      await library.getByLabel('Filter by laboratory').selectOption('cognition');
      await expect(library.getByTestId('library-entry')).toHaveCount(1);
      await library.getByRole('button', { name: 'Clear filters' }).click();
      await expect(library.getByTestId('library-entry')).toHaveCount(3);

      // Sort by title.
      await library.getByLabel('Sort').selectOption('title');
      expect(await library.getByTestId('library-entry').locator('h3').allTextContents()).toEqual([
        'DDM trials check',
        'LIF amplitude 4',
        'LIF amplitude 6',
      ]);

      const entryFor = (title: string) =>
        library.getByTestId('library-entry').filter({ hasText: title });

      // Compatible same-model comparison shows actual values and differing configuration.
      await entryFor('LIF amplitude 4').getByTestId('compare-toggle').click();
      await entryFor('LIF amplitude 6').getByTestId('compare-toggle').click();
      const comparison = library.getByTestId('library-comparison');
      await expect(comparison).toBeVisible();
      await expect(comparison).toContainText(/Same model and version · v1\.0\.0/);
      await expect(comparison).toContainText('Differing configuration');
      await expect(comparison).toContainText(/Current amplitude/);
      await library.getByRole('button', { name: 'Clear selection' }).click();

      // Incompatible cross-model comparison is refused with an explanation.
      await entryFor('LIF amplitude 4').getByTestId('compare-toggle').click();
      await entryFor('DDM trials check').getByTestId('compare-toggle').click();
      const incompatible = library.getByTestId('comparison-incompatible');
      await expect(incompatible).toBeVisible();
      await expect(incompatible).toContainText(/Different models have different parameters, units, and output definitions/);
      await library.getByRole('button', { name: 'Clear selection' }).click();

      // Export JSON from the library.
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        entryFor('LIF amplitude 4').getByTestId('export-experiment').click(),
      ]);
      expect(download.suggestedFilename()).toMatch(/\.json$/);
      const exportedPath = await download.path();
      const exportedText = await readFile(exportedPath!, 'utf8');
      const exportedEnvelope = JSON.parse(exportedText) as {
        format: string;
        experiment: { id: string; title: string; modelId: string };
      };
      expect(exportedEnvelope.format).toBe('neuroverse.experiment');
      expect(exportedEnvelope.experiment.title).toBe('LIF amplitude 4');
      await expect(library.getByTestId('library-feedback')).toContainText(/Exported/);

      // Delete asks for confirmation; cancel keeps the record, confirm removes it.
      await entryFor('DDM trials check').getByTestId('delete-experiment').click();
      const confirmation = entryFor('DDM trials check').getByTestId('delete-confirmation');
      await expect(confirmation).toBeVisible();
      await confirmation.getByRole('button', { name: 'Cancel' }).click();
      await expect(library.getByTestId('delete-confirmation')).toHaveCount(0);
      await entryFor('DDM trials check').getByTestId('delete-experiment').click();
      await library.getByTestId('confirm-delete').click();
      await expect(library.getByTestId('library-entry')).toHaveCount(2);
      await expect(library.getByTestId('library-feedback')).toContainText(/Deleted/);
      await expect(library.getByTestId('library-entry').filter({ hasText: 'DDM trials check' })).toHaveCount(0);

      // Import the exported file: validated as data, labelled imported, never auto-executed.
      const fileInput = library.getByLabel('Import experiment JSON file');
      const validPath = join(scratch, 'valid.json');
      await writeFile(validPath, exportedText, 'utf8');
      await fileInput.setInputFiles(validPath);
      await expect(library.getByTestId('library-feedback')).toContainText(
        /Imported “LIF amplitude 4” as stored results\. Nothing was executed automatically/,
      );
      await expect(library.getByTestId('library-entry')).toHaveCount(3);
      expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
      const importedEntry = library.getByTestId('library-entry').filter({ hasText: 'Imported · not recomputed' });
      await expect(importedEntry).toHaveCount(1);
      await expect(importedEntry).toContainText(/Imported stored results/);
      const importedId = await importedEntry.getAttribute('data-experiment-id');
      expect(importedId).toBeTruthy();

      // Explicit Recompute runs the current engine and reports agreement.
      await importedEntry.getByTestId('recompute-experiment').click();
      await expect(library.getByTestId('library-feedback')).toContainText(/agrees with the stored summary/);
      const recomputedEntry = library.locator(
        `[data-testid="library-entry"][data-experiment-id="${importedId}"]`,
      );
      await expect(recomputedEntry.getByText('Recomputed', { exact: true })).toBeVisible();
      expect(
        await page.evaluate(
          (id) => {
            const raw = localStorage.getItem('neuroverse.experiments');
            if (!raw) return null;
            const parsed = JSON.parse(raw) as { state?: { experiments?: { id: string; origin?: string }[] } };
            return parsed.state?.experiments?.find((item) => item.id === id)?.origin ?? null;
          },
          importedId!,
        ),
      ).toBe('recomputed');

      // Malformed JSON is rejected with explicit errors and nothing is stored.
      const badPath = join(scratch, 'bad.json');
      await writeFile(badPath, JSON.stringify({ format: 'neuroverse.experiment' }), 'utf8');
      await fileInput.setInputFiles(badPath);
      await expect(library.getByTestId('import-errors')).toContainText(/Unsupported export schema version/);
      await expect(library.getByTestId('library-entry')).toHaveCount(3);

      // Unavailable model version is preserved as archived; recompute and duplicate are disabled.
      const archivedEnvelope = JSON.parse(exportedText) as {
        experiment: {
          id: string;
          title: string;
          modelId: string;
          modelVersion: string;
          laboratoryId: string;
        };
      };
      archivedEnvelope.experiment.id = 'exp-archived-e2e';
      archivedEnvelope.experiment.title = 'Archived legacy record';
      archivedEnvelope.experiment.modelId = 'legacy-model';
      archivedEnvelope.experiment.modelVersion = '9.9.9';
      archivedEnvelope.experiment.laboratoryId = 'legacy';
      const archivedPath = join(scratch, 'archived.json');
      await writeFile(archivedPath, JSON.stringify(archivedEnvelope, null, 2), 'utf8');
      await fileInput.setInputFiles(archivedPath);
      await expect(library.getByTestId('library-feedback')).toContainText(/archived data/);
      await expect(library.getByTestId('library-entry')).toHaveCount(4);
      const archivedEntry = entryFor('Archived legacy record');
      await expect(archivedEntry.getByText('Archived', { exact: true })).toBeVisible();
      await expect(archivedEntry.getByTestId('recompute-experiment')).toBeDisabled();
      await expect(archivedEntry.getByTestId('duplicate-experiment')).toBeDisabled();
      await expect(archivedEntry).toContainText(/is not available in this build, so the record is archived/i);

      // Archived report keeps the stored values and states that they cannot be reproduced here.
      await archivedEntry.getByTestId('open-experiment').click();
      const report = main.getByTestId('experiment-report');
      await expect(report).toBeVisible();
      await expect(report.getByText('Archived record', { exact: true })).toBeVisible();
      await expect(main.getByTestId('report-warnings')).toContainText(/cannot be recomputed/i);
      await expect(report).toContainText(
        'Archived record: the model version is unavailable in this build, so stored results cannot be reproduced here.',
      );
      await expect(main.getByRole('button', { name: 'Recompute & check summary' })).toHaveCount(0);

      // Duplicate configuration loads an unsaved copy into the studio without results.
      await main.locator('nav[aria-label="DISCOVERY sections"]').getByRole('button', { name: 'Library', exact: true }).click();
      const libraryAgain = main.getByTestId('discovery-library');
      await expect(libraryAgain).toBeVisible();
      await libraryAgain
        .getByTestId('library-entry')
        .filter({ hasText: 'LIF amplitude 4' })
        .first()
        .getByTestId('duplicate-experiment')
        .click();
      const studio = main.getByTestId('discovery-studio');
      await expect(studio).toBeVisible();
      await expect(main.getByLabel('Experiment title')).toHaveValue('LIF amplitude 4 (copy)');
      await expect(main.getByTestId('studio-status')).toContainText(/Configuration duplicated from “LIF amplitude 4”/);
      await expect(main.getByTestId('studio-results')).toHaveCount(0);
      await expect(main.getByRole('spinbutton', { name: /^Current amplitude/ })).toHaveValue('4');
      expect(
        await page.evaluate(() => {
          const raw = localStorage.getItem('neuroverse.experiments');
          if (!raw) return 0;
          const parsed = JSON.parse(raw) as { state?: { experiments?: unknown[] } };
          return parsed.state?.experiments?.length ?? 0;
        }),
      ).toBe(4);
      expect(errors).toEqual([]);
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });
});

test.describe('NEUROVERSE M5 · NEUROGUIDE', () => {
  test('opens from the laboratory index, covers models, labs, NEUROSCAPE atlas and references, and loads no model or 3D chunks', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = collectConsoleErrors(page);
    const requested: string[] = [];
    page.on('request', (request) => requested.push(request.url()));

    await page.goto('/laboratories');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: /Ten laboratories\./ })).toBeVisible();
    await main.getByRole('link', { name: 'Open NEUROGUIDE workspace' }).click();
    await expect(page).toHaveURL(/\/labs\/neuroguide$/);
    await expect(main.getByRole('heading', { level: 1, name: 'Scientific Companion' })).toBeVisible();
    const workspace = main.getByTestId('neuroguide-workspace');
    await expect(workspace).toBeVisible();
    await expect(workspace.getByText('Available · M5')).toBeVisible();
    await expect(workspace.getByText('10 model guides')).toBeVisible();
    await expect(workspace.getByText('10 laboratory guides')).toBeVisible();
    await expect(workspace.getByText(/\d+ verified references/)).toBeVisible();

    const modelItems = workspace.getByTestId('neuroguide-model-item');
    await expect(modelItems).toHaveCount(10);
    const detail = workspace.getByTestId('neuroguide-model-detail');
    for (const heading of [
      '01 · Concept',
      '02 · Mathematical formulation & variables',
      '03 · Model assumptions',
      '04 · Numerical method',
      '05 · Outputs and how to read them',
      '06 · Configurable parameters',
      '07 · Limitations · what the model does not represent',
      '08 · Scientific references',
    ]) {
      await expect(detail.getByRole('heading', { level: 2, name: heading })).toBeVisible();
    }
    await expect(detail.getByTestId('neuroguide-parameter-list').locator('[data-parameter-key]').first()).toBeVisible();
    await expect(detail.locator('a[href^="https://doi.org/"]').first()).toBeVisible();

    // Model search narrows the index; selecting a guide updates the detail.
    await workspace.getByLabel('Search model guides').fill('Hopfield');
    await expect(modelItems).toHaveCount(1);
    await expect(workspace.getByText('1 of 10 registered models')).toBeVisible();
    await modelItems.first().click();
    await expect(detail).toHaveAttribute('data-model-id', 'memora-hopfield');
    await expect(detail.getByRole('heading', { level: 2, name: /Hopfield/i })).toBeVisible();
    await expect(detail.getByRole('link', { name: 'Run this model in DISCOVERY' })).toHaveAttribute('href', '/labs/discovery');
    await workspace.getByLabel('Search model guides').fill('no-such-model-xyz');
    await expect(workspace.getByText(/No model guide matches this search/)).toBeVisible();
    await workspace.getByLabel('Search model guides').fill('');
    await expect(modelItems).toHaveCount(10);

    // Laboratory concepts: ten labs, contextual questions for NEUROGENESIS.
    await workspace.getByTestId('neuroguide-tab-labs').click();
    await expect(workspace.getByTestId('neuroguide-lab-item')).toHaveCount(10);
    await workspace.locator('[data-testid="neuroguide-lab-item"][data-lab-id="neurogenesis"]').click();
    const labDetail = workspace.getByTestId('neuroguide-lab-detail');
    await expect(labDetail).toHaveAttribute('data-lab-id', 'neurogenesis');
    await expect(labDetail.getByRole('heading', { level: 2, name: 'NEUROGENESIS' })).toBeVisible();
    await expect(
      labDetail.getByRole('heading', { level: 3, name: /What is the membrane time constant\?/ }),
    ).toBeVisible();
    await expect(labDetail).toContainText('docs/science/lif-neuron-model.md');

    // NEUROSCAPE atlas uses the real anatomy registry.
    await workspace.getByTestId('neuroguide-tab-atlas').click();
    const atlas = workspace.getByTestId('neuroscape-guide');
    await expect(atlas).toBeVisible();
    await expect(atlas).toContainText(/10 brain\s+regions and 18 connections/);
    const regionsSection = atlas
      .locator('section')
      .filter({ has: page.getByRole('heading', { level: 2, name: 'Regions', exact: true }) });
    await expect(regionsSection.getByRole('button')).toHaveCount(10);
    await regionsSection.getByRole('button', { name: /Hippocampus/ }).click();
    const regionDetail = atlas.getByTestId('region-detail');
    await expect(regionDetail.getByRole('heading', { level: 2, name: 'Hippocampus' })).toBeVisible();
    await expect(regionDetail).toContainText('not a single "memory centre"');
    const connectionsSection = atlas
      .locator('section')
      .filter({ has: page.getByRole('heading', { level: 2, name: 'Connections', exact: true }) });
    await expect(connectionsSection.getByRole('button')).toHaveCount(18);

    // Direct link to a connection: type, endpoints, and verified DOI references.
    await page.goto('/labs/neuroguide?connection=basal-ganglia-to-thalamus');
    const workspace2 = main.getByTestId('neuroguide-workspace');
    await expect(workspace2.getByRole('heading', { level: 1, name: 'Scientific Companion' })).toBeVisible();
    const atlas2 = workspace2.getByTestId('neuroscape-guide');
    const connectionDetail = atlas2.getByTestId('connection-detail');
    await expect(connectionDetail).toBeVisible();
    await expect(connectionDetail).toContainText('basal-ganglia-to-thalamus');
    await expect(connectionDetail.locator('a[href^="https://doi.org/"]').first()).toBeVisible();
    await connectionDetail.getByRole('button', { name: 'Thalamus', exact: true }).click();
    await expect(atlas2.getByTestId('region-detail').getByRole('heading', { level: 2, name: 'Thalamus' })).toBeVisible();

    // Verified references: grouped, searchable, no invented entries.
    await workspace2.getByTestId('neuroguide-tab-references').click();
    const references = workspace2.getByTestId('neuroguide-references');
    await expect(references).toBeVisible();
    await expect(references).toContainText(/\d+ of \d+ entries shown/);
    await expect(references.getByRole('heading', { level: 2, name: 'Research literature' })).toBeVisible();
    await expect(references.getByRole('heading', { level: 2, name: 'Books & reference texts' })).toBeVisible();
    const referenceSearch = references.getByLabel('Search verified references');
    await referenceSearch.fill('Hodgkin');
    await expect(references).toContainText(/1 of \d+ entries shown/);
    await expect(references).toContainText('A quantitative description of membrane current');
    await expect(references.locator('a[href="https://doi.org/10.1113/jphysiol.1952.sp004764"]')).toBeVisible();
    await referenceSearch.fill('no-such-reference-xyz');
    await expect(references).toContainText(/No reference matches this search/);
    await referenceSearch.fill('');

    // Chunk isolation: NEUROGUIDE loads only its own workspace, guide data, and registries.
    const guideSources = requested.filter((url) => url.includes('/src/'));
    expect(
      guideSources.some((url) => url.includes('/src/laboratories/neuroguide/NeuroguideWorkspace.tsx')),
    ).toBe(true);
    expect(
      guideSources.filter((url) =>
        /\/src\/laboratories\/(neurogenesis|memora|neurosynth|cognition|waves|neuropath|neuroscape|neurochem|discovery)\//.test(
          url,
        ),
      ),
    ).toEqual([]);
    expect(requested.some((url) => /three/i.test(url))).toBe(false);
    expect(guideSources.filter((url) => /BrainViewer3D|NeuronSpatialView/.test(url))).toEqual([]);

    // DISCOVERY loads only its own workspace, the experiment layer, and engine modules — no lab workspace or 3D chunk.
    requested.length = 0;
    await page.goto('/labs/discovery');
    await expect(main.getByRole('heading', { level: 1, name: 'Experiment Studio' })).toBeVisible();
    const discoverySources = requested.filter((url) => url.includes('/src/'));
    expect(
      discoverySources.some((url) => url.includes('/src/laboratories/discovery/DiscoveryWorkspace.tsx')),
    ).toBe(true);
    expect(
      discoverySources.filter((url) =>
        /\/src\/laboratories\/(neurogenesis|memora|neurosynth|cognition|waves|neuropath|neuroscape|neurochem|neuroguide)\//.test(
          url,
        ),
      ),
    ).toEqual([]);
    expect(discoverySources.filter((url) => /BrainViewer3D|NeuronSpatialView/.test(url))).toEqual([]);
    expect(requested.some((url) => /three/i.test(url))).toBe(false);
    expect(errors).toEqual([]);
  });

  test('contextual Guide links open the current laboratory and are hidden inside NEUROGUIDE', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neurogenesis');
    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' }),
    ).toBeVisible();
    const guideLink = page.getByRole('link', { name: 'Open the NEUROGUIDE guide for NEUROGENESIS' });
    await expect(guideLink).toHaveAttribute('href', '/labs/neuroguide?lab=neurogenesis');
    await guideLink.click();
    await expect(page).toHaveURL(/\/labs\/neuroguide\?lab=neurogenesis$/);
    const workspace = main.getByTestId('neuroguide-workspace');
    await expect(workspace.getByRole('heading', { level: 1, name: 'Scientific Companion' })).toBeVisible();
    const labDetail = workspace.getByTestId('neuroguide-lab-detail');
    await expect(labDetail).toHaveAttribute('data-lab-id', 'neurogenesis');
    await expect(labDetail.getByRole('heading', { level: 2, name: 'NEUROGENESIS' })).toBeVisible();
    await expect(labDetail.getByRole('heading', { level: 3, name: /Why does a neuron spike\?/ })).toBeVisible();
    await expect(labDetail.getByRole('link', { name: /Open NEUROGENESIS workspace/i })).toHaveAttribute(
      'href',
      '/labs/neurogenesis',
    );
    await expect(page.getByRole('link', { name: /Open the NEUROGUIDE guide for/ })).toHaveCount(0);

    await page.goto('/labs/discovery');
    await expect(
      page.getByRole('link', { name: 'Open the NEUROGUIDE guide for DISCOVERY' }),
    ).toHaveAttribute('href', '/labs/neuroguide?lab=discovery');
    await expect(
      main.getByRole('link', { name: 'Read the DISCOVERY guide in NEUROGUIDE' }),
    ).toHaveAttribute('href', '/labs/neuroguide?lab=discovery');
    expect(errors).toEqual([]);
  });

  test('supports keyboard navigation, the skip link, and light/dark themes', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/labs/discovery');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Experiment Studio' })).toBeVisible();

    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Skip to content' });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();

    const lifRadio = main.getByRole('radio', { name: /Leaky integrate-and-fire/i });
    await lifRadio.focus();
    await page.keyboard.press('Space');
    await expect(lifRadio).toBeChecked();
    await expect(main.getByRole('spinbutton', { name: /^Current amplitude/ })).toBeVisible();

    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    await page.goto('/labs/neuroguide');
    await expect(main.getByRole('heading', { level: 1, name: 'Scientific Companion' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(main.getByTestId('neuroguide-workspace')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
});

// M5 responsive matrix: phones (360, 390, 430), tablet (768), and desktop (1280).
for (const width of [360, 390, 430, 768, 1280]) {
  test.describe(`NEUROVERSE M5 · responsive ${width}px`, () => {
    test.use({ viewport: { width, height: width < 768 ? 800 : 900 } });

    test(`DISCOVERY and NEUROGUIDE stay inside the viewport at ${width}px`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = collectConsoleErrors(page);
      const assertNoOverflow = async (label: string) => {
        const overflow = await horizontalOverflow(page);
        expect(overflow, `${label} at ${width}px`).toBeLessThanOrEqual(1);
      };

      await page.goto('/labs/discovery');
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { level: 1, name: 'Experiment Studio' })).toBeVisible();
      await expect(main.getByTestId('discovery-studio')).toBeVisible();
      await assertNoOverflow('DISCOVERY studio empty');

      await fillIdentity(page, `Width ${width} LIF`, 'Does the configuration change the output?');
      await main.getByRole('radio', { name: /Leaky integrate-and-fire/i }).check();
      await assertNoOverflow('DISCOVERY studio configured');
      await main.getByTestId('run-experiment').click();
      const results = main.getByTestId('studio-results');
      await expect(results).toBeVisible();
      await assertNoOverflow('DISCOVERY studio results');
      await main.getByTestId('save-experiment').click();
      await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();
      await main.getByTestId('open-report').click();
      const report = main.getByTestId('experiment-report');
      await expect(report).toBeVisible();
      await assertNoOverflow('DISCOVERY report');
      await page.emulateMedia({ media: 'print' });
      await expect(main.locator('#experiment-report-print')).toBeVisible();
      await expect(page.locator('header.sticky')).toBeHidden();
      await page.emulateMedia({ media: 'screen' });

      await page.goto('/labs/neuroguide');
      const workspace = main.getByTestId('neuroguide-workspace');
      await expect(main.getByRole('heading', { level: 1, name: 'Scientific Companion' })).toBeVisible();
      await expect(workspace).toBeVisible();
      await assertNoOverflow('NEUROGUIDE model guides');
      await workspace.getByTestId('neuroguide-tab-labs').click();
      await workspace.locator('[data-testid="neuroguide-lab-item"][data-lab-id="neurogenesis"]').click();
      await expect(workspace.getByTestId('neuroguide-lab-detail')).toHaveAttribute('data-lab-id', 'neurogenesis');
      await assertNoOverflow('NEUROGUIDE laboratory concepts');
      await workspace.getByTestId('neuroguide-tab-atlas').click();
      const atlas = workspace.getByTestId('neuroscape-guide');
      await expect(atlas).toBeVisible();
      await atlas.getByRole('button', { name: /Hippocampus/ }).first().click();
      await expect(atlas.getByTestId('region-detail')).toBeVisible();
      await assertNoOverflow('NEUROGUIDE atlas');
      await workspace.getByTestId('neuroguide-tab-references').click();
      await expect(workspace.getByTestId('neuroguide-references')).toBeVisible();
      await assertNoOverflow('NEUROGUIDE references');

      expect(errors).toEqual([]);
    });
  });
}
