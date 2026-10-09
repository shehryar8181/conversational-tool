import { contextBridge } from 'electron';

import { createDesktopApi } from './desktop-api.js';

/**
 * Exposes only the typed desktopAPI surface.
 * Do not expose raw Electron IPC primitives, require, or arbitrary send/invoke helpers.
 */
contextBridge.exposeInMainWorld('desktopAPI', createDesktopApi());
