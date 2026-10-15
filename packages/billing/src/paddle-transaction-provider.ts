import { Environment, Paddle, type PaddleOptions } from '@paddle/paddle-node-sdk';

/**
 * Minimal provider surface for M59 server-created checkout transactions.
 * Tests inject a deterministic fake instead of the live SDK.
 */
export interface CreateCheckoutTransactionInput {
  readonly priceId: string;
  /** Opaque internal checkout attempt id for correlation only. */
  readonly checkoutAttemptId: string;
}

export interface CreateCheckoutTransactionResult {
  readonly transactionId: string;
}

export type PaddleTransactionOutcome =
  | { readonly kind: 'created'; readonly transactionId: string }
  | { readonly kind: 'rejected'; readonly code: string }
  | { readonly kind: 'uncertain'; readonly code: string };

export interface PaddleTransactionProvider {
  createCheckoutTransaction(
    input: CreateCheckoutTransactionInput,
  ): Promise<PaddleTransactionOutcome>;
}

export interface CreatePaddleSdkProviderOptions {
  readonly apiKey: string;
  /** Selected by server config; live checkout requires M62 authorization. */
  readonly environment: 'sandbox' | 'production';
  readonly paddleOptions?: Omit<PaddleOptions, 'environment'>;
}

/**
 * Official SDK-backed provider. Environment follows server configuration.
 */
export function createPaddleSdkTransactionProvider(
  options: CreatePaddleSdkProviderOptions,
): PaddleTransactionProvider {
  const paddle = new Paddle(options.apiKey, {
    ...options.paddleOptions,
    environment:
      options.environment === 'production' ? Environment.production : Environment.sandbox,
  });

  return {
    async createCheckoutTransaction(input) {
      try {
        const transaction = await paddle.transactions.create({
          items: [{ priceId: input.priceId, quantity: 1 }],
          collectionMode: 'automatic',
          customData: {
            checkoutAttemptId: input.checkoutAttemptId,
          },
        });
        if (!transaction.id) {
          return { kind: 'uncertain', code: 'missing_transaction_id' };
        }
        return { kind: 'created', transactionId: transaction.id };
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        // Timeouts / network aborts may mean the provider accepted the request.
        if (/timeout|ETIMEDOUT|ECONNRESET|aborted|network/i.test(message)) {
          return { kind: 'uncertain', code: 'provider_timeout' };
        }
        return { kind: 'rejected', code: 'provider_rejected' };
      }
    },
  };
}

export function createUnavailablePaddleTransactionProvider(): PaddleTransactionProvider {
  return {
    async createCheckoutTransaction() {
      return { kind: 'rejected', code: 'paddle_unconfigured' };
    },
  };
}
