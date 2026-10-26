// Bundles the main process, the preload script and the engine tests to CommonJS for Node/Electron.
// Runtime libraries (package.json "dependencies") stay external: electron-builder ships them in
// the app, and the font ones load their .wasm files from their own folders.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const external = ['electron', ...Object.keys(pkg.dependencies ?? {})];
const common = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external, sourcemap: true, logLevel: 'warning' };

await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.cjs' });
await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload/preload.cjs' });
await build({ ...common, entryPoints: ['scripts/test-engine.ts'], outfile: 'dist/test/engine.cjs' });
