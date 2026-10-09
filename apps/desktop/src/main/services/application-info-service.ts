import { app } from 'electron';

import type { ApplicationInfo } from '../../shared/types/desktop-api.js';
import { PRODUCT_NAME } from '../windows/window-config.js';

export function getApplicationInfo(): ApplicationInfo {
  return {
    productName: PRODUCT_NAME,
    version: app.getVersion(),
    environment: app.isPackaged ? 'packaged' : 'development',
  };
}
