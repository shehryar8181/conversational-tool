import { app } from 'electron';

import { registerProcessLifecycleHandlers, startDesktopApplication } from './app/app-lifecycle.js';
import { mainLogger } from './lib/logger.js';

registerProcessLifecycleHandlers();

startDesktopApplication().catch((error: unknown) => {
  mainLogger.error('Failed to start desktop application', {
    reason: error instanceof Error ? error.message : 'unknown',
  });
  app.quit();
});
