import { ipcMain } from 'electron';

import { createAudioSourceHandlers } from '../audio/audio-source-handlers.js';
import { createAuthHandlers, type AuthHandlerContext } from '../auth/auth-handlers.js';
import { createConversationHistoryHandlers } from '../conversation-history/conversation-history-handlers.js';
import { createProfessionalProfileHandlers } from '../professional-profile/professional-profile-handlers.js';
import { createResumeImportHandlers } from '../resume-import/resume-import-handlers.js';
import { createAssistanceHandlers } from '../realtime/assistance-handlers.js';
import { createRealtimeHandlers } from '../realtime/realtime-handlers.js';
import { createTranscriptionHandlers } from '../realtime/transcription-handlers.js';
import { createScreenCaptureHandlers } from '../screen-capture/screen-capture-handlers.js';
import { createScreenChangeHandlers } from '../screen-change/screen-change-handlers.js';
import { createLanguageBarrierHandlers } from '../language-barrier/language-barrier-handlers.js';
import { createScreenVisionHandlers } from '../screen-vision/screen-vision-handlers.js';
import { createUpdaterHandlers } from '../updater/updater-handlers.js';
import { getDesktopUpdaterService } from '../updater/updater-runtime.js';
import { createProductAnalyticsHandlers } from '../product-analytics/product-analytics-handlers.js';
import { mainLogger } from '../lib/logger.js';
import { IpcInvokeChannels } from './ipc-channels.js';
import { IpcValidationError } from './ipc-validation.js';
import { createWindowHandlers, type WindowHandlerContext } from './window-handlers.js';

let registered = false;
let screenChangeDispose: (() => void) | null = null;

export type DesktopIpcContext = WindowHandlerContext & AuthHandlerContext;

export function disposeScreenChangeMonitoring(): void {
  screenChangeDispose?.();
}

export function registerIpcHandlers(context: DesktopIpcContext): void {
  if (registered) {
    return;
  }

  const windowHandlers = createWindowHandlers(context);
  const authHandlers = createAuthHandlers(context);
  const realtimeHandlers = createRealtimeHandlers(context);
  const transcriptionHandlers = createTranscriptionHandlers(context);
  const assistanceHandlers = createAssistanceHandlers(context);
  const professionalProfileHandlers = createProfessionalProfileHandlers(context);
  const resumeImportHandlers = createResumeImportHandlers(context);
  const conversationHistoryHandlers = createConversationHistoryHandlers(context);
  const audioSourceHandlers = createAudioSourceHandlers(context);
  const screenCaptureHandlers = createScreenCaptureHandlers(context);
  const screenChangeHandlers = createScreenChangeHandlers(context);
  const screenVisionHandlers = createScreenVisionHandlers(context);
  const languageBarrierHandlers = createLanguageBarrierHandlers(context);
  const updaterHandlers = createUpdaterHandlers({
    getUpdater: getDesktopUpdaterService,
    getSenderTrustContext: context.getSenderTrustContext,
  });
  const productAnalyticsHandlers = createProductAnalyticsHandlers(context);
  screenChangeDispose = () => {
    screenChangeHandlers.dispose();
  };

  ipcMain.handle(IpcInvokeChannels.applicationGetInfo, wrap(windowHandlers.getApplicationInfo));
  ipcMain.handle(IpcInvokeChannels.windowMinimize, wrap(windowHandlers.minimize));
  ipcMain.handle(IpcInvokeChannels.windowClose, wrap(windowHandlers.close));
  ipcMain.handle(IpcInvokeChannels.windowSetAlwaysOnTop, wrap(windowHandlers.setAlwaysOnTop));
  ipcMain.handle(IpcInvokeChannels.windowGetState, wrap(windowHandlers.getState));
  ipcMain.handle(IpcInvokeChannels.authGetSnapshot, wrap(authHandlers.getSnapshot));
  ipcMain.handle(IpcInvokeChannels.authSignIn, wrap(authHandlers.signIn));
  ipcMain.handle(IpcInvokeChannels.authSignOut, wrap(authHandlers.signOut));
  ipcMain.handle(IpcInvokeChannels.authOpenExternal, wrap(authHandlers.openExternalPath));
  ipcMain.handle(IpcInvokeChannels.realtimeGetSnapshot, wrap(realtimeHandlers.getSnapshot));
  ipcMain.handle(IpcInvokeChannels.realtimeStart, wrap(realtimeHandlers.start));
  ipcMain.handle(IpcInvokeChannels.realtimeStop, wrap(realtimeHandlers.stop));
  ipcMain.handle(
    IpcInvokeChannels.transcriptionSetMicrophoneAllowed,
    wrap(transcriptionHandlers.setMicrophoneAllowed),
  );
  ipcMain.handle(IpcInvokeChannels.transcriptionStart, wrap(transcriptionHandlers.start));
  ipcMain.handle(
    IpcInvokeChannels.transcriptionSendAudioChunk,
    wrap(transcriptionHandlers.sendAudioChunk),
  );
  ipcMain.handle(IpcInvokeChannels.transcriptionStop, wrap(transcriptionHandlers.stop));
  ipcMain.handle(IpcInvokeChannels.assistanceConfigure, wrap(assistanceHandlers.configure));
  ipcMain.handle(IpcInvokeChannels.assistanceRequest, wrap(assistanceHandlers.request));
  ipcMain.handle(IpcInvokeChannels.assistanceCopyText, wrap(assistanceHandlers.copyText));
  ipcMain.handle(
    IpcInvokeChannels.audioListSources,
    wrap((event) => audioSourceHandlers.listApplicationSources(event)),
  );
  ipcMain.handle(
    IpcInvokeChannels.audioSetLoopbackAllowed,
    wrap((event, allowed: boolean) => audioSourceHandlers.setLoopbackCaptureAllowed(event, allowed)),
  );
  ipcMain.handle(IpcInvokeChannels.professionalProfileGet, wrap(professionalProfileHandlers.get));
  ipcMain.handle(IpcInvokeChannels.professionalProfileSave, wrap(professionalProfileHandlers.save));
  ipcMain.handle(
    IpcInvokeChannels.professionalProfileSetPersonalization,
    wrap(professionalProfileHandlers.setPersonalization),
  );
  ipcMain.handle(
    IpcInvokeChannels.professionalProfileDelete,
    wrap(professionalProfileHandlers.delete),
  );
  ipcMain.handle(IpcInvokeChannels.resumeImportUpload, wrap(resumeImportHandlers.upload));
  ipcMain.handle(IpcInvokeChannels.resumeImportGetPending, wrap(resumeImportHandlers.getPending));
  ipcMain.handle(IpcInvokeChannels.resumeImportAnalyze, wrap(resumeImportHandlers.analyze));
  ipcMain.handle(IpcInvokeChannels.resumeImportUpdateDraft, wrap(resumeImportHandlers.updateDraft));
  ipcMain.handle(IpcInvokeChannels.resumeImportConfirm, wrap(resumeImportHandlers.confirm));
  ipcMain.handle(IpcInvokeChannels.resumeImportDiscard, wrap(resumeImportHandlers.discard));
  ipcMain.handle(IpcInvokeChannels.conversationHistoryList, wrap(conversationHistoryHandlers.list));
  ipcMain.handle(IpcInvokeChannels.conversationHistoryGet, wrap(conversationHistoryHandlers.get));
  ipcMain.handle(
    IpcInvokeChannels.conversationHistoryEnsureSession,
    wrap(conversationHistoryHandlers.ensureSession),
  );
  ipcMain.handle(
    IpcInvokeChannels.conversationHistoryEndSession,
    wrap(conversationHistoryHandlers.endSession),
  );
  ipcMain.handle(
    IpcInvokeChannels.conversationHistoryRecordTurn,
    wrap(conversationHistoryHandlers.recordTurn),
  );
  ipcMain.handle(
    IpcInvokeChannels.conversationHistoryDelete,
    wrap(conversationHistoryHandlers.delete),
  );
  ipcMain.handle(
    IpcInvokeChannels.screenCaptureListSources,
    wrap(screenCaptureHandlers.listSources),
  );
  ipcMain.handle(IpcInvokeChannels.screenCaptureCapture, wrap(screenCaptureHandlers.captureSource));
  ipcMain.handle(IpcInvokeChannels.screenChangeStart, wrap(screenChangeHandlers.start));
  ipcMain.handle(IpcInvokeChannels.screenChangeStop, wrap(screenChangeHandlers.stop));
  ipcMain.handle(IpcInvokeChannels.screenChangeGetSnapshot, wrap(screenChangeHandlers.getSnapshot));
  ipcMain.handle(IpcInvokeChannels.screenVisionUnderstand, wrap(screenVisionHandlers.understand));
  ipcMain.handle(IpcInvokeChannels.languageBarrierTranslate, wrap(languageBarrierHandlers.translate));
  ipcMain.handle(
    IpcInvokeChannels.languageBarrierSuggestReply,
    wrap(languageBarrierHandlers.suggestReply),
  );
  ipcMain.handle(IpcInvokeChannels.updaterGetSnapshot, wrap(updaterHandlers.getSnapshot));
  ipcMain.handle(IpcInvokeChannels.updaterCheck, wrap(updaterHandlers.check));
  ipcMain.handle(IpcInvokeChannels.updaterDownload, wrap(updaterHandlers.download));
  ipcMain.handle(IpcInvokeChannels.updaterInstall, wrap(updaterHandlers.install));
  ipcMain.handle(
    IpcInvokeChannels.productAnalyticsGetConsent,
    wrap(productAnalyticsHandlers.getConsent),
  );
  ipcMain.handle(
    IpcInvokeChannels.productAnalyticsSetConsent,
    wrap(productAnalyticsHandlers.setConsent),
  );
  ipcMain.handle(IpcInvokeChannels.productAnalyticsTrack, wrap(productAnalyticsHandlers.track));

  registered = true;
  mainLogger.info('Registered desktop IPC handlers', {
    screenCaptureList: IpcInvokeChannels.screenCaptureListSources,
    screenCaptureCapture: IpcInvokeChannels.screenCaptureCapture,
    screenChangeStart: IpcInvokeChannels.screenChangeStart,
    screenChangeStop: IpcInvokeChannels.screenChangeStop,
    screenVisionUnderstand: IpcInvokeChannels.screenVisionUnderstand,
    languageBarrierTranslate: IpcInvokeChannels.languageBarrierTranslate,
    languageBarrierSuggestReply: IpcInvokeChannels.languageBarrierSuggestReply,
    updaterGetSnapshot: IpcInvokeChannels.updaterGetSnapshot,
  });
}

export function resetIpcRegistrationForTests(): void {
  disposeScreenChangeMonitoring();
  screenChangeDispose = null;
  registered = false;
  for (const channel of Object.values(IpcInvokeChannels)) {
    ipcMain.removeHandler(channel);
  }
}

function wrap<TArgs extends unknown[], TResult>(
  handler: (event: Electron.IpcMainInvokeEvent, ...args: TArgs) => TResult,
) {
  return async (event: Electron.IpcMainInvokeEvent, ...args: TArgs): Promise<TResult> => {
    try {
      return await handler(event, ...args);
    } catch (error) {
      if (error instanceof IpcValidationError) {
        throw new Error(error.message);
      }
      mainLogger.error('IPC handler failed', {
        reason: error instanceof Error ? error.message : 'unknown',
      });
      throw new Error('Desktop operation failed');
    }
  };
}
