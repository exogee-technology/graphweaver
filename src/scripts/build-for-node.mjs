import esbuild from 'esbuild';

/**
 * What vite-plugin-graphweaver supplies for a project that hasn't customised the Admin UI. Outside
 * of Vite there's no project to load anything from, so these are always the answer.
 */
const virtualModules = {
	'virtual:graphweaver-admin-ui-csv-export-overrides': 'export const csvExportOverrides = {};',
	'virtual:graphweaver-auth-ui-components':
		'export const loadRoutes = () => []; export const SignOut = () => null; export const customFields = new Map();',
	'virtual:graphweaver-trusted-documents': 'export const trustedDocumentsEnabled = false;',
	'virtual:graphweaver-user-supplied-custom-fields': 'export const customFields = new Map();',
	'virtual:graphweaver-user-supplied-custom-pages':
		'export const customPages = { routes: () => [], navLinks: () => [], sidebarFooter: undefined };',
};

const nodeCompatibility = {
	name: 'node-compatibility',
	setup(build) {
		build.onResolve({ filter: /^virtual:/ }, ({ path }) => ({ path, namespace: 'virtual' }));
		build.onLoad({ filter: /.*/, namespace: 'virtual' }, ({ path }) => {
			const contents = virtualModules[path];
			return contents ? { contents } : { errors: [{ text: `No default for ${path}` }] };
		});

		// Node can't import CSS. Class names come out undefined, which React leaves off.
		build.onResolve({ filter: /\.css$/ }, ({ path }) => ({ path, namespace: 'css' }));
		build.onLoad({ filter: /.*/, namespace: 'css' }, () => ({ contents: 'export default {};' }));

		// Apollo Client 3 has no exports map, so its bare name gives Node the CommonJS build, whose
		// named exports it can't see. The full path is the ES module.
		build.onResolve({ filter: /^@apollo\/client(\/[^.]*)?$/ }, ({ path }) => ({
			path: `${path}/index.js`,
			external: true,
		}));
	},
};

/**
 * Builds the entry point the `node` export condition selects for our UI packages.
 *
 * The rest of `lib` is for Vite: it imports CSS and virtual modules, and reads import.meta.env. This
 * is the same code with those taken care of, so tools that run in Node, such as test runners, can
 * import the package too.
 */
export const buildForNode = () =>
	esbuild.build({
		entryPoints: ['src/index.ts'],
		outfile: 'lib/node/index.js',
		bundle: true,
		packages: 'external',
		platform: 'node',
		format: 'esm',
		sourcemap: 'linked',
		define: { 'import.meta.env': '{}' },
		plugins: [nodeCompatibility],
	});
