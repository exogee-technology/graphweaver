import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// If any of these show up in the module graph, graphweaver-ui has picked up an admin-only dependency.
const forbiddenImports = [/^@apollo\/client/, /^wouter/, /^formik/, /^graphql(\/|$)/, /^virtual:/];

const standaloneGuard = (): Plugin => ({
	name: 'graphweaver-ui-standalone-guard',
	enforce: 'pre',
	resolveId(source, importer) {
		if (forbiddenImports.some((pattern) => pattern.test(source))) {
			this.error(
				`"${source}" was imported by ${importer}. @exogee/graphweaver-ui must work without any Graphweaver admin context.`
			);
		}
		return null;
	},
});

export default defineConfig({
	plugins: [standaloneGuard(), react()],
	// The demo deliberately bundles every component into one chunk.
	build: { chunkSizeWarningLimit: 1000 },
});
