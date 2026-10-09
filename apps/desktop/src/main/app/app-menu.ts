import { Menu, type BrowserWindow } from 'electron';

import { PRODUCT_NAME } from '../windows/window-config.js';

/**
 * Minimal application menu. Compact Windows overlay does not need a large
 * product menu; keep Edit accelerators for text fields and Quit.
 */
export function installApplicationMenu(options: {
  readonly isPackaged: boolean;
  readonly getPrimaryWindow: () => BrowserWindow | null;
}): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: PRODUCT_NAME,
      submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'quit' }],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
  ];

  if (!options.isPackaged) {
    template.push({
      label: 'View',
      submenu: [
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            const window = options.getPrimaryWindow();
            if (window && !window.isDestroyed()) {
              window.webContents.reload();
            }
          },
        },
        { role: 'toggleDevTools' },
      ],
    });
  }

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
