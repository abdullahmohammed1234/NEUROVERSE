/**
 * Equivalent-circuit schematic for the passive membrane of a leaky
 * integrate-and-fire neuron. A teaching diagram, not a measured recording.
 */
export function MembraneCircuitDiagram({ className }: { className?: string }) {
  const symbol = 'fill-[var(--viz-node)] font-mono text-[13px] font-medium';
  const note = 'fill-[var(--viz-label)] font-mono text-[10px] tracking-[0.06em]';

  return (
    <svg
      viewBox="0 0 700 400"
      role="img"
      aria-labelledby="circuit-diagram-title circuit-diagram-desc"
      className={className ?? 'h-auto w-full'}
    >
      <title id="circuit-diagram-title">Equivalent circuit of a passive neuronal membrane</title>
      <desc id="circuit-diagram-desc">
        A current I of t enters the membrane node V m. The node connects to a capacitor C m and
        to a leak conductance g L in series with a battery E L. Both branches return to ground.
      </desc>

      {/* Wires */}
      <g fill="none" stroke="var(--viz-node)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {/* injected current, flowing toward the membrane node */}
        <path d="M60 96 H 320" />
        <path d="M128 90 L 140 96 L 128 102" />
        {/* membrane rail to leak branch */}
        <path d="M320 96 H 470 V 150" />
        {/* capacitor branch */}
        <path d="M340 96 V 176" />
        <path d="M340 190 V 330" />
        {/* leak branch */}
        <path d="M470 214 V 244" />
        <path d="M470 256 V 330" />
        {/* ground rail and symbol */}
        <path d="M280 330 H 520" />
        <path d="M400 330 V 344 M 380 344 H 420 M 388 352 H 412 M 395 360 H 405" />
      </g>

      {/* Capacitor plates */}
      <g fill="none" stroke="var(--viz-node)" strokeWidth="2.6" strokeLinecap="round">
        <path d="M312 176 H 368" />
        <path d="M312 190 H 368" />
      </g>

      {/* Leak conductance (IEEE-style rectangle) */}
      <rect x="451" y="150" width="38" height="64" fill="var(--viz-surface)" stroke="var(--viz-node)" strokeWidth="1.6" />
      <text x="470" y="186" textAnchor="middle" className="fill-[var(--viz-node)] font-mono text-[12px] font-medium">
        g<tspan dy="3" fontSize="9">L</tspan>
      </text>

      {/* Battery */}
      <g fill="none" stroke="var(--viz-node)" strokeLinecap="round">
        <path d="M444 244 H 496" strokeWidth="1.8" />
        <path d="M458 256 H 482" strokeWidth="3.2" />
      </g>

      {/* Junction dots */}
      <g fill="var(--viz-node)">
        <circle cx="340" cy="96" r="3.4" />
        <circle cx="470" cy="96" r="3.4" />
        <circle cx="340" cy="330" r="3.4" />
        <circle cx="470" cy="330" r="3.4" />
      </g>

      {/* Membrane voltage marker */}
      <circle cx="320" cy="96" r="4.2" fill="var(--viz-signal)" />
      <text x="292" y="76" textAnchor="end" className="fill-[var(--viz-signal)] font-mono text-[14px] font-medium">
        V<tspan dy="3" fontSize="10">m</tspan>
      </text>

      {/* Labels */}
      <text x="86" y="80" className={symbol}>
        I(t)
      </text>
      <text x="86" y="122" className={note}>
        injected current
      </text>

      <text x="300" y="166" textAnchor="end" className={symbol}>
        C<tspan dy="3" fontSize="9">m</tspan>
      </text>
      <text x="300" y="212" textAnchor="end" className={note}>
        membrane capacitance
      </text>

      <text x="504" y="170" className={symbol}>
        g<tspan dy="3" fontSize="9">L</tspan>
      </text>
      <text x="504" y="186" className={note}>
        leak conductance
      </text>
      <text x="504" y="246" className={symbol}>
        E<tspan dy="3" fontSize="9">L</tspan>
      </text>
      <text x="504" y="262" className={note}>
        leak reversal potential
      </text>

      <text x="436" y="360" className={note}>
        reference (ground)
      </text>

      <text x="60" y="370" className={note}>
        Passive membrane · lumped circuit · teaching schematic
      </text>
    </svg>
  );
}
