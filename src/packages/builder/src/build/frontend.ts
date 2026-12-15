import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { rimraf } from 'rimraf';
import { config } from '@exogee/graphweaver-config';

import { viteConfig } from '../vite-config.js';

const require = createRequire(import.meta.url);

export interface FrontendBuildOptions {
	adminUiBase?: string;
}

export const buildFrontend = async ({ adminUiBase }: FrontendBuildOptions) => {
	// Loaded lazily so commands that never touch the Admin UI don't pay for loading Vite.
	const { build } = await import('vite');

	// Clear the folders
	await rimraf(path.join('.graphweaver', 'admin-ui'));
	await rimraf(path.join('dist', 'admin-ui'));

	const rootDirectory = path.resolve(
		require.resolve('@exogee/graphweaver-admin-ui'),
		'..',
		'..',
		'dist'
	);

	const { onResolveViteConfiguration } = config().build;
	const resolvedViteConfig = await onResolveViteConfiguration(
		await viteConfig({ rootDirectory, base: adminUiBase })
	);
	await build(resolvedViteConfig);

	// Now that the admin UI is in .graphweaver, we also need to copy it to the dist folder for people to be able to find the output.
	const fromDir = resolvedViteConfig.build?.outDir ?? path.join('.graphweaver', 'admin-ui');
	await fs.cp(fromDir, path.join('dist', 'admin-ui'), { recursive: true });

	console.log('Build complete!');
};
