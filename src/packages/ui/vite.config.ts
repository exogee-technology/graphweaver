import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };

// Everything we depend on is resolved by the consumer, never bundled into lib.
const external = [...Object.keys(pkg.dependencies), ...Object.keys(pkg.peerDependencies)];
const isExternal = (id: string) =>
	id === 'react/jsx-runtime' || external.some((dep) => id === dep || id.startsWith(`${dep}/`));

export default defineConfig({
	plugins: [react()],
	css: {
		modules: {
			// Stable, readable class names so consumers can target them if they really need to.
			generateScopedName: 'gw-[local]-[hash:base64:5]',
		},
	},
	build: {
		outDir: 'lib',
		emptyOutDir: false,
		sourcemap: true,
		cssCodeSplit: false,
		lib: {
			entry: 'src/index.ts',
			formats: ['es'],
			cssFileName: 'styles',
		},
		rolldownOptions: {
			external: isExternal,
			output: {
				preserveModules: true,
				preserveModulesRoot: 'src',
				entryFileNames: '[name].js',
			},
		},
	},
});
