/**
 * Shared domain types only.
 * No infrastructure or framework-specific imports.
 */

export type EnvironmentName = 'development' | 'test' | 'production';

export type ServiceName = 'api' | 'worker' | 'web' | 'admin' | 'desktop';

export interface HealthStatus {
  status: 'ok' | 'degraded' | 'error';
  service: ServiceName;
  environment: EnvironmentName;
}

export interface UserId {
  readonly value: string;
}

export interface DeviceId {
  readonly value: string;
}

export interface SessionId {
  readonly value: string;
}

export type { ApiErrorBody, ApiErrorCode, ApiErrorResponse } from './api-error.js';
