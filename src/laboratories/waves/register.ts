import { modelRegistry } from '@/engine/registry';
import { wavesModel } from '@/engine/signals/waves';

/**
 * Register WAVES models when this laboratory's lazy chunk loads.
 * Idempotent: calling it again does not throw or duplicate entries.
 */
export function registerWavesModels(): void {
  if (!modelRegistry.has(wavesModel.id)) {
    modelRegistry.register({ model: wavesModel, laboratoryId: 'waves' });
  }
}
