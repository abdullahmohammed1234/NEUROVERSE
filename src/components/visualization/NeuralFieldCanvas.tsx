import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cn } from '@/utils/cn';
import { clamp, mulberry32 } from '@/utils/random';

/**
 * Illustrative neural field for the landing page.
 *
 * This is a schematic animation, not a scientific model: no membrane
 * equations, no measured data. Layout is generated from a fixed seed so the
 * figure is identical on every visit. Motion is sparse, pauses when the
 * figure is off screen or the tab is hidden, and stops completely when the
 * user prefers reduced motion (the figure then becomes a static plate).
 */

interface VizPalette {
  surface: string;
  line: string;
  node: string;
  nodeJade: string;
  nodeInhib: string;
  signal: string;
  signalSoft: string;
  label: string;
}

const FALLBACK_PALETTE: VizPalette = {
  surface: '#ece7dc',
  line: 'rgba(24, 37, 43, 0.15)',
  node: '#18252b',
  nodeJade: '#4c7872',
  nodeInhib: '#8b979a',
  signal: '#d4703a',
  signalSoft: 'rgba(212, 112, 58, 0.2)',
  label: '#56666c',
};

function readVizPalette(): VizPalette {
  if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') return FALLBACK_PALETTE;
  const styles = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  return {
    surface: read('--viz-surface', FALLBACK_PALETTE.surface),
    line: read('--viz-line', FALLBACK_PALETTE.line),
    node: read('--viz-node', FALLBACK_PALETTE.node),
    nodeJade: read('--viz-node-jade', FALLBACK_PALETTE.nodeJade),
    nodeInhib: read('--viz-node-inhib', FALLBACK_PALETTE.nodeInhib),
    signal: read('--viz-signal', FALLBACK_PALETTE.signal),
    signalSoft: read('--viz-signal-soft', FALLBACK_PALETTE.signalSoft),
    label: read('--viz-label', FALLBACK_PALETTE.label),
  };
}

const TAU = Math.PI * 2;
const NODE_COUNT = 44;
const BASELINE_STATIC_FLASHES = [5, 18, 33];

interface FieldNode {
  x: number;
  y: number;
  inhibitory: boolean;
  activation: number;
  refractory: number;
  flash: number;
}

interface FieldEdge {
  a: number;
  b: number;
}

interface FieldAdjacency {
  edge: number;
  to: number;
}

interface FieldPulse {
  from: number;
  to: number;
  elapsed: number;
  duration: number;
  sign: 1 | -1;
  strength: number;
}

interface PendingEvent {
  at: number;
  node: number;
  strength: number;
}

class NeuralField {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly rng: () => number;
  private readonly onStatus: (status: string) => void;
  private readonly nodes: FieldNode[] = [];
  private readonly edges: FieldEdge[] = [];
  private readonly adjacency: FieldAdjacency[][] = [];
  private pulses: FieldPulse[] = [];
  private pending: PendingEvent[] = [];
  private palette: VizPalette;
  private width = 0;
  private height = 0;
  private time = 0;
  private nextSpontaneousAt = 0.6;
  private hovered: number | null = null;
  private stimulated: number | null = null;
  private reducedMotion: boolean;
  private intersecting = false;
  private pageVisible = true;
  private running = false;
  private rafId = 0;
  private lastTimestamp = 0;

  constructor(
    canvas: HTMLCanvasElement,
    seed: number,
    palette: VizPalette,
    reducedMotion: boolean,
    onStatus: (status: string) => void,
  ) {
    this.canvas = canvas;
    this.palette = palette;
    this.reducedMotion = reducedMotion;
    this.onStatus = onStatus;
    this.rng = mulberry32(seed);
    try {
      this.ctx = canvas.getContext('2d');
    } catch {
      this.ctx = null;
    }
    this.buildNetwork();
    this.nextSpontaneousAt = 0.45 + this.rng() * 0.4;
    for (let k = 0; k < 3; k += 1) {
      this.pending.push({ at: 0.08 + k * 0.85 + this.rng() * 0.45, node: Math.floor(this.rng() * NODE_COUNT), strength: 0.95 });
    }
    if (this.reducedMotion) this.applyStaticState();
  }

  /* ---------------------------------------------------------------- network */

  private buildNetwork(): void {
    let guard = 0;
    while (this.nodes.length < NODE_COUNT && guard < 8000) {
      guard += 1;
      const x = 0.055 + this.rng() * 0.89;
      const y = 0.075 + this.rng() * 0.85;
      const minDistance = guard > 4000 ? 0.08 : 0.118;
      const clear = this.nodes.every((node) => Math.hypot(node.x - x, node.y - y) >= minDistance);
      if (clear) this.pushNode(x, y);
    }
    while (this.nodes.length < NODE_COUNT) {
      this.pushNode(0.05 + this.rng() * 0.9, 0.07 + this.rng() * 0.86);
    }

    const edgeKeys = new Set<string>();
    const connect = (a: number, b: number) => {
      if (a === b) return;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (edgeKeys.has(key)) return;
      edgeKeys.add(key);
      const edgeIndex = this.edges.length;
      this.edges.push({ a, b });
      this.adjacency[a].push({ edge: edgeIndex, to: b });
      this.adjacency[b].push({ edge: edgeIndex, to: a });
    };

    for (let i = 0; i < NODE_COUNT; i += 1) {
      const origin = this.nodes[i];
      const others = this.nodes
        .map((node, index) => ({ index, distance: Math.hypot(node.x - origin.x, node.y - origin.y) }))
        .filter((item) => item.index !== i)
        .sort((first, second) => first.distance - second.distance);
      for (const neighbor of others.slice(0, 2)) connect(i, neighbor.index);
      if (i % 4 === 0) {
        const far = others.filter((item) => item.distance > 0.24 && item.distance < 0.46);
        if (far.length > 0) {
          connect(i, far[Math.floor(this.rng() * far.length)].index);
        }
      }
    }
  }

  private pushNode(x: number, y: number): void {
    const index = this.nodes.length;
    this.nodes.push({
      x,
      y,
      inhibitory: index % 6 === 5,
      activation: 0,
      refractory: 0,
      flash: 0,
    });
    this.adjacency.push([]);
  }

  /* ------------------------------------------------------------- public API */

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    const ratio = clamp(dpr, 1, 2);
    this.canvas.width = Math.max(1, Math.round(width * ratio));
    this.canvas.height = Math.max(1, Math.round(height * ratio));
    this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!this.running) this.render();
  }

  setPalette(palette: VizPalette): void {
    this.palette = palette;
    if (!this.running) this.render();
  }

  setReducedMotion(flag: boolean): void {
    this.reducedMotion = flag;
    if (flag) {
      this.stop();
      this.applyStaticState(this.stimulated ?? undefined);
    } else {
      this.clearActivity();
      this.pending = [];
      this.syncRunning();
      if (!this.running) this.render();
    }
  }

  setIntersecting(value: boolean): void {
    this.intersecting = value;
    this.syncRunning();
  }

  setPageVisible(value: boolean): void {
    this.pageVisible = value;
    this.syncRunning();
  }

  pointerMove(x: number, y: number): void {
    const hit = this.findNode(x, y);
    if (hit === this.hovered) return;
    this.hovered = hit;
    this.canvas.style.cursor = hit === null ? 'default' : 'pointer';
    if (!this.running) this.render();
  }

  pointerLeave(): void {
    if (this.hovered === null) return;
    this.hovered = null;
    this.canvas.style.cursor = 'default';
    if (!this.running) this.render();
  }

  handleClick(x: number, y: number): void {
    const hit = this.findNode(x, y);
    if (hit !== null) this.stimulateNode(hit);
  }

  stimulateRandom(): void {
    if (this.nodes.length === 0) return;
    let index = Math.floor(this.rng() * this.nodes.length);
    if (index === this.stimulated) index = (index + 7) % this.nodes.length;
    this.stimulateNode(index);
  }

  destroy(): void {
    this.stop();
  }

  /* ------------------------------------------------------------- simulation */

  private syncRunning(): void {
    const shouldRun = !this.reducedMotion && this.intersecting && this.pageVisible && this.ctx !== null;
    if (shouldRun) this.start();
    else this.stop();
  }

  private start(): void {
    if (this.running || this.reducedMotion || !this.intersecting || !this.pageVisible || !this.ctx) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  private stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  private frame = (timestamp: number): void => {
    if (!this.running) return;
    const elapsed = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    this.advance(clamp(Number.isFinite(elapsed) ? elapsed : 0.016, 0.001, 0.05));
    this.render();
    this.rafId = requestAnimationFrame(this.frame);
  };

  private advance(dt: number): void {
    this.time += dt;

    for (const node of this.nodes) {
      if (node.refractory > 0) node.refractory = Math.max(0, node.refractory - dt);
      if (node.flash > 0) node.flash = Math.max(0, node.flash - dt);
      if (node.activation !== 0) {
        node.activation *= Math.exp(-dt / 0.7);
        if (Math.abs(node.activation) < 0.01) node.activation = 0;
      }
    }

    for (let i = this.pending.length - 1; i >= 0; i -= 1) {
      const event = this.pending[i];
      if (this.time >= event.at) {
        this.pending.splice(i, 1);
        this.fire(event.node, event.strength);
      }
    }

    if (this.time >= this.nextSpontaneousAt) {
      this.nextSpontaneousAt = this.time + 0.9 + this.rng() * 1.15;
      if (this.pulses.length < 120) {
        const ready: number[] = [];
        for (let i = 0; i < this.nodes.length; i += 1) {
          if (this.nodes[i].refractory === 0) ready.push(i);
        }
        if (ready.length > 0) {
          this.fire(ready[Math.floor(this.rng() * ready.length)], 0.6);
        }
      }
    }

    for (let i = this.pulses.length - 1; i >= 0; i -= 1) {
      const pulse = this.pulses[i];
      pulse.elapsed += dt;
      if (pulse.elapsed >= pulse.duration) {
        this.pulses.splice(i, 1);
        this.arrive(pulse);
      }
    }
  }

  private fire(index: number, strength: number): void {
    const node = this.nodes[index];
    if (!node || node.refractory > 0) return;
    node.refractory = 0.24 + this.rng() * 0.12;
    node.flash = 0.9;
    node.activation = 0;

    for (const link of this.adjacency[index]) {
      if (this.pulses.length > 190) break;
      if (this.rng() > 0.72) continue;
      const target = this.nodes[link.to];
      const distance = Math.hypot(target.x - node.x, target.y - node.y);
      this.pulses.push({
        from: index,
        to: link.to,
        elapsed: 0,
        duration: clamp(distance / 0.62, 0.28, 0.95),
        sign: node.inhibitory ? -1 : 1,
        strength: strength * (node.inhibitory ? 0.8 : 0.56),
      });
    }
  }

  private arrive(pulse: FieldPulse): void {
    const target = this.nodes[pulse.to];
    if (!target) return;
    target.activation = clamp(target.activation + pulse.sign * pulse.strength, -1.4, 1.4);
    if (target.activation >= 0.8 && target.refractory === 0) {
      this.fire(pulse.to, 0.85);
    }
  }

  private stimulateNode(index: number): void {
    const node = this.nodes[index];
    if (!node) return;
    const label = formatNodeLabel(index);
    this.stimulated = index;
    if (this.reducedMotion) {
      this.applyStaticState(index);
      this.onStatus(`Node ${label} highlighted. Motion is reduced, so the cascade is shown as a still frame.`);
      return;
    }
    node.refractory = 0;
    node.flash = 0.9;
    this.pulses = this.pulses.filter((pulse) => pulse.from !== index && pulse.to !== index);
    this.fire(index, 1);
    this.onStatus(`Node ${label} stimulated. Activity spreads along connected neurons.`);
  }

  private clearActivity(): void {
    for (const node of this.nodes) {
      node.activation = 0;
      node.refractory = 0;
      node.flash = 0;
    }
    this.pulses = [];
    this.time = 0;
    this.nextSpontaneousAt = 0.6 + this.rng() * 0.5;
  }

  /** Still-frame composition for reduced motion: a few active nodes and pulses. */
  private applyStaticState(stimulatedIndex?: number): void {
    this.clearActivity();
    for (const index of BASELINE_STATIC_FLASHES) {
      const node = this.nodes[index];
      if (node) node.flash = 0.55 + (index % 3) * 0.12;
    }
    for (let k = 0; k < 3 && this.edges.length > 0; k += 1) {
      const edge = this.edges[(k * 13 + 4) % this.edges.length];
      const fromNode = this.nodes[edge.a];
      if (!fromNode) continue;
      const pulse = this.createStaticPulse(edge.a, edge.b, 0.32 + k * 0.17);
      if (pulse) this.pulses.push(pulse);
    }
    if (stimulatedIndex !== undefined && this.nodes[stimulatedIndex]) {
      this.nodes[stimulatedIndex].flash = 0.95;
      const links = this.adjacency[stimulatedIndex].slice(0, 2);
      links.forEach((link, order) => {
        const pulse = this.createStaticPulse(stimulatedIndex, link.to, 0.42 + order * 0.2);
        if (pulse) this.pulses.push(pulse);
      });
    }
    this.render();
  }

  private createStaticPulse(from: number, to: number, progress: number): FieldPulse | null {
    const source = this.nodes[from];
    const target = this.nodes[to];
    if (!source || !target) return null;
    const duration = clamp(Math.hypot(target.x - source.x, target.y - source.y) / 0.62, 0.28, 0.95);
    return {
      from,
      to,
      elapsed: duration * progress,
      duration,
      sign: source.inhibitory ? -1 : 1,
      strength: 0.5,
    };
  }

  /* ------------------------------------------------------------- geometry */

  private get paddingX(): number {
    return Math.max(18, this.width * 0.04);
  }

  private get paddingY(): number {
    return Math.max(16, this.height * 0.055);
  }

  private px(x: number): number {
    return this.paddingX + x * (this.width - this.paddingX * 2);
  }

  private py(y: number): number {
    return this.paddingY + y * (this.height - this.paddingY * 2);
  }

  private findNode(x: number, y: number): number | null {
    let best: number | null = null;
    let bestDistance = 24;
    for (let i = 0; i < this.nodes.length; i += 1) {
      const node = this.nodes[i];
      const distance = Math.hypot(this.px(node.x) - x, this.py(node.y) - y);
      const reach = node.inhibitory ? 26 : 24;
      if (distance < Math.min(bestDistance, reach)) {
        best = i;
        bestDistance = distance;
      }
    }
    return best;
  }

  /* ------------------------------------------------------------- rendering */

  private render(): void {
    const ctx = this.ctx;
    if (!ctx || this.width <= 0 || this.height <= 0) return;
    const palette = this.palette;

    ctx.clearRect(0, 0, this.width, this.height);

    // Base connections.
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.line;
    ctx.beginPath();
    for (const edge of this.edges) {
      const a = this.nodes[edge.a];
      const b = this.nodes[edge.b];
      ctx.moveTo(this.px(a.x), this.py(a.y));
      ctx.lineTo(this.px(b.x), this.py(b.y));
    }
    ctx.stroke();

    // Connections touching an active node get a quiet signal tint.
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = palette.signalSoft;
    ctx.beginPath();
    for (const edge of this.edges) {
      const a = this.nodes[edge.a];
      const b = this.nodes[edge.b];
      if (a.flash > 0.12 || b.flash > 0.12) {
        ctx.moveTo(this.px(a.x), this.py(a.y));
        ctx.lineTo(this.px(b.x), this.py(b.y));
      }
    }
    ctx.stroke();

    // Traveling pulses.
    for (const pulse of this.pulses) {
      const a = this.nodes[pulse.from];
      const b = this.nodes[pulse.to];
      const progress = clamp(pulse.elapsed / pulse.duration, 0, 1);
      const x = this.px(a.x + (b.x - a.x) * progress);
      const y = this.py(a.y + (b.y - a.y) * progress);
      ctx.beginPath();
      ctx.fillStyle = palette.signalSoft;
      ctx.arc(x, y, 7, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = palette.signal;
      ctx.arc(x, y, 2.2, 0, TAU);
      ctx.fill();
    }

    // Nodes.
    const scale = clamp(Math.min(this.width, this.height) / 430, 0.86, 1.12);
    for (let i = 0; i < this.nodes.length; i += 1) {
      const node = this.nodes[i];
      const x = this.px(node.x);
      const y = this.py(node.y);
      const radius = (node.inhibitory ? 5.4 : 4.3) * scale;

      if (node.flash > 0.05) {
        const energy = clamp(node.flash / 0.9, 0, 1);
        const ringRadius = radius + 3 + (1 - energy) * 9;
        ctx.beginPath();
        ctx.strokeStyle = palette.signal;
        ctx.globalAlpha = energy * 0.55;
        ctx.lineWidth = 1.25;
        ctx.arc(x, y, ringRadius, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.beginPath();
        ctx.fillStyle = palette.signal;
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.fillStyle = palette.surface;
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.strokeStyle = node.inhibitory
          ? palette.nodeInhib
          : i % 3 === 0
            ? palette.nodeJade
            : palette.node;
        ctx.lineWidth = node.inhibitory ? 1.9 : 1.5;
        ctx.arc(x, y, radius, 0, TAU);
        ctx.stroke();
        if (node.inhibitory) {
          ctx.beginPath();
          ctx.fillStyle = palette.nodeInhib;
          ctx.arc(x, y, 1.4 * scale, 0, TAU);
          ctx.fill();
        }
      }

      if (this.hovered === i) {
        ctx.beginPath();
        ctx.strokeStyle = palette.node;
        ctx.lineWidth = 1.2;
        ctx.arc(x, y, radius + 5, 0, TAU);
        ctx.stroke();
      }
    }

    const labelIndex = this.hovered ?? this.stimulated;
    if (labelIndex !== null && this.nodes[labelIndex]) {
      const node = this.nodes[labelIndex];
      const x = this.px(node.x);
      const y = this.py(node.y);
      const text = formatNodeLabel(labelIndex);
      ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textBaseline = 'middle';
      const textWidth = ctx.measureText(text).width;
      const labelX = clamp(x + 14, 8, Math.max(8, this.width - textWidth - 14));
      const labelY = clamp(y - 15, 14, Math.max(14, this.height - 14));
      ctx.fillStyle = palette.surface;
      ctx.fillRect(labelX - 4, labelY - 8, textWidth + 8, 16);
      ctx.fillStyle = palette.label;
      ctx.fillText(text, labelX, labelY);
    }
  }
}

function formatNodeLabel(index: number): string {
  return `N-${String(index + 1).padStart(2, '0')}`;
}

const FIELD_SEED = 20260417;

interface NeuralFieldCanvasProps {
  className?: string;
}

export function NeuralFieldCanvas({ className }: NeuralFieldCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<NeuralField | null>(null);
  const reducedMotion = useReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  const [status, setStatus] = useState('Resting network. Select a node or press Stimulate.');

  const handleStatus = useCallback((nextStatus: string) => {
    setStatus(nextStatus);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    let field: NeuralField;
    try {
      field = new NeuralField(canvas, FIELD_SEED, readVizPalette(), reducedMotionRef.current, handleStatus);
    } catch {
      setStatus('The schematic cannot be drawn in this browser.');
      return;
    }
    fieldRef.current = field;

    const resize = () => {
      const rect = wrapper.getBoundingClientRect();
      const width = rect.width || wrapper.clientWidth;
      const height = rect.height || wrapper.clientHeight;
      if (width <= 0 || height <= 0) return;
      field.resize(width, height, window.devicePixelRatio || 1);
    };
    resize();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(wrapper);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        field.setIntersecting(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.05 },
    );
    intersectionObserver.observe(wrapper);

    const handleVisibility = () => field.setPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', handleVisibility);
    field.setPageVisible(document.visibilityState !== 'hidden');

    const themeObserver = new MutationObserver(() => field.setPalette(readVizPalette()));
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return () => {
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      field.destroy();
      fieldRef.current = null;
    };
  }, [handleStatus]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
    fieldRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    fieldRef.current?.pointerMove(event.clientX - rect.left, event.clientY - rect.top);
  };

  const handleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    fieldRef.current?.handleClick(event.clientX - rect.left, event.clientY - rect.top);
  };

  return (
    <div className={cn('flex flex-col', className)}>
      <div ref={wrapperRef} className="relative h-[360px] w-full sm:h-[440px] lg:h-[520px]">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Schematic of an interconnected neural network with 44 nodes. Activity in the schematic is illustrative and is not simulation data."
          className="absolute inset-0 h-full w-full touch-manipulation"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => fieldRef.current?.pointerLeave()}
          onClick={handleClick}
        />
      </div>
      <div className="border-t border-line bg-raised px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <p role="status" aria-live="polite" className="font-mono text-[11px] leading-relaxed text-muted">
            {status}
          </p>
          <Button variant="secondary" size="sm" onClick={() => fieldRef.current?.stimulateRandom()}>
            <Icon name="activity" className="h-4 w-4" />
            Stimulate a neuron
          </Button>
        </div>
        <p className="mt-2 hidden text-xs text-muted sm:block">
          Select any node in the field to stimulate it. Activity spreads through its connections.
        </p>
      </div>
    </div>
  );
}
