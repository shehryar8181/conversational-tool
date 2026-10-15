/**
 * Singleton Paddle.js loader for overlay checkout (M59+).
 * Environment must follow the authenticated server checkout config.
 * Initializes at most once per page lifetime.
 */

const PADDLE_SCRIPT_SRC = 'https://cdn.paddle.com/paddle/v2/paddle.js';

export interface PaddleCheckoutOpenOptions {
  readonly transactionId: string;
}

export interface PaddleJsApi {
  Environment: { set: (env: 'sandbox' | 'production') => void };
  Initialize: (options: { token: string }) => void;
  Checkout: {
    open: (options: PaddleCheckoutOpenOptions) => void;
  };
}

declare global {
  interface Window {
    Paddle?: PaddleJsApi;
  }
}

let scriptPromise: Promise<PaddleJsApi> | null = null;
let initializedToken: string | null = null;

function loadScript(): Promise<void> {
  if (typeof document === 'undefined') {
    return Promise.reject(new Error('Paddle.js requires a browser environment.'));
  }
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${PADDLE_SCRIPT_SRC}"]`);
  if (existing && window.Paddle) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const script = existing ?? document.createElement('script');
    script.src = PADDLE_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Unable to load Paddle.js.'));
    if (!existing) {
      document.head.appendChild(script);
    }
  });
}

/**
 * Load Paddle.js once and initialize with the public client token.
 * Pass `production` only when the server enabled live checkout (M62).
 */
export async function ensurePaddleCheckout(
  clientToken: string,
  environment: 'sandbox' | 'production' = 'sandbox',
): Promise<PaddleJsApi> {
  if (!clientToken.trim()) {
    throw new Error('Paddle client token is missing.');
  }

  if (!scriptPromise) {
    scriptPromise = (async () => {
      await loadScript();
      const paddle = window.Paddle;
      if (!paddle) {
        throw new Error('Paddle.js did not initialize.');
      }
      return paddle;
    })().catch((error) => {
      scriptPromise = null;
      throw error;
    });
  }

  const paddle = await scriptPromise;
  if (initializedToken !== clientToken) {
    paddle.Environment.set(environment);
    paddle.Initialize({ token: clientToken });
    initializedToken = clientToken;
  }
  return paddle;
}

/** @deprecated Use ensurePaddleCheckout — retained for existing imports. */
export async function ensurePaddleSandbox(clientToken: string): Promise<PaddleJsApi> {
  return ensurePaddleCheckout(clientToken, 'sandbox');
}
/** Test helper — reset singleton between unit tests. */
export function resetPaddleJsForTests(): void {
  scriptPromise = null;
  initializedToken = null;
}
