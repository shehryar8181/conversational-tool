/**
 * Explicit allowlist of privileged IPC invoke channels.
 * Do not construct channel names from renderer input.
 */
export const IpcInvokeChannels = {
  applicationGetInfo: 'desktop:application:get-info',
  windowMinimize: 'desktop:window:minimize',
  windowClose: 'desktop:window:close',
  windowSetAlwaysOnTop: 'desktop:window:set-always-on-top',
  windowGetState: 'desktop:window:get-state',
  authGetSnapshot: 'desktop:auth:get-snapshot',
  authSignIn: 'desktop:auth:sign-in',
  authSignOut: 'desktop:auth:sign-out',
  authOpenExternal: 'desktop:auth:open-external',
  realtimeGetSnapshot: 'desktop:realtime:get-snapshot',
  realtimeStart: 'desktop:realtime:start',
  realtimeStop: 'desktop:realtime:stop',
  transcriptionSetMicrophoneAllowed: 'desktop:transcription:set-microphone-allowed',
  transcriptionStart: 'desktop:transcription:start',
  transcriptionSendAudioChunk: 'desktop:transcription:send-audio-chunk',
  transcriptionStop: 'desktop:transcription:stop',
  assistanceConfigure: 'desktop:assistance:configure',
  assistanceRequest: 'desktop:assistance:request',
  assistanceCopyText: 'desktop:assistance:copy-text',
  audioListSources: 'desktop:audio:list-sources',
  audioSetLoopbackAllowed: 'desktop:audio:set-loopback-allowed',
  professionalProfileGet: 'desktop:professional-profile:get',
  professionalProfileSave: 'desktop:professional-profile:save',
  professionalProfileSetPersonalization: 'desktop:professional-profile:set-personalization',
  professionalProfileDelete: 'desktop:professional-profile:delete',
  resumeImportUpload: 'desktop:resume-import:upload',
  resumeImportGetPending: 'desktop:resume-import:get-pending',
  resumeImportAnalyze: 'desktop:resume-import:analyze',
  resumeImportUpdateDraft: 'desktop:resume-import:update-draft',
  resumeImportConfirm: 'desktop:resume-import:confirm',
  resumeImportDiscard: 'desktop:resume-import:discard',
  conversationHistoryList: 'desktop:conversation-history:list',
  conversationHistoryGet: 'desktop:conversation-history:get',
  conversationHistoryEnsureSession: 'desktop:conversation-history:ensure-session',
  conversationHistoryEndSession: 'desktop:conversation-history:end-session',
  conversationHistoryRecordTurn: 'desktop:conversation-history:record-turn',
  conversationHistoryDelete: 'desktop:conversation-history:delete',
  screenCaptureListSources: 'desktop:screen-capture:list-sources',
  screenCaptureCapture: 'desktop:screen-capture:capture',
  screenChangeStart: 'desktop:screen-change:start',
  screenChangeStop: 'desktop:screen-change:stop',
  screenChangeGetSnapshot: 'desktop:screen-change:get-snapshot',
  screenVisionUnderstand: 'desktop:screen-vision:understand',
  languageBarrierTranslate: 'desktop:language-barrier:translate',
  languageBarrierSuggestReply: 'desktop:language-barrier:suggest-reply',
  updaterGetSnapshot: 'desktop:updater:get-snapshot',
  updaterCheck: 'desktop:updater:check',
  updaterDownload: 'desktop:updater:download',
  updaterInstall: 'desktop:updater:install',
  productAnalyticsGetConsent: 'desktop:product-analytics:get-consent',
  productAnalyticsSetConsent: 'desktop:product-analytics:set-consent',
  productAnalyticsTrack: 'desktop:product-analytics:track',
} as const;

export type IpcInvokeChannel = (typeof IpcInvokeChannels)[keyof typeof IpcInvokeChannels];

export const ALLOWED_IPC_INVOKE_CHANNELS: ReadonlySet<string> = new Set(
  Object.values(IpcInvokeChannels),
);

export function isAllowedIpcInvokeChannel(channel: string): channel is IpcInvokeChannel {
  return ALLOWED_IPC_INVOKE_CHANNELS.has(channel);
}
