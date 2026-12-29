import { useState } from 'react';
import { cn } from '@/utils/cn';
import { ArtificialSection } from './ArtificialSection';
import { NetworkPlayground } from './NetworkPlayground';
import { RateTimingSection } from './RateTimingSection';
import { SpikingSection } from './SpikingSection';
import { registerNeurosynthModels } from './register';

registerNeurosynthModels();

type NeurosynthSection = 'artificial' | 'playground' | 'spiking' | 'rate';

const SECTIONS: readonly { readonly id: NeurosynthSection; readonly label: string }[] = [
  { id: 'artificial', label: 'Artificial network' },
  { id: 'playground', label: 'Network playground' },
  { id: 'spiking', label: 'Spiking network' },
  { id: 'rate', label: 'Rate vs timing' },
];

/**
 * NEUROSYNTH laboratory shell. One navigation strip over three connected
 * experiments that answer the central question: what changes when neural
 * information is carried by discrete spikes instead of continuous
 * activations? Only the active section is mounted, so each view keeps one h1
 * and its own report/record landmarks.
 */
export function NeurosynthWorkspace() {
  const [section, setSection] = useState<NeurosynthSection>('artificial');

  return (
    <div>
      <div className="border-b border-line bg-raised">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <p className="label-mono text-muted">
            NEUROSYNTH · Biological &amp; Artificial Networks · Artificial, spiking, and rate-versus-timing models
          </p>
          <nav
            aria-label="NEUROSYNTH sections"
            className="flex flex-wrap gap-1 rounded-sm border border-line bg-paper p-1"
          >
            {SECTIONS.map((item) => {
              const selected = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSection(item.id)}
                  className={cn(
                    'min-h-9 rounded-xs px-3 text-sm transition-colors',
                    selected
                      ? 'bg-ink font-medium text-paper'
                      : 'text-ink-soft hover:bg-deep hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {section === 'artificial' ? <ArtificialSection /> : null}
      {section === 'playground' ? <NetworkPlayground /> : null}
      {section === 'spiking' ? <SpikingSection /> : null}
      {section === 'rate' ? <RateTimingSection /> : null}
    </div>
  );
}
