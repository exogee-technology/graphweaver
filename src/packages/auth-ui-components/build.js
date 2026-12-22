import esbuild from 'esbuild';

import { buildForNode } from '../../scripts/build-for-node.mjs';

void (async () => {
	const { glob } = await import('glob');
	const entryPoints = await glob('./src/**/*.{ts,tsx,css}');

	await esbuild.build({
		outdir: 'lib',
		outbase: 'src',
		format: 'esm',
		sourcemap: 'linked',
		entryPoints,
		loader: {
			'.module.css': 'css',
		},
	});

	await buildForNode();
})();
