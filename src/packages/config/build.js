import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { dependencies, devDependencies } = JSON.parse(await readFile('./package.json', 'utf8'));

await build({
	entryPoints: ['./src/index.ts'],
	outdir: 'lib',
	bundle: true,
	platform: 'node',
	format: 'esm',
	external: [
		// Our dependencies will be installed in node_modules. The bundling is
		// just to ensure our own files are pulled in
		...Object.keys(dependencies),
		...Object.keys(devDependencies),
	],
});
