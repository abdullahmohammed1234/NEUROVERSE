import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  BufferAttribute,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import {
  BRAIN_CONNECTIONS,
  BRAIN_REGION_BY_ID,
  BRAIN_REGIONS,
  BRAIN_STRUCTURE_CLASS_BY_ID,
  BRAIN_STRUCTURE_CLASS_LABELS,
  regionHemisphereLabel,
  type BrainConnectionType,
  type BrainRegionId,
} from '@/research';
import { clamp } from '@/utils/random';
import { regionConnectionDirection } from './atlasHelpers';
import {
  CORTICAL_REGION_IDS,
  buildBrainstemGeometry,
  buildCerebellumGeometry,
  buildCerebrumGeometry,
  classifyCorticalRegion,
  corticalLobeWeights,
  type CorticalRegionId,
} from './brainGeometry';

/**
 * NEUROSCAPE — lightweight 3D brain schematic, loaded lazily so Three.js
 * never enters the initial bundle or any other laboratory's chunk.
 *
 * The main silhouette is one continuous procedural cortical shell with a
 * folded surface, paired hemispheres, and schematic lobes. A shaped cerebellum
 * and tapered brainstem sit beneath it, and deep structures use the coarse
 * region shapes from `src/research/brainAnatomy.ts`. This is a simplified
 * educational representation, not a scan, atlas, or simulation. Rendering is
 * demand-based (frameloop="demand"): frames are drawn only when the user
 * rotates, zooms, resets, or changes the highlight. Geometry is disposed on
 * unmount and whenever the highlighted edges or cortical patches change.
 */

export interface BrainViewer3DProps {
  readonly selectedRegionId: BrainRegionId | null;
  readonly selectedConnectionId: string | null;
  readonly highlightedConnectionIds: readonly string[];
  readonly activeRegionIds: readonly BrainRegionId[];
  readonly onSelectRegion: (regionId: BrainRegionId) => void;
  /** Optional hover callback used by the DOM hover label. */
  readonly onHoverRegion?: (regionId: BrainRegionId | null) => void;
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

const DEFAULT_ROTATION = { x: 0.16, y: -1.12 };
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 1.5;
const BASE_DISTANCE = 8.9;
const CAMERA_FOV = 34;
const LOOK_AT_Y = -0.2;

type PaletteKey =
  | 'jade'
  | 'signal'
  | 'muted'
  | 'cerebellum'
  | 'hippocampus'
  | 'amygdala'
  | 'basal'
  | 'pathTint';

const REGION_COLOR_KEY: Readonly<Record<BrainRegionId, PaletteKey>> = {
  frontal: 'jade',
  parietal: 'jade',
  temporal: 'jade',
  occipital: 'jade',
  cerebellum: 'cerebellum',
  brainstem: 'muted',
  hippocampus: 'hippocampus',
  amygdala: 'amygdala',
  thalamus: 'jade',
  'basal-ganglia': 'basal',
};

const CONNECTION_COLOR_KEY: Readonly<Record<BrainConnectionType, 'jade' | 'signal' | 'muted'>> = {
  anatomical: 'jade',
  'educational-pathway': 'signal',
  'functional-association': 'muted',
};

/**
 * Visual edge anchors for the right-hemisphere/lateral view plus midline
 * structures. They follow the curated region positions in brainAnatomy.ts and
 * sit on or inside the new shell; the raw `regionAnchor` helper (which mirrors
 * bilateral shapes to x = 0) is kept for data compatibility.
 */
/**
 * Frontal endpoints are spread across the lobe so the six frontal
 * connections fan out from distinct points instead of one crowded anchor.
 */
const CONNECTION_ENDPOINT_OVERRIDE: Readonly<Record<string, readonly [number, number, number]>> = {
  'thalamus-to-frontal:to': [0.55, 0.8, 0.95],
  'frontal-to-thalamus:from': [0.82, 0.55, 0.95],
  'frontal-to-basal-ganglia:from': [1.02, 0.36, 0.7],
  'frontal-to-brainstem:from': [0.34, 0.18, 1.15],
  'frontal-to-hippocampus:from': [0.58, 0.12, 1.14],
  'amygdala-to-frontal:to': [0.9, 0.84, 0.82],
};

const REGION_VISUAL_ANCHOR: Readonly<Record<BrainRegionId, readonly [number, number, number]>> = {
  frontal: [0.78, 0.68, 1.08],
  parietal: [0.82, 0.88, -0.22],
  temporal: [1.3, -0.28, 0.25],
  occipital: [0.6, 0.42, -1.34],
  cerebellum: [0.42, -1.02, -1.2],
  brainstem: [0, -1.08, -0.3],
  hippocampus: [0.72, -0.42, -0.42],
  amygdala: [0.78, -0.58, 0.38],
  thalamus: [0.36, 0.05, -0.2],
  'basal-ganglia': [0.88, 0.3, 0.35],
};

function isCorticalRegion(regionId: string): regionId is CorticalRegionId {
  return (CORTICAL_REGION_IDS as readonly string[]).includes(regionId);
}

function mixHex(first: string, second: string, amount: number): string {
  return `#${new Color(first).lerp(new Color(second), amount).getHexString()}`;
}

function scaleHex(hex: string, factor: number): string {
  return `#${new Color(hex).multiplyScalar(factor).getHexString()}`;
}

interface Tokens {
  readonly shade: string;
  readonly jade: string;
  readonly signal: string;
  readonly muted: string;
  readonly cerebellum: string;
  readonly hippocampus: string;
  readonly amygdala: string;
  readonly basal: string;
  readonly pathTint: string;
  readonly edgeJade: string;
  readonly edgeSignal: string;
  readonly edgeMuted: string;
}

function readTokens(dark: boolean): Tokens {
  const computed = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => computed.getPropertyValue(name).trim() || fallback;
  const rawJade = read('--viz-node-jade', '#4c7872');
  const ink = read('--viz-node', '#18252b');
  const rawSignal = read('--viz-signal', '#d4703a');
  const rawMuted = read('--viz-node-inhib', '#8b979a');
  // In the light theme `--viz-node` is a dark pigment, so mixing toward it
  // deepens the cerebellum and basal ganglia. In the dark theme that token is
  // cream text ink; mixing toward it made large 3D surfaces pale and flat.
  // Use a dedicated deep shade for the dark theme instead, and keep the light
  // palette exactly as approved.
  const shade = dark ? '#061115' : ink;
  // Dark-theme visualisation tokens are tuned for thin chart marks on a dark
  // field; large lit 3D surfaces need a deeper base tone to show form.
  const jade = dark ? scaleHex(rawJade, 0.58) : rawJade;
  const signal = dark ? scaleHex(rawSignal, 0.8) : rawSignal;
  const muted = dark ? scaleHex(rawMuted, 0.7) : rawMuted;
  return {
    shade,
    jade,
    signal,
    muted,
    cerebellum: mixHex(jade, shade, 0.42),
    hippocampus: mixHex(jade, muted, 0.4),
    amygdala: mixHex(signal, muted, 0.4),
    basal: mixHex(jade, shade, dark ? 0.56 : 0.62),
    pathTint: mixHex(jade, signal, 0.3),
    // Keep connection tubes legible against the deeper dark-theme cortex by
    // using the unscaled chart tokens for the overlay.
    edgeJade: dark ? rawJade : jade,
    edgeSignal: dark ? rawSignal : signal,
    edgeMuted: dark ? rawMuted : muted,
  };
}

function edgeColorFor(edge: EdgeModel, tokens: Tokens): string {
  if (edge.colorKey === 'jade') return tokens.edgeJade;
  if (edge.colorKey === 'signal') return tokens.edgeSignal;
  return tokens.edgeMuted;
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

function endpointJitter(
  connectionId: string,
  endpoint: 'from' | 'to',
  regionId: BrainRegionId,
): readonly [number, number, number] {
  const amount = isCorticalRegion(regionId)
    ? 0.15
    : regionId === 'cerebellum' || regionId === 'brainstem'
      ? 0.08
      : 0.035;
  const seedText = `${connectionId}:${endpoint}:${regionId}`;
  let hash = 2166136261;
  for (let index = 0; index < seedText.length; index += 1) {
    hash ^= seedText.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const unit = (shift: number) => (((hash >>> shift) & 255) / 255) * 2 - 1;
  return [unit(0) * amount, unit(8) * amount * 0.65, unit(16) * amount * 0.85];
}

function buildEdges(
  highlightedConnectionIds: readonly string[],
  selectedConnectionId: string | null,
  selectedRegionId: BrainRegionId | null,
): EdgeModel[] {
  const ids = new Set<string>(highlightedConnectionIds);
  if (selectedConnectionId) ids.add(selectedConnectionId);
  return BRAIN_CONNECTIONS.filter((connection) => ids.has(connection.id)).map((connection, index) => {
    const from = REGION_VISUAL_ANCHOR[connection.from];
    const to = REGION_VISUAL_ANCHOR[connection.to];
    const fromOverride = CONNECTION_ENDPOINT_OVERRIDE[`${connection.id}:from`];
    const toOverride = CONNECTION_ENDPOINT_OVERRIDE[`${connection.id}:to`];
    const start = new Vector3(...(fromOverride ?? from)).add(
      new Vector3(...endpointJitter(connection.id, 'from', connection.from)),
    );
    const end = new Vector3(...(toOverride ?? to)).add(
      new Vector3(...endpointJitter(connection.id, 'to', connection.to)),
    );
    const mid = start.clone().add(end).multiplyScalar(0.5);
    const radial = new Vector3(mid.x, mid.y + 0.12, mid.z * 0.82);
    if (radial.lengthSq() < 0.01) radial.set(0, 1, 0);
    radial.normalize();
    const corticalEdge = isCorticalRegion(connection.from) || isCorticalRegion(connection.to);
    mid.addScaledVector(radial, corticalEdge ? 0.14 + (index % 3) * 0.05 : 0.05 + (index % 3) * 0.03);
    // A small deterministic lateral offset keeps reciprocal or parallel edges
    // visually separable without random placement.
    const lateral = new Vector3(radial.z, 0, -radial.x);
    if (lateral.lengthSq() < 0.001) lateral.set(1, 0, 0);
    lateral.normalize();
    mid.addScaledVector(lateral, ((index % 3) - 1) * 0.05);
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
    const radius = selected ? 0.04 : emphasis === 'outgoing' ? 0.027 : emphasis === 'incoming' ? 0.023 : 0.02;
    let arrowGeometry: ConeGeometry | null = null;
    let arrowPosition: readonly [number, number, number] | null = null;
    let arrowQuaternion: Quaternion | null = null;
    if (connection.directed) {
      const arrowPoint = curve.getPointAt(0.84);
      const tangent = curve.getTangentAt(0.84).normalize();
      arrowPosition = [arrowPoint.x, arrowPoint.y, arrowPoint.z];
      arrowQuaternion = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), tangent);
      arrowGeometry = new ConeGeometry(selected ? 0.092 : 0.062, selected ? 0.21 : 0.14, 10);
    }
    return {
      id: connection.id,
      geometry: new TubeGeometry(curve, 26, radius, 7, false),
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
  onHoverRegion,
  rotation,
  resolvedTheme,
}: BrainSceneProps) {
  const groupRef = useRef<import('three').Group>(null);
  const reducedMotion = useReducedMotion();
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const unitSphere = useMemo(() => new SphereGeometry(1, 32, 24), []);
  const cerebrum = useMemo(() => buildCerebrumGeometry(), []);
  const cerebellumGeometry = useMemo(() => buildCerebellumGeometry(), []);
  const brainstemGeometry = useMemo(() => buildBrainstemGeometry(), []);
  const signature = edgeSignatureFor(highlightedConnectionIds, selectedConnectionId, selectedRegionId);
  const edges = useMemo(
    () => buildEdges(highlightedConnectionIds, selectedConnectionId, selectedRegionId),
    // The signature captures all inputs; rebuilding only when the highlight or selected region changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature],
  );
  const tokens = useMemo(() => readTokens(resolvedTheme === 'dark'), [resolvedTheme]);
  const activeCorticalIds = useMemo(() => {
    const ids = new Set<CorticalRegionId>();
    for (const id of activeRegionIds) {
      if (isCorticalRegion(id)) ids.add(id);
    }
    if (selectedRegionId && isCorticalRegion(selectedRegionId)) ids.add(selectedRegionId);
    return ids;
  }, [activeRegionIds, selectedRegionId]);

  const cortexTints = useMemo(() => {
    const jade = new Color(tokens.jade);
    const shade = new Color(tokens.shade);
    const dark = resolvedTheme === 'dark';
    return {
      frontal: jade.clone().lerp(shade, 0.02),
      parietal: jade.clone().lerp(shade, 0.1),
      temporal: jade.clone().lerp(shade, dark ? 0.2 : 0.18),
      occipital: jade.clone().lerp(shade, dark ? 0.3 : 0.26),
    } as const;
  }, [resolvedTheme, tokens]);

  // Per-vertex lobe tints stay subtle; the selected lobe blends smoothly
  // toward the signal colour using the same boundary field as click mapping.
  // Continuous vertex weights avoid a jagged triangle-edge highlight.
  useMemo(() => {
    const position = cerebrum.geometry.getAttribute('position') as BufferAttribute;
    const colors = new Float32Array(position.count * 3);
    const signal = new Color(tokens.signal);
    const pathTint = new Color(tokens.pathTint);
    const selectedCortical =
      selectedRegionId && isCorticalRegion(selectedRegionId) ? selectedRegionId : null;
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      const x = position.getX(vertex);
      const y = position.getY(vertex);
      const z = position.getZ(vertex);
      const weights = corticalLobeWeights(x, y, z);
      const tint = new Color(0, 0, 0);
      let otherActiveWeight = 0;
      for (const id of CORTICAL_REGION_IDS) {
        const weight = weights[id];
        const base = cortexTints[id];
        tint.r += base.r * weight;
        tint.g += base.g * weight;
        tint.b += base.b * weight;
        if (id !== selectedCortical) otherActiveWeight += weights[id] * (activeCorticalIds.has(id) ? 1 : 0);
      }
      if (selectedCortical) tint.lerp(signal, 0.84 * weights[selectedCortical]);
      if (otherActiveWeight > 0) tint.lerp(pathTint, Math.min(0.4, 0.34 * otherActiveWeight));
      colors[vertex * 3] = tint.r;
      colors[vertex * 3 + 1] = tint.g;
      colors[vertex * 3 + 2] = tint.b;
    }
    cerebrum.geometry.setAttribute('color', new BufferAttribute(colors, 3));
  }, [activeCorticalIds, cerebrum, cortexTints, selectedRegionId, tokens.pathTint, tokens.signal]);

  useEffect(
    () => () => {
      unitSphere.dispose();
    },
    [unitSphere],
  );
  useEffect(() => () => cerebrum.geometry.dispose(), [cerebrum]);
  useEffect(() => () => cerebellumGeometry.dispose(), [cerebellumGeometry]);
  useEffect(() => () => brainstemGeometry.dispose(), [brainstemGeometry]);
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

  const selectedRegion = selectedRegionId ? BRAIN_REGION_BY_ID[selectedRegionId] : null;
  const selectedIsDeep = selectedRegion?.group === 'subcortical';
  const activeDeep = activeRegionIds.some((id) => BRAIN_REGION_BY_ID[id]?.group === 'subcortical');
  const selectedConnection = selectedConnectionId
    ? BRAIN_CONNECTIONS.find((connection) => connection.id === selectedConnectionId) ?? null
    : null;
  const connectionIsDeep = selectedConnection
    ? BRAIN_REGION_BY_ID[selectedConnection.from].group === 'subcortical' ||
      BRAIN_REGION_BY_ID[selectedConnection.to].group === 'subcortical'
    : false;
  // Deep structures stay hidden behind a solid cortical surface until the
  // user selects a deep region, a deep connection, or a path that includes one.
  const revealDeep = selectedIsDeep || activeDeep || connectionIsDeep;
  // Fade the cortical shell only when an internal structure needs inspection.
  // Otherwise the default view stays solid, so deep and hindbrain geometry
  // does not ghost through the cortex from unusual viewing angles.
  const shellOpacity = selectedIsDeep ? 0.36 : activeDeep ? 0.55 : connectionIsDeep ? 0.64 : 1;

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
    const fitDistance = aspect >= 1.15 ? BASE_DISTANCE : BASE_DISTANCE + (1.15 - aspect) * 8.2;
    camera.position.set(0, 0, fitDistance * state.zoom);
    camera.lookAt(0, LOOK_AT_Y, 0);

    const settled =
      Math.abs(state.targetX - state.x) < 0.0006 &&
      Math.abs(state.targetY - state.y) < 0.0006 &&
      Math.abs(state.targetZoom - state.zoom) < 0.0006;
    if (!settled) invalidate();
  });

  const handleCortexClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    const faceIndex = (event as ThreeEvent<MouseEvent> & { readonly faceIndex?: number }).faceIndex;
    if (faceIndex !== undefined) {
      const region = cerebrum.faceRegions[faceIndex];
      if (region) {
        onSelectRegion(region);
        return;
      }
    }
    const local = event.object.worldToLocal(event.point.clone());
    onSelectRegion(classifyCorticalRegion(local.x, local.y, local.z));
  };

  const handleCortexMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (rotation.current?.dragging) {
      onHoverRegion?.(null);
      return;
    }
    const faceIndex = (event as ThreeEvent<PointerEvent> & { readonly faceIndex?: number }).faceIndex;
    if (faceIndex !== undefined) {
      const region = cerebrum.faceRegions[faceIndex];
      if (region) {
        onHoverRegion?.(region);
        return;
      }
    }
    const local = event.object.worldToLocal(event.point.clone());
    onHoverRegion?.(classifyCorticalRegion(local.x, local.y, local.z));
  };

  const handleRegionOut = () => {
    onHoverRegion?.(null);
  };

  return (
    <group ref={groupRef} rotation={[DEFAULT_ROTATION.x, DEFAULT_ROTATION.y, 0]}>
      {edges.map((edge) => {
        const color = edgeColorFor(edge, tokens);
        return (
          <mesh key={edge.id} geometry={edge.geometry} renderOrder={8}>
            <meshStandardMaterial
              color={color}
              roughness={0.62}
              metalness={0}
              transparent
              opacity={edge.selected ? 1 : revealDeep ? 0.95 : 0.66}
              depthWrite={false}
              depthTest={false}
              emissive={edge.selected ? color : '#000000'}
              emissiveIntensity={
                edge.selected
                  ? 0.4
                  : edge.emphasis === 'outgoing' || edge.emphasis === 'incoming' || edge.emphasis === 'reciprocal'
                    ? 0.18
                    : 0
              }
            />
          </mesh>
        );
      })}
      {edges.map((edge) =>
        edge.arrowGeometry && edge.arrowPosition && edge.arrowQuaternion ? (
          <mesh
            key={`${edge.id}-arrow`}
            geometry={edge.arrowGeometry}
            position={[edge.arrowPosition[0], edge.arrowPosition[1], edge.arrowPosition[2]]}
            quaternion={edge.arrowQuaternion}
            renderOrder={8}
          >
            <meshStandardMaterial
              color={edgeColorFor(edge, tokens)}
              roughness={0.62}
              metalness={0}
              transparent
              opacity={edge.selected ? 1 : revealDeep ? 0.95 : 0.66}
              depthWrite={false}
              depthTest={false}
              emissive={edge.selected ? edgeColorFor(edge, tokens) : '#000000'}
              emissiveIntensity={edge.selected ? 0.4 : 0}
            />
          </mesh>
        ) : null,
      )}

      {/* Deep nuclei and region shapes from the curated anatomy registry. */}
      {revealDeep &&
        BRAIN_REGIONS.filter((region) => region.group === 'subcortical').map((region) =>
          region.shapes.map((shape, shapeIndex) => {
          const selected = region.id === selectedRegionId;
          const emphasized = focusedRegions.has(region.id);
          const opacity = selected ? 1 : emphasized ? 0.9 : resolvedTheme === 'dark' ? 0.62 : 0.48;
          const color = selected ? tokens.signal : tokens[REGION_COLOR_KEY[region.id]];
          return (
            <mesh
              key={`${region.id}-${shapeIndex}`}
              geometry={unitSphere}
              position={[shape.center[0], shape.center[1], shape.center[2]]}
              rotation={shape.rotation ? [shape.rotation[0], shape.rotation[1], shape.rotation[2]] : [0, 0, 0]}
              // Slightly reduce the coarse nuclear volumes for the unified
              // shell while keeping every curated centre and relative position.
              scale={[shape.radii[0] * 0.78, shape.radii[1] * 0.78, shape.radii[2] * 0.78]}
              renderOrder={1}
              onClick={(event) => {
                event.stopPropagation();
                onSelectRegion(region.id);
              }}
              onPointerMove={(event) => {
                event.stopPropagation();
                if (!rotation.current?.dragging) onHoverRegion?.(region.id);
              }}
              onPointerOut={handleRegionOut}
            >
              <meshStandardMaterial
                color={color}
                transparent={opacity < 1}
                opacity={opacity}
                roughness={0.7}
                metalness={0.02}
                emissive={selected ? tokens.signal : '#000000'}
                emissiveIntensity={selected ? 0.3 : 0}
              />
            </mesh>
          );
        }),
        )}

      {/* Unified folded cortical shell. */}
      <mesh
        geometry={cerebrum.geometry}
        onClick={handleCortexClick}
        onPointerMove={handleCortexMove}
        onPointerOut={handleRegionOut}
        renderOrder={2}
      >
        <meshStandardMaterial
          vertexColors
          transparent
          opacity={shellOpacity}
          depthWrite={!revealDeep}
          roughness={0.8}
          metalness={0.02}
          emissive={tokens.jade}
          emissiveIntensity={0.05}
        />
      </mesh>

      {/* Cerebellum with horizontal folia, tucked beneath the occipital lobes. */}
      <mesh
        geometry={cerebellumGeometry}
        position={[0, -1.0, -1.23]}
        rotation={[0.11, 0, 0]}
        renderOrder={1}
        onClick={(event) => {
          event.stopPropagation();
          onSelectRegion('cerebellum');
        }}
        onPointerMove={(event) => {
          event.stopPropagation();
          if (!rotation.current?.dragging) onHoverRegion?.('cerebellum');
        }}
        onPointerOut={handleRegionOut}
      >
        <meshStandardMaterial
          color={selectedRegionId === 'cerebellum' ? tokens.signal : tokens[REGION_COLOR_KEY.cerebellum]}
          roughness={0.82}
          metalness={0.02}
          emissive={selectedRegionId === 'cerebellum' ? tokens.signal : '#000000'}
          emissiveIntensity={selectedRegionId === 'cerebellum' ? 0.26 : 0}
        />
      </mesh>

      {/* Tapered brainstem with pons bulge and medulla. */}
      <mesh
        geometry={brainstemGeometry}
        position={[0, -1.04, -0.16]}
        rotation={[0.14, 0, 0]}
        renderOrder={1}
        onClick={(event) => {
          event.stopPropagation();
          onSelectRegion('brainstem');
        }}
        onPointerMove={(event) => {
          event.stopPropagation();
          if (!rotation.current?.dragging) onHoverRegion?.('brainstem');
        }}
        onPointerOut={handleRegionOut}
      >
        <meshStandardMaterial
          color={selectedRegionId === 'brainstem' ? tokens.signal : tokens[REGION_COLOR_KEY.brainstem]}
          roughness={0.8}
          metalness={0.02}
          emissive={selectedRegionId === 'brainstem' ? tokens.signal : '#000000'}
          emissiveIntensity={selectedRegionId === 'brainstem' ? 0.26 : 0}
        />
      </mesh>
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
  const dragOrigin = useRef({ x: 0, y: 0 });
  const dragCaptured = useRef(false);
  const [hoveredRegionId, setHoveredRegionId] = useState<BrainRegionId | null>(null);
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

  const handleHoverRegion = useCallback((regionId: BrainRegionId | null) => {
    setHoveredRegionId(regionId);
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
    // Capture phase keeps drag rotation working even when R3F handles the
    // pointer event on the canvas first. Ignore drags that start on controls.
    // Do not capture the pointer yet: pointer capture on pointer down would
    // steal the pointer-up event from the R3F canvas and suppress region
    // clicks. Capture starts only when the pointer actually moves as a drag.
    if (event.button !== 0) return;
    if ((event.target as HTMLElement | null)?.closest('button')) return;
    setHoveredRegionId(null);
    const state = rotation.current;
    state.dragging = true;
    lastPointer.current = { x: event.clientX, y: event.clientY };
    dragOrigin.current = { x: event.clientX, y: event.clientY };
    dragCaptured.current = false;
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = rotation.current;
    if (!state.dragging) return;
    if (!dragCaptured.current) {
      const travelX = event.clientX - dragOrigin.current.x;
      const travelY = event.clientY - dragOrigin.current.y;
      if (Math.hypot(travelX, travelY) < 3) return;
      dragCaptured.current = true;
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // Pointer capture is best-effort; drag rotation still works inside the viewer.
      }
    }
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
    dragCaptured.current = false;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid="ns-3d-viewer"
      className="relative h-[420px] w-full cursor-grab touch-none select-none overflow-hidden bg-[var(--viz-surface)] active:cursor-grabbing sm:h-[540px]"
      onPointerDownCapture={handlePointerDown}
      onPointerMoveCapture={handlePointerMove}
      onPointerUpCapture={endDrag}
      onPointerCancelCapture={endDrag}
      onPointerLeave={() => setHoveredRegionId(null)}
    >
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0, 0, BASE_DISTANCE], fov: CAMERA_FOV, near: 0.1, far: 60 }}
        aria-label="Simplified three-dimensional brain schematic with a folded cortical surface, cerebellum, brainstem, and ten selectable regions. Drag to rotate. Use the region list for keyboard and non-3D access."
        role="img"
      >
        <SceneController controlRef={controlRef} />
        <ambientLight intensity={resolved === 'dark' ? 0.14 : 0.34} />
        <hemisphereLight
          args={resolved === 'dark' ? ['#e4efeb', '#142326', 0.2] : ['#fff8ec', '#3f5152', 0.38]}
        />
        <directionalLight position={[4.5, 7, 6]} intensity={resolved === 'dark' ? 1.45 : 1.3} />
        <directionalLight position={[-6, -1, -4]} intensity={resolved === 'dark' ? 0.16 : 0.32} />
        <directionalLight
          position={[-2, 4, -6]}
          intensity={resolved === 'dark' ? 0.6 : 0.24}
          color={resolved === 'dark' ? '#a9c9ce' : '#ffffff'}
        />
        <BrainScene
          selectedRegionId={selectedRegionId}
          selectedConnectionId={selectedConnectionId}
          highlightedConnectionIds={highlightedConnectionIds}
          activeRegionIds={activeRegionIds}
          onSelectRegion={onSelectRegion}
          onHoverRegion={handleHoverRegion}
          rotation={rotation}
          resolvedTheme={resolved}
        />
      </Canvas>
      <p className="pointer-events-none absolute left-3 top-3 max-w-[70%] font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
        Simplified schematic · drag to rotate · not to scale
      </p>
      {hoveredRegionId ? (
        <p
          data-testid="ns-3d-hover"
          className="pointer-events-none absolute bottom-3 left-3 max-w-[60%] rounded-sm border border-line bg-raised px-2.5 py-1.5 text-xs text-ink"
        >
          <span className="font-medium">{BRAIN_REGION_BY_ID[hoveredRegionId].name}</span>
          <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
            {BRAIN_STRUCTURE_CLASS_LABELS[BRAIN_STRUCTURE_CLASS_BY_ID[hoveredRegionId]]} ·{' '}
            {regionHemisphereLabel(BRAIN_REGION_BY_ID[hoveredRegionId])}
          </span>
        </p>
      ) : null}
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
