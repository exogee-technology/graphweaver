import { chmod, readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { dependencies, devDependencies } = JSON.parse(await readFile('./package.json', 'utf8'));

// Build the CLI
await build({
	entryPoints: ['./src/index.ts'],
	outdir: 'bin',
	bundle: true,
	platform: 'node',
	format: 'esm',
	banner: { js: '#!/usr/bin/env node' },
	sourcemap: 'linked',
	external: [
		// Our dependencies will be installed in node_modules. The bundling is
		// just to ensure our own files are pulled in
		...Object.keys(dependencies),
		...Object.keys(devDependencies),
	],
});

if (process.platform !== 'win32') await chmod('bin/index.js', 0o755);
