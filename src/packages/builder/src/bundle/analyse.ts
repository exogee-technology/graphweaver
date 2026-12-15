import path from 'path';
import { createRequire } from 'node:module';
import type { PluginOption } from 'vite';
import { viteConfig } from '../vite-config.js';

const require = createRequire(import.meta.url);

export const analyseBundle = async () => {
	// Loaded lazily so commands that never touch the Admin UI don't pay for loading Vite.
	const { build } = await import('vite');
	const { visualizer } = await import('rollup-plugin-visualizer');

	const rootDirectory = path.resolve(
		require.resolve('@exogee/graphweaver-admin-ui'),
		'..',
		'..',
		'dist'
	);

	const config = await viteConfig({ rootDirectory });

	await build({
		...config,
		plugins: [...(config.plugins || []), visualizer({ open: true })] as PluginOption[],
	});

	console.log('Build complete!');
};
