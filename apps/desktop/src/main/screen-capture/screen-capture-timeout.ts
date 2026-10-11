/**
 * Bound a promise so desktopCapturer enumeration/capture cannot hang the UI forever.
 * Underlying Electron work may continue; the caller stops waiting after `timeoutMs`.
 */
export async function withScreenCaptureTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Screen capture ${label} timed out`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
