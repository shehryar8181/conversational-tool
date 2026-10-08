import { z } from 'zod';

import type { EnvironmentName } from '@project/types';

const environmentSchema = z.enum(['development', 'test', 'production']);

export interface RuntimeConfig {
  environment: EnvironmentName;
  serviceName: string;
}

/**
 * Load safe runtime configuration.
 * Only configuration modules may read process.env directly.
 */
export function loadRuntimeConfig(serviceName: string): RuntimeConfig {
  const rawEnvironment = process.env.NODE_ENV ?? 'development';
  const environment = environmentSchema.parse(
    rawEnvironment === 'production' || rawEnvironment === 'test' ? rawEnvironment : 'development',
  );

  return {
    environment,
    serviceName,
  };
}

export function getOptionalEnv(name: string): string | undefined {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') {
    return undefined;
  }
  return value;
}
