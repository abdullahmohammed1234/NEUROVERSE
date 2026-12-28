import { useState } from 'react';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { Badge } from '@/components/ui/Badge';
import {
  NEUROCHEM_PROFILE_CAUTION,
  NEUROTRANSMITTER_BY_ID,
  NEUROTRANSMITTER_PROFILES,
  RECEPTOR_MODE_GUIDE,
  type NeurotransmitterId,
} from '@/research';
import { cn } from '@/utils/cn';

/* -------------------------------------------------- neurotransmitter profiles */

/**
 * NEUROCHEM educational profiles: six neurotransmitters with synthesis,
 * clearance, roles, receptor families, circuit associations, nuance, and
 * references. The same simplified model is used for every transmitter; these
 * profiles are not parameter sets.
 */
export function NeurochemProfilesSection() {
  const [selectedId, setSelectedId] = useState<NeurotransmitterId>('dopamine');
  const profile = NEUROTRANSMITTER_BY_ID[selectedId];

  return (
    <section aria-labelledby="nc-profiles-heading" className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
        <h2 id="nc-profiles-heading" className="label-mono flex items-baseline gap-2.5 text-muted">
          <span className="text-orange-text">01</span>
          <span>Neurotransmitter profiles</span>
        </h2>
        <Badge tone="neutral">Educational summaries</Badge>
      </div>

      <p className="mt-4 max-w-[78ch] text-sm leading-relaxed text-ink-soft">
        Neurotransmitters are chemical messengers that act through several receptor families. Their effects
        depend on receptor subtype, receptor location, cell type, circuit context, concentration, and timing.
        Select a transmitter to compare its synthesis, clearance, physiology, receptors, and common
        oversimplifications.
      </p>

      <div
        role="group"
        aria-label="Select a neurotransmitter profile"
        className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6"
      >
        {NEUROTRANSMITTER_PROFILES.map((candidate) => {
          const selected = candidate.id === selectedId;
          return (
            <button
              key={candidate.id}
              type="button"
              data-testid={`nc-profile-tab-${candidate.id}`}
              aria-pressed={selected}
              onClick={() => setSelectedId(candidate.id)}
              className={cn(
                'flex min-h-11 flex-col items-start justify-center rounded-sm border px-3 py-1.5 text-left transition-colors',
                selected
                  ? 'border-ink bg-ink text-paper'
                  : 'border-line bg-raised text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              <span className="text-sm font-medium leading-tight">{candidate.name}</span>
              <span className={cn('font-mono text-[10px]', selected ? 'text-paper/75' : 'text-muted')}>
                {candidate.abbreviation} · {candidate.chemicalClass.split(' (')[0]}
              </span>
            </button>
          );
        })}
      </div>

      <article
        data-testid="nc-profile-panel"
        aria-label={`${profile.name} profile`}
        className="mt-4 rounded-sm border border-line bg-raised"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 data-testid="nc-profile-name" className="font-display text-3xl leading-none text-ink">
              {profile.name}
            </h3>
            <span className="font-mono text-xs text-jade-text">{profile.abbreviation}</span>
          </div>
          <Badge tone="neutral">{profile.chemicalClass}</Badge>
        </div>

        <div className="grid grid-cols-1 gap-x-8 gap-y-6 p-4 sm:p-5 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <h4 className="label-mono text-orange-text">Synthesis</h4>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{profile.synthesis}</p>

            <h4 className="label-mono mt-5 text-orange-text">Clearance</h4>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{profile.clearance}</p>

            <h4 className="label-mono mt-5 text-orange-text">Broad physiological roles</h4>
            <ul className="mt-2 space-y-1.5">
              {profile.roles.map((role) => (
                <li key={role} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                  {role}
                </li>
              ))}
            </ul>

            <h4 className="label-mono mt-5 text-orange-text">Selected circuit associations</h4>
            <ul className="mt-2 space-y-1.5">
              {profile.circuitAssociations.map((association) => (
                <li key={association} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                  {association}
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 lg:col-span-5">
            <h4 className="label-mono text-orange-text">Receptor families</h4>
            <ul className="mt-2 space-y-2.5">
              {profile.receptorFamilies.map((family) => (
                <li key={family.name} className="rounded-sm border border-line bg-paper px-3.5 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-ink">{family.name}</span>
                    <Badge tone={family.mode === 'ionotropic' ? 'orange' : 'info'}>{family.mode}</Badge>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-jade-text">{family.signalling}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{family.notes}</p>
                </li>
              ))}
            </ul>

            <h4 className="label-mono mt-5 text-orange-text">Scientific nuance</h4>
            <ul className="mt-2 space-y-2">
              {profile.nuance.map((note) => (
                <li key={note} className="border-l-2 border-orange/50 pl-3 text-sm leading-relaxed text-ink-soft">
                  {note}
                </li>
              ))}
            </ul>

            <h4 className="label-mono mt-5 text-orange-text">References</h4>
            <ReferenceList referenceIds={profile.references} className="mt-2" />
          </div>
        </div>
      </article>

      <p className="mt-3 rounded-sm border border-orange/40 bg-orange-wash px-4 py-3 text-xs leading-relaxed text-ink-soft">
        {NEUROCHEM_PROFILE_CAUTION}
      </p>
    </section>
  );
}

/* --------------------------------------------------- receptor modes & schematic */

function ReceptorSchematic() {
  return (
    <svg
      data-testid="nc-receptor-schematic"
      role="img"
      aria-label="Simplified schematic comparing an ionotropic receptor and a metabotropic receptor in a cell membrane. Left: a ligand binds a ligand-gated ion channel, the pore opens, and ions cross the membrane. Right: a ligand binds a G-protein-coupled receptor, which activates a G protein that modulates an effector and ion channels or enzymes. Intermediate steps are omitted."
      viewBox="0 0 880 300"
      className="block h-auto w-full"
    >
      <rect x="0" y="0" width="880" height="300" fill="var(--viz-surface)" />
      {/* Membrane bilayer */}
      {[0, 1].map((panel) => {
        const offset = panel * 440;
        return (
          <g key={panel}>
            <line x1={offset + 16} x2={offset + 424} y1={124} y2={124} className="stroke-[var(--viz-line-strong)]" strokeWidth="2" />
            <line x1={offset + 16} x2={offset + 424} y1={152} y2={152} className="stroke-[var(--viz-line-strong)]" strokeWidth="2" />
            <text x={offset + 24} y={30} className="fill-[var(--viz-node)] font-mono text-[12px] font-semibold uppercase tracking-[0.08em]">
              {panel === 0 ? 'Ionotropic receptor' : 'Metabotropic receptor'}
            </text>
            <text x={offset + 24} y={48} className="fill-[var(--viz-label)] font-mono text-[10.5px]">
              {panel === 0 ? 'Fast · milliseconds' : 'Slower · seconds to minutes or longer'}
            </text>
            <text x={offset + 24} y={92} className="fill-[var(--viz-label)] font-sans text-[11px]">
              Extracellular space
            </text>
            <text x={offset + 24} y={180} className="fill-[var(--viz-label)] font-sans text-[11px]">
              Intracellular space
            </text>
          </g>
        );
      })}

      {/* Ionotropic panel */}
      <rect x="178" y="112" width="38" height="52" rx="6" fill="var(--viz-surface)" stroke="var(--viz-node-jade)" strokeWidth="2" />
      <rect x="224" y="112" width="38" height="52" rx="6" fill="var(--viz-surface)" stroke="var(--viz-node-jade)" strokeWidth="2" />
      <path d="M 220 86 L 232 102 L 208 102 Z" className="fill-[var(--viz-signal)]" />
      <text x="220" y="76" textAnchor="middle" className="fill-[var(--viz-label)] font-mono text-[10px]">
        ligand
      </text>
      <line x1="220" y1="116" x2="220" y2="212" className="stroke-[var(--viz-signal)]" strokeWidth="2" strokeDasharray="4 4" markerEnd="url(#nc-schem-arrow)" />
      <text x="236" y="196" className="fill-[var(--viz-label)] font-mono text-[10.5px]">
        ions (Na⁺, Cl⁻, Ca²⁺)
      </text>
      <text x="24" y="252" className="fill-[var(--viz-label)] font-sans text-[11px]">
        Binding opens a pore directly.
      </text>
      <text x="24" y="270" className="fill-[var(--viz-label)] font-mono text-[10px]">
        Examples: nicotinic ACh, GABAA, AMPA, NMDA, 5-HT3
      </text>

      {/* Metabotropic panel */}
      <path
        d="M 610 106 L 610 158 M 628 106 L 628 158 M 646 106 L 646 158 M 664 106 L 664 158 M 682 106 L 682 158 M 700 106 L 700 158 M 718 106 L 718 158"
        className="stroke-[var(--viz-node)]"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M 610 158 C 610 172 628 172 628 158 C 628 140 646 140 646 158 C 646 172 664 172 664 158 C 664 140 682 140 682 158 C 682 172 700 172 700 158 C 700 140 718 140 718 158"
        fill="none"
        className="stroke-[var(--viz-node)]"
        strokeWidth="4"
      />
      <circle cx="660" cy="86" r="9" className="fill-[var(--viz-signal)]" />
      <text x="660" y="70" textAnchor="middle" className="fill-[var(--viz-label)] font-mono text-[10px]">
        ligand
      </text>
      <circle cx="660" cy="190" r="13" className="fill-[var(--viz-node-jade)]" />
      <text x="660" y="194" textAnchor="middle" className="fill-[var(--viz-surface)] font-mono text-[9px] font-semibold">
        G
      </text>
      <line x1="660" y1="128" x2="660" y2="172" className="stroke-[var(--viz-line-strong)]" strokeWidth="1.6" />
      <line x1="648" y1="202" x2="560" y2="230" className="stroke-[var(--viz-line-strong)]" strokeWidth="1.6" markerEnd="url(#nc-schem-arrow)" />
      <line x1="672" y1="202" x2="760" y2="230" className="stroke-[var(--viz-line-strong)]" strokeWidth="1.6" markerEnd="url(#nc-schem-arrow)" />
      <text x="548" y="250" textAnchor="middle" className="fill-[var(--viz-label)] font-mono text-[10px]">
        ion channels
      </text>
      <text x="772" y="250" textAnchor="middle" className="fill-[var(--viz-label)] font-mono text-[10px]">
        enzymes
      </text>
      <text x="466" y="270" className="fill-[var(--viz-label)] font-mono text-[10px]">
        Receptor → G protein → effector → channel or enzyme (steps omitted)
      </text>
      <text x="24" y="290" className="fill-[var(--viz-label)] font-sans text-[11px]">
        Simplified schematic, not a simulation. Intermediate signalling steps and second messengers are omitted.
      </text>

      <defs>
        <marker id="nc-schem-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--viz-line-strong)" />
        </marker>
      </defs>
    </svg>
  );
}

/** NEUROCHEM receptor-mode section: ionotropic vs metabotropic summary and schematic. */
export function NeurochemReceptorsSection() {
  return (
    <section aria-labelledby="nc-receptors-heading" className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
        <h2 id="nc-receptors-heading" className="label-mono flex items-baseline gap-2.5 text-muted">
          <span className="text-orange-text">01</span>
          <span>Receptor modes · ionotropic and metabotropic</span>
        </h2>
        <Badge tone="orange">Schematic · not simulated</Badge>
      </div>

      <p className="mt-4 max-w-[78ch] text-sm leading-relaxed text-ink-soft">
        Neurotransmitter receptors fall into two broad functional classes. Ionotropic receptors are
        ligand-gated ion channels and act within milliseconds. Metabotropic receptors are G-protein-coupled
        receptors that modulate cells through intracellular signalling on slower timescales. The same
        neurotransmitter can act through both classes, and the effect depends on which receptor and cell
        type is involved.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {RECEPTOR_MODE_GUIDE.map((entry) => (
          <article key={entry.mode} data-testid={`nc-receptor-mode-${entry.mode}`} className="rounded-sm border border-line bg-raised p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-2xl leading-tight text-ink">{entry.label}</h3>
              <span
                className={cn(
                  'label-mono inline-flex max-w-full items-center rounded-xs border px-2 py-0.5 text-[0.625rem]',
                  entry.mode === 'ionotropic'
                    ? 'border-orange/50 bg-orange-wash text-orange-text'
                    : 'border-jade/40 bg-jade-wash text-jade-text',
                )}
              >
                {entry.timescale}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{entry.description}</p>
            <h4 className="label-mono mt-4 text-muted">Examples from the profiles</h4>
            <ul className="mt-2 space-y-1.5">
              {entry.examples.map((example) => (
                <li key={example} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                  {example}
                </li>
              ))}
            </ul>
            <p className="mt-3 rounded-sm border border-line bg-paper px-3 py-2 text-xs leading-relaxed text-muted">
              {entry.caution}
            </p>
          </article>
        ))}
      </div>

      <div className="mt-4 overflow-hidden rounded-sm border border-line bg-raised">
        <div className="border-b border-line px-4 py-2.5 sm:px-5">
          <p className="label-mono text-muted">Simplified schematic · ionotropic vs metabotropic</p>
        </div>
        <ReceptorSchematic />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        The transmission model in this laboratory does not simulate either receptor class. It computes only
        the modelled concentration and a single-site equilibrium occupancy θ = C / (K_d + C), which is
        independent of receptor mode. A receptor schematic is included here because confusing occupancy
        with receptor signalling is a common oversimplification.
      </p>
    </section>
  );
}
