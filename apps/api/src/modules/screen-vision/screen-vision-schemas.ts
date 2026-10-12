import { z } from 'zod';

import { ASSISTANCE_CONVERSATION_MODES, ASSISTANCE_RESPONSE_STYLES } from '@project/realtime';

/** Max base64 length for an 8 MiB PNG (~4/3 expansion + small margin). */
export const SCREEN_VISION_MAX_IMAGE_BASE64_CHARS = Math.ceil((8 * 1024 * 1024 * 4) / 3) + 64;

export const SCREEN_VISION_PURPOSES = ['understand', 'coding', 'debugging'] as const;
export type ScreenVisionPurpose = (typeof SCREEN_VISION_PURPOSES)[number];

export const screenVisionUnderstandRequestSchema = z
  .object({
    requestId: z.string().uuid(),
    captureId: z.string().uuid(),
    mimeType: z.literal('image/png'),
    width: z.number().int().positive().max(7680),
    height: z.number().int().positive().max(7680),
    /** Standard base64 (no data-URL prefix). Never log this field. */
    imageBase64: z.string().min(8).max(SCREEN_VISION_MAX_IMAGE_BASE64_CHARS),
    instruction: z.string().trim().min(1).max(1_500).optional(),
    /**
     * `understand` = M27 Vision Understanding (default).
     * `coding` = M28 Screen Coding Assistance (applies M23 coding policy for this request only).
     * `debugging` = M29 Screen Debugging Assistance (applies M24 debugging policy for this request only).
     */
    purpose: z.enum(SCREEN_VISION_PURPOSES).optional().default('understand'),
    conversationMode: z.enum(ASSISTANCE_CONVERSATION_MODES).optional(),
    responseStyle: z.enum(ASSISTANCE_RESPONSE_STYLES).optional(),
    outputLanguage: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export type ScreenVisionUnderstandRequest = z.infer<typeof screenVisionUnderstandRequestSchema>;

export const screenVisionUnderstandResponseSchema = z
  .object({
    requestId: z.string().uuid(),
    captureId: z.string().uuid(),
    answerId: z.string().uuid(),
    answerText: z.string().min(1).max(8_000),
    responseLanguage: z.string().optional(),
    requiresPersonalization: z.boolean(),
  })
  .strict();

export type ScreenVisionUnderstandResponse = z.infer<typeof screenVisionUnderstandResponseSchema>;
