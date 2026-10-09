import { alwaysOnTopPayloadSchema } from '../../shared/validation/desktop-api-schemas.js';
import { isAllowedIpcInvokeChannel } from './ipc-channels.js';

export class IpcValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IpcValidationError';
  }
}

export function assertAllowedChannel(channel: string): void {
  if (!isAllowedIpcInvokeChannel(channel)) {
    throw new IpcValidationError('Unknown IPC channel');
  }
}

export function parseAlwaysOnTopPayload(payload: unknown): boolean {
  const parsed = alwaysOnTopPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new IpcValidationError('Invalid always-on-top payload');
  }
  return parsed.data.enabled;
}

export function assertNoPayload(payload: unknown): void {
  if (payload !== undefined && payload !== null) {
    throw new IpcValidationError('Unexpected IPC payload');
  }
}
