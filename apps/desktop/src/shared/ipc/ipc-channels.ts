/**
 * Explicit allowlist of privileged IPC invoke channels used by M11.
 * Do not construct channel names from renderer input.
 */
export const IpcInvokeChannels = {
  applicationGetInfo: 'desktop:application:get-info',
  windowMinimize: 'desktop:window:minimize',
  windowClose: 'desktop:window:close',
  windowSetAlwaysOnTop: 'desktop:window:set-always-on-top',
  windowGetState: 'desktop:window:get-state',
} as const;

export type IpcInvokeChannel = (typeof IpcInvokeChannels)[keyof typeof IpcInvokeChannels];

export const ALLOWED_IPC_INVOKE_CHANNELS: ReadonlySet<string> = new Set(
  Object.values(IpcInvokeChannels),
);

export function isAllowedIpcInvokeChannel(channel: string): channel is IpcInvokeChannel {
  return ALLOWED_IPC_INVOKE_CHANNELS.has(channel);
}
