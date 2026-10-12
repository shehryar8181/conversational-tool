import { z } from 'zod';

function toUint8Array(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  return null;
}

export const screenVisionUnderstandIpcRequestSchema = z
  .object({
    requestId: z.string().uuid(),
    captureId: z.string().uuid(),
    mimeType: z.literal('image/png'),
    width: z.number().int().positive().max(7680),
    height: z.number().int().positive().max(7680),
    pngBytes: z.unknown().transform((value, ctx) => {
      const bytes = toUint8Array(value);
      if (!bytes || bytes.byteLength < 8) {
        ctx.addIssue({ code: 'custom', message: 'empty_image' });
        return z.NEVER;
      }
      return bytes;
    }),
    instruction: z.string().trim().min(1).max(1_500).optional(),
    purpose: z.enum(['understand', 'coding', 'debugging']).optional(),
    conversationMode: z.string().trim().min(1).max(64).optional(),
    responseStyle: z.string().trim().min(1).max(32).optional(),
    outputLanguage: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export type ScreenVisionUnderstandIpcRequest = z.infer<typeof screenVisionUnderstandIpcRequestSchema>;
