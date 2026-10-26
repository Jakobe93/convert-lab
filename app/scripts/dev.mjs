// Dev loop: the Vite dev server for the renderer, the bundled main and preload, then Electron.
import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import electron from 'electron';

await import('./build-electron.mjs');

const server = await createServer({ configFile: 'vite.config.ts' });
await server.listen();

const url = server.resolvedUrls?.local[0] ?? 'http://localhost:5173/';
const child = spawn(String(electron), ['.'], { stdio: 'inherit', env: { ...process.env, VITE_DEV_SERVER_URL: url } });

child.on('exit', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
