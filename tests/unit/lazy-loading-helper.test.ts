import { describe, expect, it } from 'vitest';
import {
  loadedEngineModules,
  loadedLaboratories,
  productionChunkBase,
  requestedModuleNamed,
  requestedThreeDimensionalAssets,
} from '../e2e/support/lazyLoading';

describe('lazy-loading request inspection', () => {
  it('uses the same logical workspace IDs for Vite development and production URLs', () => {
    expect(loadedLaboratories([
      'http://127.0.0.1:5173/src/laboratories/neurogenesis/NeurogenesisWorkspace.tsx?t=123',
      'http://127.0.0.1:5173/node_modules/.vite/deps/zustand.js',
    ])).toEqual(['neurogenesis']);
    expect(loadedLaboratories([
      'http://127.0.0.1:4173/assets/index-Ce7_OaYd.js',
      'http://127.0.0.1:4173/assets/NeurogenesisWorkspace-B5VgSARC.js',
      'http://127.0.0.1:4173/assets/WavesWorkspace-Cn-YJYs1.js',
    ])).toEqual(['neurogenesis', 'waves']);
  });

  it('does not treat shared pages, docs, or unrelated assets as laboratory workspaces', () => {
    expect(loadedLaboratories([
      'http://127.0.0.1:5173/src/app/pages/LaboratoryDiscoveryPage.tsx',
      'http://127.0.0.1:5173/src/laboratories/challenges/NeuroChallengesWorkspace.tsx',
      'http://127.0.0.1:4173/assets/NeuroChallengesWorkspace-DSOjX51x.js',
      'http://127.0.0.1:4173/assets/DocumentationPage-Dud8O8UQ.js',
      'http://127.0.0.1:4173/assets/parameters-BrX7XUZZ.js',
    ])).toEqual([]);
  });

  it('parses production chunk names with hyphens and exposes engine modules', () => {
    expect(productionChunkBase('http://127.0.0.1:4173/assets/WavesWorkspace-Cn-YJYs1.js')).toBe('WavesWorkspace');
    expect(productionChunkBase('http://127.0.0.1:4173/assets/index-mmesGVis.css')).toBeNull();
    expect(loadedEngineModules([
      'http://127.0.0.1:5173/src/engine/neurons/lif/model.ts',
      'http://127.0.0.1:5173/src/engine/networks/spiking/model.ts',
    ])).toEqual(['lif', 'spiking']);
    expect(loadedEngineModules([
      'http://127.0.0.1:4173/assets/lif-BRPjaZuq.js',
      'http://127.0.0.1:4173/assets/rate-coding-CWsVWVg3.js',
      'http://127.0.0.1:4173/assets/parameters-BrX7XUZZ.js',
    ])).toEqual(['lif', 'spiking', 'rate-coding']);
  });

  it('detects 3D viewer modules and Three.js dependencies in both environments', () => {
    expect(requestedThreeDimensionalAssets([
      'http://127.0.0.1:5173/src/laboratories/neuroscape/NeuroscapeWorkspace.tsx',
    ])).toBe(false);
    expect(requestedThreeDimensionalAssets([
      'http://127.0.0.1:5173/src/laboratories/neuroscape/BrainViewer3D.tsx',
    ])).toBe(true);
    expect(requestedThreeDimensionalAssets([
      'http://127.0.0.1:4173/assets/BrainViewer3D-DawN5pOo.js',
    ])).toBe(true);
    expect(requestedThreeDimensionalAssets([
      'http://127.0.0.1:4173/assets/react-three-fiber.esm-DBWziL7A.js',
    ])).toBe(true);
    expect(requestedModuleNamed([
      'http://127.0.0.1:4173/assets/BrainViewer3D-DawN5pOo.js',
    ], 'BrainViewer3D')).toBe(true);
    expect(requestedModuleNamed([
      'http://127.0.0.1:4173/assets/NeuronSpatialView-Bh_aKgVA.js',
    ], 'NeuronSpatialView')).toBe(true);
  });
});
