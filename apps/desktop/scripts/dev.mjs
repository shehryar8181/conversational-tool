import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as esbuild from 'esbuild';
import electronPath from 'electron';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function compileMainAndPreload() {
  await new Promise((resolve, reject) => {
    const compile = spawn('tsc', ['-p', 'tsconfig.json'], {
      cwd: root,
      shell: true,
      stdio: 'inherit',
    });
    compile.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`tsc exited with ${code}`));
      }
    });
  });

  await esbuild.build({
    entryPoints: [path.join(root, 'src/preload/index.ts')],
    outfile: path.join(root, 'dist/preload/index.js'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
  });
}

const vite = spawn('vite', [], {
  cwd: root,
  shell: true,
  stdio: ['inherit', 'pipe', 'inherit'],
});

let electronProcess = null;
let started = false;

vite.stdout.on('data', (chunk) => {
  const text = chunk.toString();
  process.stdout.write(text);

  if (!started && text.includes('Local:')) {
    started = true;
    void compileMainAndPreload()
      .then(() => {
        electronProcess = spawn(electronPath, ['.'], {
          cwd: root,
          stdio: 'inherit',
          env: {
            ...process.env,
            VITE_DEV_SERVER_URL: 'http://localhost:5173',
          },
        });

        electronProcess.on('exit', () => {
          vite.kill();
          process.exit(0);
        });
      })
      .catch((error) => {
        console.error(error);
        vite.kill();
        process.exit(1);
      });
  }
});

vite.on('exit', (code) => {
  if (electronProcess) {
    electronProcess.kill();
  }
  process.exit(code ?? 0);
});
