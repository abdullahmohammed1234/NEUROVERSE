import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { CatmullRomCurve3, Group, TubeGeometry, Vector3 } from 'three';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { clamp, mulberry32 } from '@/utils/random';

/**
 * Illustrative 3D schematic of a small neuronal network.
 * Loaded lazily so Three.js never enters the initial bundle.
 * This is a static spatial illustration, not simulation data.
 */

interface SomaPosition {
  readonly position: Vector3;
  readonly radius: number;
  readonly jade: boolean;
}

const SOMA_POSITIONS: readonly SomaPosition[] = [
  { position: new Vector3(-2.2, 0.5, 0.1), radius: 0.3, jade: true },
  { position: new Vector3(-0.6, -0.7, 0.4), radius: 0.26, jade: false },
  { position: new Vector3(0.5, 0.9, -0.3), radius: 0.3, jade: true },
  { position: new Vector3(2.0, -0.1, 0.2), radius: 0.27, jade: true },
  { position: new Vector3(0.2, -1.3, -0.5), radius: 0.24, jade: false },
  { position: new Vector3(1.3, 1.4, 0.5), radius: 0.23, jade: false },
];

const CONNECTIONS: readonly [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 0],
  [1, 3],
  [0, 2],
  [2, 5],
  [3, 5],
];

const PROCESS_DIRECTIONS: readonly Vector3[] = [
  new Vector3(-1, 0.6, 0.3),
  new Vector3(-0.4, 1, -0.4),
  new Vector3(0.3, 0.8, 0.7),
  new Vector3(0.9, 0.5, -0.5),
  new Vector3(-0.8, -0.5, 0.6),
  new Vector3(0.2, -1, 0.2),
];

const UP = new Vector3(0, 1, 0);

interface ProcessGeometry {
  readonly geometry: TubeGeometry;
  readonly isAxon: boolean;
}

function buildProcess(soma: SomaPosition, index: number, direction: Vector3, isAxon: boolean): ProcessGeometry {
  const rng = mulberry32(97 + index * 31 + (isAxon ? 7 : 0));
  const dir = direction.clone().normalize();
  const length = isAxon ? 1.35 + rng() * 0.35 : 0.62 + rng() * 0.38;
  const start = soma.position.clone().addScaledVector(dir, soma.radius * 0.7);
  const mid = soma.position
    .clone()
    .addScaledVector(dir, length * 0.55)
    .add(new Vector3((rng() - 0.5) * 0.45, (rng() - 0.5) * 0.35, (rng() - 0.5) * 0.45));
  const end = soma.position
    .clone()
    .addScaledVector(dir, length)
    .add(new Vector3((rng() - 0.5) * 0.5, (rng() - 0.5) * 0.45, (rng() - 0.5) * 0.5));
  end.y = Math.max(end.y, -1.75);
  const curve = new CatmullRomCurve3([start, mid, end]);
  return {
    geometry: new TubeGeometry(curve, 14, isAxon ? 0.026 : 0.02, 5, false),
    isAxon,
  };
}

interface NetworkModel {
  readonly neurons: readonly {
    readonly soma: SomaPosition;
    readonly processes: readonly ProcessGeometry[];
  }[];
  readonly connections: readonly TubeGeometry[];
}

function buildNetwork(): NetworkModel {
  const neurons = SOMA_POSITIONS.map((soma, neuronIndex) => {
    const processes: ProcessGeometry[] = PROCESS_DIRECTIONS.map((direction, directionIndex) =>
      buildProcess(soma, neuronIndex * 10 + directionIndex, direction, false),
    );
    const axonDirection = new Vector3(1, 0.25, 0.1).applyAxisAngle(UP, neuronIndex * 1.3);
    processes.push(buildProcess(soma, neuronIndex * 10 + 9, axonDirection, true));
    return { soma, processes };
  });

  const connections = CONNECTIONS.map(([from, to], edgeIndex) => {
    const a = SOMA_POSITIONS[from].position;
    const b = SOMA_POSITIONS[to].position;
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y += 0.28;
    mid.z += edgeIndex % 2 === 0 ? 0.35 : -0.3;
    return new TubeGeometry(new CatmullRomCurve3([a, mid, b]), 18, 0.013, 5, false);
  });

  return { neurons, connections };
}

interface RotationState {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  dragging: boolean;
}

function NetworkScene({ rotation }: { rotation: React.RefObject<RotationState> }) {
  const groupRef = useRef<Group>(null);
  const reducedMotion = useReducedMotion();
  const { resolved } = useTheme();
  const model = useMemo(() => buildNetwork(), []);

  const styles = useMemo(() => {
    const computed = getComputedStyle(document.documentElement);
    const read = (name: string, fallback: string) => computed.getPropertyValue(name).trim() || fallback;
    return {
      jade: read('--viz-node-jade', '#4c7872'),
      ink: read('--viz-node', '#18252b'),
      muted: read('--viz-line-strong', 'rgba(24,37,43,0.34)'),
      signal: read('--viz-signal', '#d4703a'),
    };
    // Re-read when the theme changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    const state = rotation.current;
    if (!group || !state) return;
    const dt = Math.min(delta, 0.05);
    if (!reducedMotion && !state.dragging) state.targetY += dt * 0.085;
    const ease = Math.min(1, dt * 9);
    state.x += (state.targetX - state.x) * ease;
    state.y += (state.targetY - state.y) * ease;
    group.rotation.set(state.x, state.y, 0);
  });

  return (
    <group ref={groupRef} rotation={[0.18, -0.35, 0]}>
      {/* Connections between neurons */}
      {model.connections.map((geometry, index) => (
        <mesh key={`connection-${index}`} geometry={geometry}>
          <meshStandardMaterial color={styles.muted} roughness={0.9} metalness={0} />
        </mesh>
      ))}

      {model.neurons.map((neuron, neuronIndex) => (
        <group key={`neuron-${neuronIndex}`}>
          <mesh position={neuron.soma.position}>
            <sphereGeometry args={[neuron.soma.radius, 24, 18]} />
            <meshStandardMaterial
              color={neuron.soma.jade ? styles.jade : styles.ink}
              roughness={0.75}
              metalness={0}
            />
          </mesh>
          {neuron.processes.map((process, processIndex) => (
            <mesh key={`process-${processIndex}`} geometry={process.geometry}>
              <meshStandardMaterial
                color={neuron.soma.jade ? styles.jade : styles.ink}
                roughness={0.85}
                metalness={0}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* One highlighted signal locus, matched to the 2D schematic language */}
      <mesh position={[0.65, 1.72, 0.35]}>
        <sphereGeometry args={[0.08, 16, 12]} />
        <meshStandardMaterial color={styles.signal} roughness={0.6} metalness={0} />
      </mesh>
      <mesh position={[-1.75, 1.15, 0.1]}>
        <sphereGeometry args={[0.06, 16, 12]} />
        <meshStandardMaterial color={styles.signal} roughness={0.6} metalness={0} />
      </mesh>
    </group>
  );
}

export default function NeuronSpatialView() {
  const rotation = useRef<RotationState>({ x: 0.18, y: -0.35, targetX: 0.18, targetY: -0.35, dragging: false });
  const lastPointer = useRef({ x: 0, y: 0 });

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    rotation.current.dragging = true;
    lastPointer.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = rotation.current;
    if (!state.dragging) return;
    const dx = event.clientX - lastPointer.current.x;
    const dy = event.clientY - lastPointer.current.y;
    lastPointer.current = { x: event.clientX, y: event.clientY };
    state.targetY += dx * 0.006;
    state.targetX = clamp(state.targetX + dy * 0.005, -0.9, 0.9);
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    rotation.current.dragging = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  return (
    <div
      className="relative h-[360px] w-full cursor-grab touch-none select-none active:cursor-grabbing sm:h-[440px]"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <Canvas
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0, 0.25, 8.6], fov: 36 }}
        aria-label="Illustrative three-dimensional schematic of six connected neurons. Drag to rotate."
        role="img"
      >
        <ambientLight intensity={1.15} />
        <directionalLight position={[4, 6, 5]} intensity={2} />
        <directionalLight position={[-5, -2, -4]} intensity={0.55} />
        <NetworkScene rotation={rotation} />
      </Canvas>
      <p className="pointer-events-none absolute bottom-3 left-4 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
        Drag to rotate · illustrative schematic
      </p>
    </div>
  );
}
