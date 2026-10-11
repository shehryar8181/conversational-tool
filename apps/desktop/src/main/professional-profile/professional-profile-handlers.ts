import type { IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';

import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import { mainLogger } from '../lib/logger.js';
import {
  desktopPersonalizationPreferenceSchema,
  desktopUpsertProfessionalProfileSchema,
} from '../../shared/validation/professional-profile-schemas.js';
import {
  deleteProfessionalProfile,
  getProfessionalProfile,
  saveProfessionalProfile,
  setProfessionalProfilePersonalization,
} from './professional-profile-api-client.js';

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected professional-profile IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

export function createProfessionalProfileHandlers(context: DesktopIpcContext) {
  return {
    get: async (event: IpcMainInvokeEvent) => {
      assertTrusted(event, context);
      return getProfessionalProfile(context.getConfig());
    },
    save: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = desktopUpsertProfessionalProfileSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid professional profile payload');
      }
      return saveProfessionalProfile(context.getConfig(), parsed.data);
    },
    setPersonalization: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = desktopPersonalizationPreferenceSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid personalization preference');
      }
      return setProfessionalProfilePersonalization(
        context.getConfig(),
        parsed.data.personalizationEnabled,
      );
    },
    delete: async (event: IpcMainInvokeEvent) => {
      assertTrusted(event, context);
      z.undefined().optional().parse(undefined);
      return deleteProfessionalProfile(context.getConfig());
    },
  };
}
