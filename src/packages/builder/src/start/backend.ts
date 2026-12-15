import path from 'path';
import { spawn } from 'node:child_process';
import { rimraf } from 'rimraf';
import { build } from 'esbuild';
import dotenv from 'dotenv';
import os from 'os';

import log from 'log';
// @ts-expect-error There are no types for this module, but we're not calling anything on it directly
// so we don't actually care.
import logNode from 'log-node';
logNode();

// Serverless offline logs through the utilities Serverless hands its plugins. We don't run
// Serverless, so we give it loggers in the namespace Serverless uses, which log-node prints.
// It only reports progress when running Lambdas in Docker, which we never do.
const serverlessLog = log.get('serverless');
const noop = () => {};
const serverlessOfflineUtils = {
	log: {
		debug: serverlessLog.debug,
		info: serverlessLog.info,
		notice: serverlessLog.notice,
		verbose: serverlessLog.info,
		warning: serverlessLog.warning,
		error: serverlessLog.error,
	},
	progress: {
		get: () => ({ info: noop, notice: noop, update: noop, remove: noop }),
		notice: noop,
		remove: noop,
	},
};

import {
	baseEsbuildConfig,
	inputPathFor,
	makeAllPackagesExternalPlugin,
	devOutputPathFor,
	checkPackageForNativeModules,
	getExternalModules,
} from '../util.js';
import { generateStaticTrustedDocuments } from '../trusted-documents/index.js';

import { config } from '@exogee/graphweaver-config';

const isWindows = () => os.platform() === 'win32';

const getProjectRoot = () => {
	const cwd = process.cwd();

	if (!isWindows()) return cwd;

	const root = path.parse(cwd).root; // This is either '/' or 'C:\' on windows.
	const [_, projectRoot] = cwd.split(root);
	return projectRoot;
};

const builtInBackendFunctions: Record<string, any> = {
	'graphweaver-backend': {
		handler: path.join(getProjectRoot(), '.graphweaver', 'backend', 'index.handler'),
		environment: dotenv.config({ quiet: true }).parsed,
		events: [
			{
				http: {
					path: '/{proxy+}',
					method: 'ANY',
					cors: true,
				},
			},
		],
	},
};

export interface BackendStartOptions {
	host?: string /** Host to listen on e.g. 0.0.0.0 */;
	port: number /** Port to listen on, default is 9001 */;
}

export type BackendStartHooks = {
	/**
	 * Runs once `.graphweaver/backend/index.js` exists but before we boot from it, for anything
	 * that needs the built schema and has to end up inside the bundle. See `buildBackend`.
	 */
	onDevBundleReady?: () => Promise<boolean | void>;
};

export const startBackend = async (
	{ host, port }: BackendStartOptions,
	{ onDevBundleReady }: BackendStartHooks = {}
) => {
	console.log('Starting Backend...');

	const { additionalFunctions } = config().backend;
	const { onResolveServerlessOfflineConfiguration, onResolveEsbuildConfiguration } = config().start;
	// Get ready for our config.
	const backendFunctions = { ...builtInBackendFunctions };

	// Clear the folder
	await rimraf(path.join('.graphweaver', 'backend'));

	// The backend imports this, so it has to exist before we can build the backend. The schema
	// dependent half happens in onDevBundleReady below.
	await generateStaticTrustedDocuments();

	// Check if the prod build works, this build is not used at this stage, this is an early warning system to check for native modules.
	const checkNativeModules = build(
		onResolveEsbuildConfiguration({
			...baseEsbuildConfig,
			write: false, // disable writing to disk

			external: getExternalModules(),
			plugins: [checkPackageForNativeModules()],

			entryPoints: [inputPathFor('./src/backend/index')],
			outfile: `${devOutputPathFor('./src/backend/index')}.js`,
		})
	);

	// Put the index.js file in there.
	const buildDevBundle = () =>
		build(
			onResolveEsbuildConfiguration({
				...baseEsbuildConfig,

				// Anything in node_modules should be marked as external for running.
				plugins: [makeAllPackagesExternalPlugin()],

				entryPoints: ['./src/backend/index.ts'],
				outfile: '.graphweaver/backend/index.js',
			})
		);

	await Promise.all([checkNativeModules, buildDevBundle()]);

	// If the hook wrote files this bundle imports, build it again before we boot from it.
	// Otherwise the dev server would come up missing the generated trusted documents, and the
	// Admin UI wouldn't work against it.
	if (await onDevBundleReady?.()) await buildDevBundle();

	const buildDir = path.posix.join('file://', process.cwd(), `./.graphweaver/backend/index.js`);
	const { graphweaver, handler, azureHandler } = await import(buildDir);

	if (azureHandler && !handler) {
		// Azure Functions: spawn func start; project graphql.js loads built backend from .graphweaver/backend
		const funcPort = port + 1;
		const child = spawn('func', ['start', '--port', String(funcPort)], {
			cwd: process.cwd(),
			stdio: 'inherit',
			env: process.env,
			shell: isWindows(),
		});
		child.on('error', (err) => {
			console.error('Failed to start Azure Functions Core Tools (func). Is it installed?', err);
			process.exit(1);
		});
		child.on('exit', (code) => {
			if (code != null && code !== 0) {
				process.exit(code);
			}
		});
		return;
	}

	if (!handler) {
		if (additionalFunctions.length > 0) {
			throw new Error(
				'Additional functions are defined but no handler is exported. Please export a handler function to run Graphweaver in serverless mode.'
			);
		}

		graphweaver.start({ host, port: port + 1, path: '/' });
		return;
	}

	// Are there any custom additional functions we need to build?
	for (const additionalFunction of additionalFunctions) {
		if (
			// TODO: Better validation
			additionalFunction.handlerPath &&
			additionalFunction.method &&
			additionalFunction.urlPath
		) {
			await build(
				onResolveEsbuildConfiguration({
					...baseEsbuildConfig,

					entryPoints: [inputPathFor(additionalFunction.handlerPath)],
					outfile: `${devOutputPathFor(additionalFunction.handlerPath)}.js`,
				})
			);

			backendFunctions[
				`user-function:${additionalFunction.handlerPath}-${additionalFunction.method}-${additionalFunction.urlPath}`
			] = {
				handler: `${devOutputPathFor(additionalFunction.handlerPath)}.${
					additionalFunction.handlerName || 'handler'
				}`,
				environment: dotenv.config({ quiet: true }).parsed,
				events: [
					{
						http: {
							path: additionalFunction.urlPath,
							method: additionalFunction.method || 'ANY',
							cors: additionalFunction.cors ?? true,
						},
					},
				],
			};
		}
	}

	// Sadly there's no easy way to trigger Serverless programmatically:
	// https://github.com/serverless/serverless/issues/1678
	// And also there's no way to have the config file outside of the project files:
	// https://github.com/serverless/serverless/issues/9095
	// So we're going to just reach past serverless itself, and tell Serverless
	// offline to run all by its lonesome, passing in just the config it needs.

	// Loaded lazily because only the local Lambda emulation needs it.

	// We don't have types for serverless offline and that's ok.
	// eslint-disable-next-line @typescript-eslint/ban-ts-comment
	// @ts-expect-error
	const { default: ServerlessOffline } = await import('serverless-offline');

	const logLevel = process.env.LOGGING_LEVEL || 'trace';

	// Shim in a kind of serverless config so the plugin kicks up and does its job.
	const slsOffline = new ServerlessOffline(
		onResolveServerlessOfflineConfiguration({
			config: {
				servicePath: '/',
			},
			service: {
				provider: {
					name: 'aws',
					timeout: 30,

					environment: {
						// In dev it's helpful to trace.
						LOGGING_LEVEL: logLevel,
					},
				},
				custom: {
					'serverless-offline': {
						noPrependStageInUrl: true,
						useInProcess: true,
						...{ host: host ?? '::' },
						...(port
							? {
									httpPort: port + 1,
									lambdaPort: port + 2,
								}
							: {}),
					},
				},
				getAllFunctions: () => Object.keys(backendFunctions),
				getFunction: (key: string) => ({ ...backendFunctions[key], name: key }),
				getAllEventsInFunction: (key: string) => backendFunctions[key].events,
			},
		}),
		{
			printOutput: true,
			reloadHandler: true,
		},
		serverlessOfflineUtils
	);

	console.log(`Backend Log Level: ${logLevel}`);
	await slsOffline.start();
};
