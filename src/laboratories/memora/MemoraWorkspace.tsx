import { useState } from 'react';
import { cn } from '@/utils/cn';
import { HopfieldLab } from './HopfieldLab';
import { MemoryNotes } from './MemoryNotes';
import { StdpStudio } from './StdpStudio';
import { registerMemoraModels } from './register';

registerMemoraModels();

type MemoraSection = 'plasticity' | 'associative' | 'notes';

const SECTIONS: readonly { readonly id: MemoraSection; readonly label: string }[] = [
  { id: 'plasticity', label: 'Synaptic plasticity' },
  { id: 'associative', label: 'Associative memory' },
  { id: 'notes', label: 'Memory research notes' },
];

/**
 * MEMORA laboratory shell. One coherent navigation structure over three
 * connected experiences: the STDP studio, the associative-memory lab, and the
 * shared research notes. Only the active section is mounted, so every view
 * keeps a single h1 and its own report/record landmarks.
 */
export function MemoraWorkspace() {
  const [section, setSection] = useState<MemoraSection>('plasticity');

  return (
    <div>
      <div className="border-b border-line bg-raised">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <p className="label-mono text-muted">
            MEMORA · Learning &amp; Memory · Synaptic plasticity, associative memory, and memory notes
          </p>
          <nav
            aria-label="MEMORA sections"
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

      {section === 'plasticity' ? <StdpStudio /> : null}
      {section === 'associative' ? <HopfieldLab /> : null}
      {section === 'notes' ? <MemoryNotes /> : null}
    </div>
  );
}
