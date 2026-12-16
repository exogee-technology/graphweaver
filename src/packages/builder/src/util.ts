import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { BuildOptions, PluginBuild, OnResolveArgs, OnLoadArgs } from 'esbuild';

export interface AdditionalFunctionConfig {
	handlerPath: string;
	handlerName?: string;
	urlPath: string;
	cors?: boolean;
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'ANY';
}

export const inputPathFor = (userSuppliedPath: string) =>
	path.resolve(process.cwd(), userSuppliedPath);

export const devOutputPathFor = (userSuppliedPath: string) =>
	path.resolve(process.cwd(), '.graphweaver', userSuppliedPath);

export const buildOutputPathFor = (userSuppliedPath: string) => {
	const components = userSuppliedPath.split(path.sep);

	return path.resolve(
		process.cwd(),
		'dist',
		...components.filter((component) => component !== 'src')
	);
};

/**
 * Where the development build of the backend goes. Backends are ES modules, and .mjs says so whatever
 * the nearest package.json has as its "type", including when they're deployed without one.
 */
export const devBackendPath = path.join('.graphweaver', 'backend', 'index.mjs');

/** Import the development build of the backend, which boots the app. */
export const importDevBackend = () =>
	import(pathToFileURL(path.resolve(process.cwd(), devBackendPath)).href);

/**
 * Earlier versions built CommonJS .js files. AWS Lambda prefers those to an .mjs file beside them, so
 * one left behind would run instead of what we just built.
 */
export const removeCommonJsOutput = async (outputPathWithoutExtension: string) => {
	for (const extension of ['.js', '.js.map']) {
		await fs.promises.rm(`${outputPathWithoutExtension}${extension}`, { force: true });
	}
};

/** Default backend entry path (source). */
export const defaultBackendEntryPath = path.join(process.cwd(), 'src', 'backend', 'index.ts');

/**
 * Detects serverless mode from the backend entry file.
 * Returns 'lambda' | 'azure' | 'standalone'.
 */
export const getBackendEntryMode = async (): Promise<'lambda' | 'azure' | 'standalone'> => {
	try {
		const content = await fs.promises.readFile(defaultBackendEntryPath, 'utf8');
		if (content.includes('graphweaver.handler')) return 'lambda';
		if (content.includes('graphweaver.azureHandler')) return 'azure';
	} catch {
		// file missing or unreadable
	}
	return 'standalone';
};

export const baseEsbuildConfig: BuildOptions = {
	minify: false,
	bundle: true,
	sourcemap: true,
	platform: 'node',
	target: ['node26'],
	format: 'esm',
	keepNames: true,

	// The bundle is an ES module, which has no require, __dirname or __filename, but many of the
	// packages that go into it are CommonJS and use them. Point them all at the bundle. esbuild
	// renames any require a bundled module declares for itself, so this one can't clash with it.
	define: {
		__dirname: 'import.meta.dirname',
		__filename: 'import.meta.filename',
	},
	banner: {
		js: [
			"import { createRequire as __graphweaverCreateRequire } from 'node:module';",
			'const require = __graphweaverCreateRequire(import.meta.url);',
		].join('\n'),
	},
};

export const getExternalModules = (): string[] => {
	// These modules make the bundle much larger and are not required at runtime.
	const externalModules = new Set([
		// Database client drivers. An app bundles the one it uses by listing it as a dependency (see
		// below). The rest stay external because the app doesn't use them, and several are native
		// modules that cannot be bundled.
		'better-sqlite3',
		'libsql',
		'mariadb',
		'mysql',
		'mysql2',
		'oracle',
		'oracledb',
		'pg',
		'pg-cursor',
		'pg-native',
		'pg-query-stream',
		'sqlite3',
		'tedious',
		// Optional modules MikroORM imports only when they are installed.
		'tinyglobby',
		'@mikro-orm/entity-generator',
		'@mikro-orm/migrations',
		'@mikro-orm/migrations-mongodb',
		'@mikro-orm/seeder',
		'bun:ffi',
		'mock-aws-s3',
		'nock',
		'aws-sdk',
		'@aws-sdk/*',
		'libsql',
		'mariadb/callback',
	]);

	// The end user might explicitly require these, so we'll exclude them from the list of external modules.
	const requiredModules = new Set([
		...Object.keys(
			JSON.parse(fs.readFileSync(path.join(process.cwd(), './package.json'), 'utf8')).dependencies
		),
	]);

	for (const value of requiredModules) {
		externalModules.delete(value);
	}

	// @mikro-orm/postgresql imports pg-cursor as it loads, and serverless packages often ship without
	// a node_modules to find it in. Only MikroORM depends on it, so apps list pg but not pg-cursor:
	// bundle the two together.
	if (requiredModules.has('pg')) externalModules.delete('pg-cursor');

	console.log("The following modules are external and won't be bundled:");
	console.log(externalModules);
	console.log(
		'If you want to bundle any of these, you can add them as a dependency in your package.json file.'
	);

	return [...externalModules];
};

export const makeAllPackagesExternalPlugin = () => ({
	name: 'make-all-packages-external',
	setup(build: PluginBuild) {
		// On Windows, packages in the monorepo are resolved as full file paths starting with C:\ ...
		// And Go (used by esbuild) does not support regex with negative lookaheads
		const filter = /^[^./]|^\.[^./]|^\.\.[^/]|^[A-Z]:\\/; // Must not start with "/" or "./" or "../" or a drive letter
		build.onResolve({ filter }, ({ path }: OnResolveArgs) => {
			return { path, external: true };
		});
	},
});

// A function that will return true if the package.json file has any native modules
const isNative = (pkg: any) =>
	(pkg.dependencies &&
		(pkg.dependencies.bindings ||
			pkg.dependencies.prebuild ||
			pkg.dependencies.nan ||
			pkg.dependencies['node-pre-gyp'] ||
			pkg.dependencies['node-gyp-build'])) ||
	pkg.gypfile ||
	pkg.binary;

// esbuild plugin that will check the package.json file for each package
export const checkPackageForNativeModules = () => ({
	name: 'has-native-modules',
	setup(build: PluginBuild) {
		// A set to store the packages that have native modules
		const modulesWithNativeModules = new Set<string>();
		const externals = build.initialOptions.external || [];

		// Filter only imports that are published to npm, they must not start with "/" or "./" or "../" or a drive letter
		const filter = /^[^./]|^\.[^./]|^\.\.[^/]|^[A-Z]:\\/; // We are only interested in published packages
		build.onResolve({ filter }, async (args: OnResolveArgs) => {
			// If the package is already added esbuild external, we can skip it
			if (externals.includes(args.path)) {
				return undefined;
			}
			// get the package.json file for the imported path
			const packageInfo = requireSilent(`${args.path}/package.json`);
			// Check if the package has native modules and add it to the set
			if (isNative(packageInfo)) {
				console.warn(`The package ${args.path} has native modules and cannot be bundled.`);
				modulesWithNativeModules.add(args.path);
			}

			return undefined;
		});

		build.onEnd(() => {
			if (modulesWithNativeModules.size > 0) {
				throw new Error(
					`The following packages have native modules and cannot be bundled: ${Array.from(
						modulesWithNativeModules
					).join(', ')}`
				);
			}
		});
	},
});

// WebAssembly builds made with Emscripten, such as node-sqlite3-wasm, read their .wasm file from
// __dirname. In a bundle that is the bundle's own folder, so this plugin copies every .wasm file a
// bundled module names and ships beside itself into the folder the bundle is written to.
export const copyWasmFilesNextToBundle = () => ({
	name: 'copy-wasm-files-next-to-bundle',
	setup(build: PluginBuild) {
		build.initialOptions.metafile = true;

		build.onEnd(async (result) => {
			if (!result.metafile || result.errors.length > 0) return;

			const { outfile, outdir, absWorkingDir = process.cwd() } = build.initialOptions;
			const outputFolder = outfile ? path.dirname(outfile) : outdir;
			if (!outputFolder) return;

			// Most folders have no .wasm files, so list each folder once before reading any module.
			const wasmFilesIn = new Map<string, string[]>();
			const listWasmFiles = async (folder: string) => {
				let files = wasmFilesIn.get(folder);
				if (!files) {
					const entries = await fs.promises.readdir(folder).catch(() => []);
					files = entries.filter((entry) => entry.endsWith('.wasm'));
					wasmFilesIn.set(folder, files);
				}
				return files;
			};

			const filesToCopy = new Map<string, string>();
			for (const input of Object.keys(result.metafile.inputs)) {
				if (!/\.[cm]?js$/.test(input)) continue;
				const inputPath = path.resolve(absWorkingDir, input);
				const wasmFiles = await listWasmFiles(path.dirname(inputPath));
				if (wasmFiles.length === 0) continue;

				const contents = await fs.promises.readFile(inputPath, 'utf8');
				for (const wasmFile of wasmFiles) {
					if (!contents.includes(`"${wasmFile}"`) && !contents.includes(`'${wasmFile}'`)) continue;

					const source = path.join(path.dirname(inputPath), wasmFile);
					const existing = filesToCopy.get(wasmFile);
					if (existing && existing !== source) {
						throw new Error(
							`Two bundled packages need a WebAssembly file named ${wasmFile} beside the bundle: ${existing} and ${source}.`
						);
					}
					filesToCopy.set(wasmFile, source);
				}
			}

			for (const [wasmFile, source] of filesToCopy) {
				await fs.promises.mkdir(outputFolder, { recursive: true });
				await fs.promises.copyFile(source, path.join(outputFolder, wasmFile));
			}
		});
	},
});

// This esbuild plugin will add a start function if needed to the index.ts file
export const addStartFunctionIfNeeded = () => ({
	name: 'addStartFunctionIfNeeded',
	setup(build: PluginBuild) {
		build.onLoad({ filter: /src\/backend\/index\.ts$/ }, async (args: OnLoadArgs) => {
			const input = await fs.promises.readFile(args.path, 'utf8');

			// Returning contents from onLoad makes esbuild read them as JavaScript unless we say
			// otherwise, and type syntax such as `new Graphweaver<Context>()` is valid JavaScript
			// that means something else entirely.
			const loader = 'ts' as const;

			// If the graphweaver app is a lambda or Azure function then there is nothing to change
			if (input.includes('graphweaver.handler')) {
				console.log('Lambda handler detected. No changes needed.');
				return { contents: input, loader };
			}
			if (input.includes('graphweaver.azureHandler')) {
				console.log('Azure handler detected. No changes needed.');
				return { contents: input, loader };
			}

			// Otherwise this is a standalone instance so we need to start the server
			console.log('Appending start command.');
			const startCommand = `\n
				console.log('Starting server on port: ' + (process.env.GRAPHWEAVER_API_PORT ?? '9001'));
				graphweaver.start({
					host: process.env.GRAPHWEAVER_API_HOST ?? '::',
					port: Number(process.env.GRAPHWEAVER_API_PORT ?? '9001'),
					path: process.env.GRAPHWEAVER_API_PATH ?? '/',
				});`;

			return { contents: `${input}${startCommand}`, loader };
		});
	},
});

export const requireSilent = (module: string) => {
	try {
		return createRequire(import.meta.url)(module);
	} catch {
		// If we are here we might not have the package installed so we'll just return an empty object.
		return { browser: {}, peerDependencies: {}, dependencies: {} };
	}
};

export const checkTypescriptTypes = async () => {
	try {
		console.log(`Checking Typescript types...`, process.cwd());
		const child = spawn('tsc --noEmit', {
			stdio: 'inherit',
			shell: true,
		});
		child.on('exit', function (exitCode) {
			if (exitCode !== 0) throw new Error('Typescript types failed check.');
			console.log(`Typescript types passed.`);
		});
	} catch (error: any) {
		console.error(`Checking of Typescript types failed: ${error}`);
		throw new Error('Checking of Typescript types failed', { cause: error });
	}
};
