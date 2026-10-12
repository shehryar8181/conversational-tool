import { createConsoleLogger, createErrorReporter } from '@project/telemetry';

/**
 * Desktop main-process structured logger (M51).
 * Uses the shared redacting logger — never put server error-report credentials here.
 */
export const mainLogger = createConsoleLogger({
  serviceName: 'desktop-main',
  component: 'main',
});

/** Local-only error capture for unexpected main-process failures. */
export const mainErrorReporter = createErrorReporter({
  serviceName: 'desktop-main',
  logger: mainLogger,
  remote: { enabled: false },
});
