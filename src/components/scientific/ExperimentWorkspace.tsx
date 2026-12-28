import type { ReactNode } from 'react';

interface RegionHeadingProps {
  id: string;
  index: string;
  title: string;
  aside?: ReactNode;
}

export function RegionHeading({ id, index, title, aside }: RegionHeadingProps) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
      <h2 id={id} className="label-mono flex items-baseline gap-2.5 text-muted">
        <span className="text-orange-text">{index}</span>
        <span>{title}</span>
      </h2>
      {aside}
    </div>
  );
}

interface ExperimentWorkspaceProps {
  eyebrow: string;
  title: string;
  description: string;
  /** Experiment status labels, for example "Available · M1" and "Deterministic model". */
  status: ReactNode;
  /** Run, pause, reset, and other action positions. Disabled until a model exists. */
  controls?: ReactNode;
  controlsNote?: ReactNode;
  /** Region 01: main visualization area. */
  visualization: ReactNode;
  /** Region 02: parameter and control region. */
  parameters: ReactNode;
  /** Region 03: results region. */
  results: ReactNode;
  /** Side panel beside results: run record, provenance, or preview status. */
  sidePanel?: ReactNode;
  sidePanelTitle?: string;
  sidePanelIndex?: string;
  /** Region 04: scientific explanation region. */
  explanation: ReactNode;
}

/**
 * Reusable experiment workspace shell. Laboratories supply content for each
 * region; this component only arranges the regions and their landmarks.
 * Future interactive models keep the same regions and swap in live controls.
 */
export function ExperimentWorkspace({
  eyebrow,
  title,
  description,
  status,
  controls,
  controlsNote,
  visualization,
  parameters,
  results,
  sidePanel,
  sidePanelTitle = 'Side panel',
  sidePanelIndex = '—',
  explanation,
}: ExperimentWorkspaceProps) {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:py-10">
      <header className="border-b border-line pb-6">
        <p className="label-mono text-orange-text">{eyebrow}</p>
        <div className="mt-3 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[48rem]">
            <h1 className="font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-ink">
              {title}
            </h1>
            <p className="mt-3 max-w-[64ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              {description}
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-3 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">{status}</div>
            {controls ? (
              <div
                role="group"
                aria-label="Simulation controls"
                aria-describedby={controlsNote ? 'simulation-controls-note' : undefined}
                className="flex flex-wrap items-center gap-2"
              >
                {controls}
              </div>
            ) : null}
            {controlsNote ? (
              <p
                id="simulation-controls-note"
                className="max-w-[38ch] text-xs leading-relaxed text-muted lg:text-right"
              >
                {controlsNote}
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mt-6 grid gap-x-8 gap-y-8 lg:grid-cols-12">
        <section aria-labelledby="workspace-visualization-heading" className="min-w-0 lg:col-span-8">
          <RegionHeading id="workspace-visualization-heading" index="01" title="Visualization" />
          {visualization}
        </section>

        <section aria-labelledby="workspace-parameters-heading" className="min-w-0 lg:col-span-4">
          <RegionHeading id="workspace-parameters-heading" index="02" title="Parameters" />
          {parameters}
        </section>

        <section aria-labelledby="workspace-results-heading" className="min-w-0 lg:col-span-8">
          <RegionHeading id="workspace-results-heading" index="03" title="Results" />
          {results}
        </section>

        {sidePanel ? (
          <section aria-labelledby="workspace-side-heading" className="min-w-0 lg:col-span-4">
            <RegionHeading id="workspace-side-heading" index={sidePanelIndex} title={sidePanelTitle} />
            {sidePanel}
          </section>
        ) : null}

        <section
          aria-labelledby="workspace-explanation-heading"
          className="min-w-0 lg:col-span-12"
        >
          <RegionHeading id="workspace-explanation-heading" index="04" title="Scientific notes" />
          {explanation}
        </section>
      </div>
    </div>
  );
}
