export type DevicePlatform = 'WINDOWS' | 'MACOS' | 'LINUX';
export type DeviceStatus = 'ACTIVE' | 'REVOKED';

export interface Device {
  id: string;
  name: string;
  platform: DevicePlatform;
  appVersion: string | null;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
  status: DeviceStatus;
}
