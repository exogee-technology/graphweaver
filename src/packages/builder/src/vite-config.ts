import graphweaver from 'vite-plugin-graphweaver';
import { config as getGraphweaverConfig } from '@exogee/graphweaver-config';

import type { InlineConfig } from 'vite';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/**
 * The packages the Admin UI shares with the project's own pages and fields. React and Mantine keep
 * their state in the module, so a second copy breaks hooks and context ("Invalid hook call").
 */
const sharedPackages = (): string[] => {
	const { peerDependencies } = require('@exogee/graphweaver-admin-ui/package.json');
	return Object.keys(peerDependencies);
};

export interface ViteConfigOptions {
	rootDirectory: string;
	backendUrl?: string;
	host?: string;
	port?: number;
	base?: string;
}

export const viteConfig = async ({
	host,
	port,
	rootDirectory,
	backendUrl,
	base = '/',
}: ViteConfigOptions): Promise<InlineConfig> => {
	// Loaded lazily so commands that never touch the Admin UI don't pay for loading Vite's plugins.
	const { default: react } = await import('@vitejs/plugin-react');

	// if config includes auth options then check that the auth package is installed
	const config = getGraphweaverConfig();

	// Auth is optional, so we only need to check if it's enabled.
	// If it is, we need to make sure the package is installed.
	if (config.adminUI.auth?.primaryMethods) {
		const { dependencies } = JSON.parse(
			fs.readFileSync(path.join(process.cwd(), './package.json'), 'utf8')
		);
		const packages = Object.keys(dependencies);
		if (!packages.includes('@exogee/graphweaver-auth-ui-components')) {
			throw new Error(
				`You have auth enabled in your Graphweaver config, but the auth package is not installed. Run 'pnpm add @exogee/graphweaver-auth-ui-components' to install it.`
			);
		}
	}

	return {
		configFile: false,
		root: rootDirectory,
		base,
		define: {
			...(backendUrl ? { 'import.meta.env.VITE_GRAPHWEAVER_API_URL': `'${backendUrl}'` } : {}),
			'import.meta.env.VITE_ADMIN_UI_BASE': `'${base.replace(/\/$/, '')}'`,
			'import.meta.env.VITE_GRAPHWEAVER_CONFIG': JSON.stringify(config.adminUI),
		},
		build: {
			outDir: path.resolve(process.cwd(), '.graphweaver', 'admin-ui'),
		},
		resolve: {
			// The package manager should give the Admin UI the project's copies, as they're peers. This
			// covers the layouts where it doesn't, such as a linked package.
			dedupe: sharedPackages(),
		},
		server: {
			...(host ? { host } : {}),
			...(port ? { port } : {}),
		},
		optimizeDeps: {
			include: [
				// These are deps where if we don't pre-build them things stop working even though they're ESM.
				// Not sure why, but they need to be here.
				'formik',
				'graphiql',
				'graphql',
				'graphql-tag',

				// These are CJS dependencies that need to get translated to ESM before Vite will be happy with them.
				// We used to pull all of our dependencies in automatically from package.json and force this, but
				// optimizing deps also means they're not normal source files, so we want this to be a minimal list
				// that decreases over time.
				'@babel/runtime/regenerator',
				'copy-to-clipboard',
				'graphql-deduplicator',
				'hoist-non-react-statics',
				'nullthrows',
				'papaparse',
				'prop-types',
				'react',
				'react-dom',
				'react-dom/client',
				'react-fast-compare',
				'react-is',
				'rehackt',
				'set-value',
				'@tiptap/extension-link',
				'@tiptap/react',
				'@tiptap/starter-kit',
			],
			exclude: [
				// This can't be bundled because it's virtual and supplied by our vite plugin directly.
				'virtual:graphweaver-admin-ui-csv-export-overrides',
				'virtual:graphweaver-auth-ui-components',
				'virtual:graphweaver-user-supplied-custom-fields',
				'virtual:graphweaver-user-supplied-custom-pages',
				'virtual:graphweaver-trusted-documents',
			],
		},
		plugins: [react(), graphweaver()],
	};
};
