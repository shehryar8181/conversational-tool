import type { AppDatabase } from '@project/db';
import type { Logger } from '@project/telemetry';

import { QuotaAdmissionService } from './quota-admission-service.js';

export function createQuotaAdmissionService(options: {
  readonly db: AppDatabase;
  readonly logger: Logger;
}): QuotaAdmissionService {
  return new QuotaAdmissionService({
    db: options.db,
    logger: options.logger,
  });
}
