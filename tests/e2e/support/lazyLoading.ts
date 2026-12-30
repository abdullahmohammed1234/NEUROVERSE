/**
 * Environment-aware inspection of lazily loaded browser modules.
 *
 * Development requests Vite source URLs such as
 * `/src/laboratories/neurogenesis/NeurogenesisWorkspace.tsx`. Production
 * requests hashed build chunks such as `/assets/NeurogenesisWorkspace-B5VgSARC.js`.
 * Tests use logical module IDs so the same behavioral assertions work in both
 * modes.
 */

export type LaboratoryId =
  | 'neurogenesis'
  | 'memora'
  | 'neurosynth'
  | 'cognition'
  | 'neuropath'
  | 'neuroscape'
  | 'waves'
  | 'neurochem'
  | 'discovery'
  | 'neuroguide';

export type EngineModuleId =
  | 'lif'
  | 'stdp'
  | 'artificial'
  | 'spiking'
  | 'rate-coding'
  | 'ddm'
  | 'waves'
  | 'basal-ganglia'
  | 'neurochem';

const LABORATORY_WORKSPACE_FILES: Record<LaboratoryId, string> = {
  neurogenesis: 'NeurogenesisWorkspace',
  memora: 'MemoraWorkspace',
  neurosynth: 'NeurosynthWorkspace',
  cognition: 'CognitionWorkspace',
  neuropath: 'NeuropathWorkspace',
  neuroscape: 'NeuroscapeWorkspace',
  waves: 'WavesWorkspace',
  neurochem: 'NeurochemWorkspace',
  discovery: 'DiscoveryWorkspace',
  neuroguide: 'NeuroguideWorkspace',
};

const LABORATORY_IDS = Object.keys(LABORATORY_WORKSPACE_FILES) as LaboratoryId[];

// Development loads registry/parameter metadata through shared barrels. Match
// only simulation implementation files so the checks measure the same thing as
// production chunks (which bundle each model implementation separately).
const DEV_ENGINE_SOURCES: readonly { id: EngineModuleId; pattern: RegExp }[] = [
  { id: 'lif', pattern: /\/src\/engine\/neurons\/lif\/model\.ts$/ },
  { id: 'stdp', pattern: /\/src\/engine\/synapses\/stdp\/model\.ts$/ },
  { id: 'artificial', pattern: /\/src\/engine\/learning\/artificial\/(model|network)\.ts$/ },
  { id: 'spiking', pattern: /\/src\/engine\/networks\/spiking\/model\.ts$/ },
  { id: 'rate-coding', pattern: /\/src\/engine\/networks\/rate-coding\/model\.ts$/ },
  { id: 'ddm', pattern: /\/src\/engine\/cognition\/ddm\/model\.ts$/ },
  { id: 'waves', pattern: /\/src\/engine\/signals\/waves\/analysis\.ts$/ },
  { id: 'basal-ganglia', pattern: /\/src\/engine\/networks\/basal-ganglia\/model\.ts$/ },
  { id: 'neurochem', pattern: /\/src\/engine\/synapses\/neurochem\/model\.ts$/ },
];

// The spiking and rate-coding demos share one production chunk. A chunk ID can
// map to more than one logical engine module without losing isolation checks.
const PRODUCTION_ENGINE_CHUNKS: Record<string, readonly EngineModuleId[]> = {
  lif: ['lif'],
  stdp: ['stdp'],
  artificial: ['artificial'],
  'rate-coding': ['spiking', 'rate-coding'],
  ddm: ['ddm'],
  waves: ['waves'],
  'basal-ganglia': ['basal-ganglia'],
  neurochem: ['neurochem'],
};

/** Return the URL pathname without query or hash. */
function pathnameOf(rawUrl: string): string {
  try {
    return new URL(rawUrl).pathname;
  } catch {
    return rawUrl.split(/[?#]/)[0] ?? rawUrl;
  }
}

/**
 * Extract the chunk base name from a production asset URL. Vite hashes have
 * eight base64url characters; the greedy prefix keeps hyphens inside the chunk
 * name (for example `WavesWorkspace-Cn-YJYs1` -> `WavesWorkspace`).
 */
export function productionChunkBase(rawUrl: string): string | null {
  const pathname = pathnameOf(rawUrl);
  const match = /\/assets\/([^/]+)\.js$/.exec(pathname);
  if (!match) return null;
  const fileName = match[1]!;
  const hashed = /^(.+)-[A-Za-z0-9_-]{8}$/.exec(fileName);
  return hashed ? hashed[1]! : fileName;
}

/** Logical laboratory workspaces whose implementation chunk was requested. */
export function loadedLaboratories(requestedUrls: readonly string[]): LaboratoryId[] {
  const loaded = new Set<LaboratoryId>();
  for (const url of requestedUrls) {
    const pathname = pathnameOf(url);
    const devMatch = /\/src\/laboratories\/([^/]+)\//.exec(pathname);
    if (devMatch && LABORATORY_IDS.includes(devMatch[1] as LaboratoryId)) {
      loaded.add(devMatch[1] as LaboratoryId);
      continue;
    }
    const chunkBase = productionChunkBase(url);
    if (!chunkBase) continue;
    const laboratory = LABORATORY_IDS.find(
      (id) => LABORATORY_WORKSPACE_FILES[id] === chunkBase,
    );
    if (laboratory) loaded.add(laboratory);
  }
  return [...loaded];
}

/** Logical simulation engine modules whose implementation chunk was requested. */
export function loadedEngineModules(requestedUrls: readonly string[]): EngineModuleId[] {
  const loaded = new Set<EngineModuleId>();
  for (const url of requestedUrls) {
    const pathname = pathnameOf(url);
    if (pathname.includes('/src/')) {
      for (const source of DEV_ENGINE_SOURCES) {
        if (source.pattern.test(pathname)) loaded.add(source.id);
      }
      continue;
    }
    const chunkBase = productionChunkBase(url);
    if (!chunkBase) continue;
    for (const id of PRODUCTION_ENGINE_CHUNKS[chunkBase] ?? []) loaded.add(id);
  }
  return [...loaded];
}

/** True when a specific lazy chunk (for example BrainViewer3D) was requested. */
export function requestedModuleNamed(requestedUrls: readonly string[], moduleName: string): boolean {
  return requestedUrls.some((url) => {
    const pathname = pathnameOf(url);
    if (pathname.includes('/src/')) {
      return new RegExp(`/${moduleName}\\.(?:tsx?|jsx?)$`).test(pathname);
    }
    return productionChunkBase(url) === moduleName;
  });
}

/**
 * True when a Three.js / 3D viewer asset was requested in either environment.
 * The NEUROSCAPE explorer itself is allowed; its 3D viewer and Three.js are not.
 */
export function requestedThreeDimensionalAssets(requestedUrls: readonly string[]): boolean {
  return requestedUrls.some((url) => {
    const pathname = pathnameOf(url);
    if (/three/i.test(pathname)) return true;
    if (requestedModuleNamed([url], 'BrainViewer3D') || requestedModuleNamed([url], 'NeuronSpatialView')) {
      return true;
    }
    return productionChunkBase(url) === 'react-three-fiber.esm';
  });
}
