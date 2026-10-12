import { describe, expect, it } from 'vitest';

import { IpcInvokeChannels, isAllowedIpcInvokeChannel } from './ipc-channels.js';

describe('IPC channel registry', () => {
  it('allowlists only the approved invoke channels', () => {
    expect(Object.values(IpcInvokeChannels)).toEqual([
      'desktop:application:get-info',
      'desktop:window:minimize',
      'desktop:window:close',
      'desktop:window:set-always-on-top',
      'desktop:window:get-state',
      'desktop:auth:get-snapshot',
      'desktop:auth:sign-in',
      'desktop:auth:sign-out',
      'desktop:auth:open-external',
      'desktop:realtime:get-snapshot',
      'desktop:realtime:start',
      'desktop:realtime:stop',
      'desktop:transcription:set-microphone-allowed',
      'desktop:transcription:start',
      'desktop:transcription:send-audio-chunk',
      'desktop:transcription:stop',
      'desktop:assistance:configure',
      'desktop:assistance:request',
      'desktop:assistance:copy-text',
      'desktop:audio:list-sources',
      'desktop:audio:set-loopback-allowed',
      'desktop:professional-profile:get',
      'desktop:professional-profile:save',
      'desktop:professional-profile:set-personalization',
      'desktop:professional-profile:delete',
      'desktop:resume-import:upload',
      'desktop:resume-import:get-pending',
      'desktop:resume-import:analyze',
      'desktop:resume-import:update-draft',
      'desktop:resume-import:confirm',
      'desktop:resume-import:discard',
      'desktop:conversation-history:list',
      'desktop:conversation-history:get',
      'desktop:conversation-history:ensure-session',
      'desktop:conversation-history:end-session',
      'desktop:conversation-history:record-turn',
      'desktop:conversation-history:delete',
      'desktop:screen-capture:list-sources',
      'desktop:screen-capture:capture',
      'desktop:screen-change:start',
      'desktop:screen-change:stop',
      'desktop:screen-change:get-snapshot',
      'desktop:screen-vision:understand',
      'desktop:language-barrier:translate',
      'desktop:language-barrier:suggest-reply',
      'desktop:updater:get-snapshot',
      'desktop:updater:check',
      'desktop:updater:download',
      'desktop:updater:install',
      'desktop:product-analytics:get-consent',
      'desktop:product-analytics:set-consent',
      'desktop:product-analytics:track',
    ]);
  });

  it('rejects unknown channels', () => {
    expect(isAllowedIpcInvokeChannel('desktop:window:minimize')).toBe(true);
    expect(isAllowedIpcInvokeChannel('desktop:auth:get-snapshot')).toBe(true);
    expect(isAllowedIpcInvokeChannel('desktop:realtime:start')).toBe(true);
    expect(isAllowedIpcInvokeChannel('desktop:transcription:start')).toBe(true);
    expect(isAllowedIpcInvokeChannel('desktop:auth:login')).toBe(false);
    expect(isAllowedIpcInvokeChannel('arbitrary')).toBe(false);
  });
});
