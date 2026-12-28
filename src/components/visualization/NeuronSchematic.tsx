/**
 * Static anatomy plate of a prototypical multipolar neuron.
 * Drawn by hand as a labeled schematic; not to scale and not simulation data.
 */
export function NeuronSchematic({ className }: { className?: string }) {
  const label = 'fill-[var(--viz-label)] font-mono text-[11px] tracking-[0.12em] uppercase';
  const leader = 'stroke-[var(--viz-line-strong)]';

  return (
    <svg
      viewBox="0 0 880 500"
      role="img"
      aria-labelledby="neuron-schematic-title neuron-schematic-desc"
      className={className ?? 'h-auto w-full'}
    >
      <title id="neuron-schematic-title">Schematic of a neuron</title>
      <desc id="neuron-schematic-desc">
        A labeled drawing of a neuron with dendrites on the left, a soma, an axon wrapped in myelin
        on the right, and synaptic terminals at the far right.
      </desc>

      {/* Dendritic tree */}
      <g fill="none" stroke="var(--viz-node)" strokeLinecap="round" strokeLinejoin="round">
        <path d="M302 236 C 288 206 266 184 252 154 C 242 130 222 108 198 96" strokeWidth="2.4" />
        <path d="M252 154 C 240 134 230 112 228 86 C 226 74 218 62 206 54" strokeWidth="2" />
        <path d="M228 86 C 212 84 198 90 182 100" strokeWidth="1.7" />
        <path d="M312 230 C 318 204 324 182 324 156 C 324 132 334 110 346 92" strokeWidth="2.4" />
        <path d="M324 156 C 338 144 354 138 370 140" strokeWidth="1.7" />
        <path d="M346 92 C 352 78 362 68 378 62" strokeWidth="1.7" />
        <path d="M340 104 C 330 88 322 74 320 58" strokeWidth="1.7" />
        <path d="M296 274 C 272 286 244 298 220 318 C 204 332 190 348 176 360" strokeWidth="2.4" />
        <path d="M220 318 C 200 312 182 314 162 322" strokeWidth="1.7" />
        <path d="M190 346 C 172 346 158 352 144 362" strokeWidth="1.7" />
        <path d="M298 284 C 284 304 266 326 240 344 C 224 356 208 372 198 392" strokeWidth="2.2" />
        <path d="M240 344 C 248 360 252 376 250 394" strokeWidth="1.7" />
        <path d="M306 288 C 300 312 296 334 284 354 C 276 368 266 378 258 388" strokeWidth="1.9" />
      </g>

      {/* Soma and nucleus */}
      <circle cx="320" cy="258" r="30" fill="var(--viz-surface)" stroke="var(--viz-node)" strokeWidth="1.8" />
      <circle cx="320" cy="258" r="10" fill="var(--viz-surface)" stroke="var(--viz-jade, var(--viz-node-jade))" strokeWidth="1.8" />
      <circle cx="320" cy="258" r="3" fill="var(--viz-jade, var(--viz-node-jade))" />

      {/* Axon hillock and axon */}
      <g fill="none" stroke="var(--viz-node)" strokeLinecap="round" strokeLinejoin="round">
        <path d="M346 258 C 356 258 364 258 376 258" strokeWidth="7" />
        <path d="M372 258 C 400 258 430 250 470 250 L 560 250 C 610 250 640 258 690 256 L 724 256" strokeWidth="2.4" />
      </g>

      {/* Myelin sheaths */}
      <g
        fill="none"
        stroke="var(--viz-myelin, var(--viz-node-jade))"
        strokeWidth="16"
        strokeLinecap="round"
        opacity="0.42"
      >
        <path d="M410 256.5 L 476 250.6" />
        <path d="M500 250 L 564 250" />
        <path d="M592 251.4 L 650 255.4" />
        <path d="M672 256 L 706 256" />
      </g>

      {/* Terminal arbor and boutons */}
      <g fill="none" stroke="var(--viz-node)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
        <path d="M724 256 C 746 254 764 240 786 222" />
        <path d="M748 249 C 762 234 770 214 780 198" />
        <path d="M724 256 L 798 256" />
        <path d="M748 263 C 762 278 770 298 780 314" />
        <path d="M724 256 C 746 258 764 272 786 290" />
      </g>
      <g fill="var(--viz-signal)">
        <circle cx="790" cy="218" r="6.5" />
        <circle cx="783" cy="194" r="6" />
        <circle cx="803" cy="256" r="6.5" />
        <circle cx="783" cy="318" r="6" />
        <circle cx="790" cy="294" r="6.5" />
      </g>

      {/* Labels and leader lines */}
      <g fill="none" strokeWidth="1" className={leader}>
        <path d="M124 194 L 244 166" />
        <path d="M320 292 L 320 308" />
        <path d="M394 208 L 372 244" />
        <path d="M516 208 L 532 240" />
        <path d="M560 340 L 578 264" />
        <path d="M800 372 L 793 302" />
      </g>
      <g className={label}>
        <text x="36" y="198">Dendrites</text>
        <text x="320" y="324" textAnchor="middle">Soma</text>
        <text x="400" y="202">Axon hillock</text>
        <text x="522" y="202">Myelin sheath</text>
        <text x="470" y="354">Node of Ranvier</text>
        <text x="808" y="388" textAnchor="end">Synaptic terminals</text>
      </g>

      {/* Direction of propagation */}
      <g>
        <text x="430" y="422" className={label}>
          Direction of action potential
        </text>
        <path d="M430 440 H 640" fill="none" stroke="var(--viz-signal)" strokeWidth="1.5" />
        <path d="M632 434 L 642 440 L 632 446" fill="none" stroke="var(--viz-signal)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* Scale note */}
      <g>
        <path d="M56 462 H 152 M 56 456 V 468 M 152 456 V 468" fill="none" stroke="var(--viz-line-strong)" strokeWidth="1.2" />
        <text x="164" y="466" className="fill-[var(--viz-label)] font-mono text-[10px] tracking-[0.1em] uppercase">
          Schematic · not to scale
        </text>
      </g>
    </svg>
  );
}
