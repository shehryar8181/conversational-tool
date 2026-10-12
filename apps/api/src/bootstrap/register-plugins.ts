import type { FastifyInstance } from 'fastify';

import type { ApiConfig } from '../config/api-config.js';
import { registerCookieCsrfGuard } from '../plugins/cookie-csrf.js';
import { registerCors } from '../plugins/cors.js';
import { registerErrorHandler } from '../plugins/error-handler.js';
import { registerObservabilityMetrics } from '../plugins/observability-metrics.js';
import { registerOpenApi } from '../plugins/openapi.js';
import { registerRequestContext } from '../plugins/request-context.js';
import { registerSecurityHeaders } from '../plugins/security-headers.js';

export async function registerPlugins(app: FastifyInstance, config: ApiConfig): Promise<void> {
  await registerRequestContext(app);
  await registerObservabilityMetrics(app);
  await registerSecurityHeaders(app);
  await registerCors(app, config);
  await registerCookieCsrfGuard(app, config);
  await registerOpenApi(app, config);
  registerErrorHandler(app);
}
