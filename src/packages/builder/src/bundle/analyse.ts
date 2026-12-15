import path from 'path';
import type { PluginOption } from 'vite';
import { viteConfig } from '../vite-config';

export const analyseBundle = async () => {
	// We're using async imports here because we're in CJS: vite's CJS entry point is
	// deprecated and rollup-plugin-visualizer is ESM-only. Once we move to ESM, we can
	// import these statically.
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
