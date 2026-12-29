import { useCallback, useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CatmullRomCurve3, ConeGeometry, Quaternion, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import {
  BRAIN_CONNECTIONS,
  BRAIN_REGION_BY_ID,
  BRAIN_REGIONS,
  regionAnchor,
  type BrainConnectionType,
  type BrainRegionId,
} from '@/research';
import { clamp } from '@/utils/random';
import { regionConnectionDirection } from './atlasHelpers';

/**
 * NEUROSCAPE — lightweight 3D brain schematic, loaded lazily so Three.js
 * never enters the initial bundle or any other laboratory's chunk.
 *
 * The scene is a simplified educational representation built from ellipsoids
 * and tube edges. It is not anatomically precise, not to scale, and not a
 * simulation. Rendering is demand-based (frameloop="demand"): frames are
 * drawn only when the user rotates, zooms, resets, or changes the highlight.
 * Geometry is disposed on unmount and whenever the highlighted edges change.
 */

export interface BrainViewer3DProps {
  readonly selectedRegionId: BrainRegionId | null;
  readonly selectedConnectionId: string | null;
  readonly highlightedConnectionIds: readonly string[];
  readonly activeRegionIds: readonly BrainRegionId[];
  readonly onSelectRegion: (regionId: BrainRegionId) => void;
}

interface ViewerControl {
  readonly invalidate: () => void;
}

interface RotationState {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  zoom: number;
  targetZoom: number;
  dragging: boolean;
}

const DEFAULT_ROTATION = { x: 0.22, y: -0.45 };
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 1.5;
const BASE_DISTANCE = 9.2;
const CAMERA_FOV = 34;

const REGION_COLOR_KEY: Readonly<Record<BrainRegionId, 'jade' | 'ink' | 'signal' | 'muted'>> = {
  frontal: 'jade',
  parietal: 'jade',
  temporal: 'jade',
  occipital: 'jade',
  cerebellum: 'ink',
  brainstem: 'muted',
  hippocampus: 'signal',
  amygdala: 'signal',
  thalamus: 'jade',
  'basal-ganglia': 'ink',
};

const CONNECTION_COLOR_KEY: Readonly<Record<BrainConnectionType, 'jade' | 'signal' | 'muted'>> = {
  anatomical: 'jade',
  'educational-pathway': 'signal',
  'functional-association': 'muted',
};

interface Tokens {
  readonly jade: string;
  readonly ink: string;
  readonly signal: string;
  readonly muted: string;
}

function readTokens(): Tokens {
  const computed = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => computed.getPropertyValue(name).trim() || fallback;
  return {
    jade: read('--viz-node-jade', '#4c7872'),
    ink: read('--viz-node', '#18252b'),
    signal: read('--viz-signal', '#d4703a'),
    muted: read('--viz-node-inhib', '#8b979a'),
  };
}

function SceneController({ controlRef }: { readonly controlRef: React.RefObject<ViewerControl | null> }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    controlRef.current = { invalidate };
    return () => {
      controlRef.current = null;
    };
  }, [invalidate, controlRef]);
  return null;
}

interface EdgeModel {
  readonly id: string;
  readonly geometry: TubeGeometry;
  readonly colorKey: 'jade' | 'signal' | 'muted';
  readonly selected: boolean;
  readonly emphasis: 'selected' | 'outgoing' | 'incoming' | 'reciprocal' | 'default';
  readonly arrowGeometry: ConeGeometry | null;
  readonly arrowPosition: readonly [number, number, number] | null;
  readonly arrowQuaternion: Quaternion | null;
}

function edgeSignatureFor(
  highlightedConnectionIds: readonly string[],
  selectedConnectionId: string | null,
  selectedRegionId: BrainRegionId | null,
): string {
  const ids = new Set<string>(highlightedConnectionIds);
  if (selectedConnectionId) ids.add(selectedConnectionId);
  return `${ids.size > 0 ? [...ids].sort().join('|') : 'none'}::${selectedRegionId ?? 'no-region'}`;
}

function buildEdges(
  highlightedConnectionIds: readonly string[],
  selectedConnectionId: string | null,
  selectedRegionId: BrainRegionId | null,
): EdgeModel[] {
  const ids = new Set<string>(highlightedConnectionIds);
  if (selectedConnectionId) ids.add(selectedConnectionId);
  return BRAIN_CONNECTIONS.filter((connection) => ids.has(connection.id)).map((connection, index) => {
    const from = regionAnchor(BRAIN_REGION_BY_ID[connection.from]);
    const to = regionAnchor(BRAIN_REGION_BY_ID[connection.to]);
    const start = new Vector3(from[0], from[1], from[2]);
    const end = new Vector3(to[0], to[1], to[2]);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    mid.y += 0.32 + (index % 3) * 0.12;
    mid.z += index % 2 === 0 ? 0.5 : -0.5;
    mid.x += ((index % 3) - 1) * 0.22;
    const curve = new CatmullRomCurve3([start, mid, end]);
    const selected = connection.id === selectedConnectionId;
    const relation = selectedRegionId
      ? regionConnectionDirection(connection, selectedRegionId)
      : null;
    const emphasis: EdgeModel['emphasis'] = selected
      ? 'selected'
      : relation === 'outgoing'
        ? 'outgoing'
        : relation === 'incoming'
          ? 'incoming'
          : relation === 'reciprocal'
            ? 'reciprocal'
            : 'default';
    const radius = selected ? 0.042 : emphasis === 'outgoing' ? 0.032 : emphasis === 'incoming' ? 0.026 : 0.024;
    let arrowGeometry: ConeGeometry | null = null;
    let arrowPosition: readonly [number, number, number] | null = null;
    let arrowQuaternion: Quaternion | null = null;
    if (connection.directed) {
      const arrowPoint = curve.getPointAt(0.8);
      const tangent = curve.getTangentAt(0.8).normalize();
      arrowPosition = [arrowPoint.x, arrowPoint.y, arrowPoint.z];
      arrowQuaternion = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), tangent);
      arrowGeometry = new ConeGeometry(selected ? 0.11 : 0.085, selected ? 0.24 : 0.19, 10);
    }
    return {
      id: connection.id,
      geometry: new TubeGeometry(curve, 22, radius, 6, false),
      colorKey: CONNECTION_COLOR_KEY[connection.type],
      selected,
      emphasis,
      arrowGeometry,
      arrowPosition,
      arrowQuaternion,
    };
  });
}

interface BrainSceneProps extends BrainViewer3DProps {
  readonly rotation: React.RefObject<RotationState>;
  readonly resolvedTheme: string;
}

function BrainScene({
  selectedRegionId,
  selectedConnectionId,
  highlightedConnectionIds,
  activeRegionIds,
  onSelectRegion,
  rotation,
  resolvedTheme,
}: BrainSceneProps) {
  const groupRef = useRef<import('three').Group>(null);
  const reducedMotion = useReducedMotion();
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const sphereGeometry = useMemo(() => new SphereGeometry(1, 30, 22), []);
  const signature = edgeSignatureFor(highlightedConnectionIds, selectedConnectionId, selectedRegionId);
  const edges = useMemo(
    () => buildEdges(highlightedConnectionIds, selectedConnectionId, selectedRegionId),
    // The signature captures all inputs; rebuilding only when the highlight or selected region changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature],
  );

  const tokens = useMemo(() => readTokens(), [resolvedTheme]);

  useEffect(() => () => sphereGeometry.dispose(), [sphereGeometry]);
  useEffect(
    () => () => {
      for (const edge of edges) {
        edge.geometry.dispose();
        edge.arrowGeometry?.dispose();
      }
    },
    [edges],
  );
  useEffect(() => {
    invalidate();
  }, [
    invalidate,
    resolvedTheme,
    selectedRegionId,
    selectedConnectionId,
    highlightedConnectionIds,
    activeRegionIds,
  ]);

  const focusedRegions = useMemo(() => {
    const set = new Set<BrainRegionId>();
    if (selectedRegionId) set.add(selectedRegionId);
    for (const id of activeRegionIds) set.add(id);
    const ids = new Set<string>(highlightedConnectionIds);
    if (selectedConnectionId) ids.add(selectedConnectionId);
    for (const connection of BRAIN_CONNECTIONS) {
      if (!ids.has(connection.id)) continue;
      set.add(connection.from);
      set.add(connection.to);
    }
    return set;
  }, [selectedRegionId, activeRegionIds, highlightedConnectionIds, selectedConnectionId]);

  const hasFocus =
    selectedRegionId !== null || activeRegionIds.length > 0 || focusedRegions.size > 0;

  useFrame((_, delta) => {
    const group = groupRef.current;
    const state = rotation.current;
    if (!group || !state) return;
    if (reducedMotion) {
      state.x = state.targetX;
      state.y = state.targetY;
      state.zoom = state.targetZoom;
    } else {
      const dt = Math.min(delta, 0.05);
      const ease = Math.min(1, dt * 10);
      state.x += (state.targetX - state.x) * ease;
      state.y += (state.targetY - state.y) * ease;
      state.zoom += (state.targetZoom - state.zoom) * ease;
    }
    group.rotation.set(state.x, state.y, 0);

    const aspect = size.height > 0 ? size.width / size.height : 1.6;
    const fitDistance = aspect >= 1.15 ? BASE_DISTANCE : BASE_DISTANCE + (1.15 - aspect) * 6.8;
    camera.position.set(0, 0, fitDistance * state.zoom);
    camera.lookAt(0, -0.22, 0);

    const settled =
      Math.abs(state.targetX - state.x) < 0.0006 &&
      Math.abs(state.targetY - state.y) < 0.0006 &&
      Math.abs(state.targetZoom - state.zoom) < 0.0006;
    if (!settled) invalidate();
  });

  return (
    <group ref={groupRef} rotation={[DEFAULT_ROTATION.x, DEFAULT_ROTATION.y, 0]}>
      {edges.map((edge) => (
        <mesh key={edge.id} geometry={edge.geometry} renderOrder={1}>
          <meshStandardMaterial
            color={tokens[edge.colorKey]}
            roughness={0.7}
            metalness={0}
            emissive={edge.selected ? tokens[edge.colorKey] : '#000000'}
            emissiveIntensity={edge.selected ? 0.35 : edge.emphasis === 'outgoing' || edge.emphasis === 'incoming' || edge.emphasis === 'reciprocal' ? 0.12 : 0}
          />
        </mesh>
      ))}
      {edges.map((edge) =>
        edge.arrowGeometry && edge.arrowPosition && edge.arrowQuaternion ? (
          <mesh
            key={`${edge.id}-arrow`}
            geometry={edge.arrowGeometry}
            position={[edge.arrowPosition[0], edge.arrowPosition[1], edge.arrowPosition[2]]}
            quaternion={edge.arrowQuaternion}
            renderOrder={1}
          >
            <meshStandardMaterial
              color={tokens[edge.colorKey]}
              roughness={0.7}
              metalness={0}
              emissive={edge.selected ? tokens[edge.colorKey] : '#000000'}
              emissiveIntensity={edge.selected ? 0.35 : 0}
            />
          </mesh>
        ) : null,
      )}

      {BRAIN_REGIONS.map((region) =>
        region.shapes.map((shape, shapeIndex) => {
          const isCortex = region.group === 'cerebral-cortex';
          const selected = region.id === selectedRegionId;
          const emphasized = focusedRegions.has(region.id);
          const baseOpacity = isCortex ? 0.3 : 0.92;
          let opacity: number;
          if (!hasFocus) opacity = baseOpacity;
          else if (selected) opacity = isCortex ? 0.46 : 1;
          else if (emphasized) opacity = isCortex ? 0.4 : 0.98;
          else opacity = isCortex ? 0.13 : 0.36;
          const colorKey = REGION_COLOR_KEY[region.id];
          const color = selected ? tokens.signal : tokens[colorKey];
          return (
            <mesh
              key={`${region.id}-${shapeIndex}`}
              geometry={sphereGeometry}
              position={[shape.center[0], shape.center[1], shape.center[2]]}
              rotation={shape.rotation ? [shape.rotation[0], shape.rotation[1], shape.rotation[2]] : [0, 0, 0]}
              scale={[shape.radii[0], shape.radii[1], shape.radii[2]]}
              renderOrder={isCortex ? 3 : 2}
              onClick={(event) => {
                event.stopPropagation();
                onSelectRegion(region.id);
              }}
            >
              <meshStandardMaterial
                color={color}
                transparent={opacity < 1}
                opacity={opacity}
                depthWrite={!isCortex}
                roughness={0.62}
                metalness={0}
                emissive={selected ? tokens.signal : '#000000'}
                emissiveIntensity={selected ? 0.22 : 0}
              />
            </mesh>
          );
        }),
      )}
    </group>
  );
}

/**
 * Interactive 3D brain schematic with manual rotation, zoom buttons (and
 * wheel zoom), camera reset, and demand-based rendering. All coding of
 * regions is mirrored by the accessible region list in the workspace.
 */
export default function BrainViewer3D({
  selectedRegionId,
  selectedConnectionId,
  highlightedConnectionIds,
  activeRegionIds,
  onSelectRegion,
}: BrainViewer3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<ViewerControl | null>(null);
  const lastPointer = useRef({ x: 0, y: 0 });
  const rotation = useRef<RotationState>({
    x: DEFAULT_ROTATION.x,
    y: DEFAULT_ROTATION.y,
    targetX: DEFAULT_ROTATION.x,
    targetY: DEFAULT_ROTATION.y,
    zoom: 1,
    targetZoom: 1,
    dragging: false,
  });
  const { resolved } = useTheme();

  const requestRender = useCallback(() => {
    controlRef.current?.invalidate();
  }, []);

  const adjustZoom = useCallback(
    (factor: number) => {
      const state = rotation.current;
      state.targetZoom = clamp(state.targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
      requestRender();
    },
    [requestRender],
  );

  const resetView = useCallback(() => {
    const state = rotation.current;
    state.targetX = DEFAULT_ROTATION.x;
    state.targetY = DEFAULT_ROTATION.y;
    state.targetZoom = 1;
    requestRender();
  }, [requestRender]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      adjustZoom(event.deltaY < 0 ? 0.92 : 1.08);
    };
    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => element.removeEventListener('wheel', handleWheel);
  }, [adjustZoom]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = rotation.current;
    state.dragging = true;
    lastPointer.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = rotation.current;
    if (!state.dragging) return;
    const dx = event.clientX - lastPointer.current.x;
    const dy = event.clientY - lastPointer.current.y;
    lastPointer.current = { x: event.clientX, y: event.clientY };
    if (dx === 0 && dy === 0) return;
    state.targetY += dx * 0.007;
    state.targetX = clamp(state.targetX + dy * 0.006, -1.1, 1.1);
    requestRender();
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    rotation.current.dragging = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  return (
    <div
      ref={containerRef}
      data-testid="ns-3d-viewer"
      className="relative h-[420px] w-full cursor-grab touch-none select-none overflow-hidden bg-[var(--viz-surface)] active:cursor-grabbing sm:h-[540px]"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0, 0, BASE_DISTANCE], fov: CAMERA_FOV, near: 0.1, far: 60 }}
        aria-label="Simplified three-dimensional brain schematic with ten selectable regions and highlighted connections. Drag to rotate. Use the region list for keyboard and non-3D access."
        role="img"
      >
        <SceneController controlRef={controlRef} />
        <ambientLight intensity={1.2} />
        <directionalLight position={[4, 6, 6]} intensity={2.1} />
        <directionalLight position={[-5, -3, -4]} intensity={0.6} />
        <BrainScene
          selectedRegionId={selectedRegionId}
          selectedConnectionId={selectedConnectionId}
          highlightedConnectionIds={highlightedConnectionIds}
          activeRegionIds={activeRegionIds}
          onSelectRegion={onSelectRegion}
          rotation={rotation}
          resolvedTheme={resolved}
        />
      </Canvas>
      <p className="pointer-events-none absolute left-3 top-3 max-w-[70%] font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
        Simplified schematic · drag to rotate · not to scale
      </p>
      <div
        className="absolute bottom-3 right-3 flex flex-wrap items-center gap-1.5"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => adjustZoom(0.88)}
          aria-label="Zoom in"
          className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-sm border border-line-strong bg-raised px-2 text-sm text-ink transition-colors hover:border-ink"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(1.14)}
          aria-label="Zoom out"
          className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-sm border border-line-strong bg-raised px-2 text-sm text-ink transition-colors hover:border-ink"
        >
          −
        </button>
        <button
          type="button"
          data-testid="ns-camera-reset"
          onClick={resetView}
          className="inline-flex min-h-8 items-center rounded-sm border border-line-strong bg-raised px-2.5 text-xs text-ink transition-colors hover:border-ink"
        >
          Reset view
        </button>
      </div>
    </div>
  );
}
