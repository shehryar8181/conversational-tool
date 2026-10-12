import {
  isModelRoutingOperation,
  type ModelRoutingOperation,
} from '@project/models';

import { inferFeatureFromOperationId } from '../usage/types.js';

/**
 * Map request operationId conventions onto M41 routing operations.
 * Never parses prompt/transcript content.
 */
export function isModelRoutingOperationFromFeature(
  operationId: string | undefined,
): ModelRoutingOperation | null {
  if (!operationId) {
    return null;
  }
  const feature = inferFeatureFromOperationId(operationId, 'unknown');
  if (feature !== 'unknown' && isModelRoutingOperation(feature)) {
    return feature;
  }
  return null;
}
