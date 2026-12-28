import { modelRegistry } from '@/engine/registry';
import { ddmModel } from '@/engine/cognition/ddm';

/**
 * Register COGNITION models when this laboratory's lazy chunk loads.
 * Idempotent: calling it again does not throw or duplicate entries.
 */
export function registerCognitionModels(): void {
  if (!modelRegistry.has(ddmModel.id)) {
    modelRegistry.register({ model: ddmModel, laboratoryId: 'cognition' });
  }
}
