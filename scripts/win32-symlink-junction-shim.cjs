/**
 * Windows Next.js standalone builds call fs.symlink for traced node_modules.
 * Without Developer Mode / elevated privileges that throws EPERM.
 * Next.js 16.1.1 falls back to directory junctions; this shim provides the
 * same behavior for the installed Next 15.x standalone tracer.
 *
 * Loaded only via NODE_OPTIONS=--require on win32 production builds.
 */
'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');

if (process.platform !== 'win32') {
  // No-op on non-Windows hosts.
} else {
  function shouldTryJunction(error, target) {
    return (
      error &&
      error.code === 'EPERM' &&
      typeof target === 'string' &&
      path.isAbsolute(target)
    );
  }

  async function isDirectory(target) {
    try {
      const st = await fsp.stat(target);
      return st.isDirectory();
    } catch {
      return false;
    }
  }

  function isDirectorySync(target) {
    try {
      return fs.statSync(target).isDirectory();
    } catch {
      return false;
    }
  }

  const originalPromiseSymlink = fsp.symlink.bind(fsp);
  fsp.symlink = async function symlink(target, linkPath, type) {
    try {
      return await originalPromiseSymlink(target, linkPath, type);
    } catch (error) {
      if (shouldTryJunction(error, target) && (await isDirectory(target))) {
        try {
          return await originalPromiseSymlink(target, linkPath, 'junction');
        } catch (junctionError) {
          if (junctionError && junctionError.code === 'EEXIST') {
            return undefined;
          }
          throw junctionError;
        }
      }
      if (error && error.code === 'EEXIST') {
        return undefined;
      }
      throw error;
    }
  };

  const originalSymlinkSync = fs.symlinkSync.bind(fs);
  fs.symlinkSync = function symlinkSync(target, linkPath, type) {
    try {
      return originalSymlinkSync(target, linkPath, type);
    } catch (error) {
      if (shouldTryJunction(error, target) && isDirectorySync(target)) {
        try {
          return originalSymlinkSync(target, linkPath, 'junction');
        } catch (junctionError) {
          if (junctionError && junctionError.code === 'EEXIST') {
            return undefined;
          }
          throw junctionError;
        }
      }
      if (error && error.code === 'EEXIST') {
        return undefined;
      }
      throw error;
    }
  };

  const originalSymlink = fs.symlink.bind(fs);
  fs.symlink = function symlink(target, linkPath, type, callback) {
    if (typeof type === 'function') {
      callback = type;
      type = undefined;
    }
    if (typeof callback !== 'function') {
      // Promise-style usage of fs.symlink is uncommon; fall through to sync path.
      return fs.symlinkSync(target, linkPath, type);
    }
    originalSymlink(target, linkPath, type, (error) => {
      if (!error) {
        callback(null);
        return;
      }
      if (shouldTryJunction(error, target) && isDirectorySync(target)) {
        originalSymlink(target, linkPath, 'junction', (junctionError) => {
          if (junctionError && junctionError.code === 'EEXIST') {
            callback(null);
            return;
          }
          callback(junctionError);
        });
        return;
      }
      if (error.code === 'EEXIST') {
        callback(null);
        return;
      }
      callback(error);
    });
  };
}
