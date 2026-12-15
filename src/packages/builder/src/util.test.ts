import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { addStartFunctionIfNeeded, baseEsbuildConfig, copyWasmFilesNextToBundle } from './util.js';

describe('addStartFunctionIfNeeded', () => {
	let root: string;

	beforeEach(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), 'graphweaver-builder-'));
		vi.spyOn(console, 'log').mockImplementation(() => {});
	});

	afterEach(() => {
		fs.rmSync(root, { recursive: true, force: true });
		vi.restoreAllMocks();
	});

	const bundle = async (index: string) => {
		fs.mkdirSync(path.join(root, 'src/backend'), { recursive: true });
		fs.writeFileSync(path.join(root, 'src/backend/index.ts'), index);
		fs.writeFileSync(path.join(root, 'src/backend/types.ts'), 'export type Context = {};\n');

		const { outputFiles } = await build({
			entryPoints: [path.join(root, 'src/backend/index.ts')],
			bundle: true,
			write: false,
			format: 'esm',
			logLevel: 'silent',
			plugins: [addStartFunctionIfNeeded()],
		});

		return outputFiles[0].text;
	};

	// Read as JavaScript, `new Graphweaver<Context>({})` is two comparisons, which would import a
	// type as a value and drop the options on the floor.
	test('keeps the entry point TypeScript when appending the start command', async () => {
		const output = await bundle(
			[
				"import type {} from './types';",
				"import { Context } from './types';",
				'class Graphweaver<T> { constructor(public options: object) {} start(_: object) {} }',
				'export const graphweaver = new Graphweaver<Context>({ name: "app" });',
			].join('\n')
		);

		expect(output).toContain('new Graphweaver({ name: "app" })');
		expect(output).toContain('graphweaver.start(');
	});

	test('keeps a Lambda entry point TypeScript too', async () => {
		const output = await bundle(
			[
				"import { Context } from './types';",
				'class Graphweaver<T> { handler() {} }',
				'export const graphweaver = new Graphweaver<Context>();',
				'export const handler = graphweaver.handler();',
			].join('\n')
		);

		expect(output).toContain('new Graphweaver()');
		expect(output).not.toContain('graphweaver.start(');
	});
});

describe('baseEsbuildConfig', () => {
	let root: string;

	beforeEach(() => {
		// Node reports __filename by its real path, and the temp directory is a symlink on macOS.
		root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graphweaver-builder-')));
	});

	afterEach(() => {
		fs.rmSync(root, { recursive: true, force: true });
	});

	// OpenTelemetry's exporters do this as they load, and the bundle is CommonJS, where esbuild
	// would otherwise leave import.meta empty and createRequire would throw.
	test('gives ES modules a working import.meta in the CommonJS bundle', async () => {
		fs.writeFileSync(
			path.join(root, 'index.mjs'),
			[
				"import { createRequire } from 'node:module';",
				'const require = createRequire(import.meta.url);',
				"console.log(JSON.stringify({ path: typeof require('node:path').join, dirname: import.meta.dirname, filename: import.meta.filename }));",
			].join('\n')
		);

		const outfile = path.join(root, 'bundle.js');
		await build({
			...baseEsbuildConfig,
			sourcemap: false,
			logLevel: 'silent',
			entryPoints: [path.join(root, 'index.mjs')],
			outfile,
		});

		const output = JSON.parse(execFileSync(process.execPath, [outfile], { encoding: 'utf8' }));
		expect(output).toEqual({ path: 'function', dirname: root, filename: outfile });
	});
});

describe('copyWasmFilesNextToBundle', () => {
	let root: string;

	beforeEach(() => {
		root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graphweaver-builder-')));
	});

	afterEach(() => {
		fs.rmSync(root, { recursive: true, force: true });
	});

	// This is how Emscripten output such as node-sqlite3-wasm finds its WebAssembly. Bundled,
	// __dirname is the bundle's folder, so the file has to be there for the app to start.
	test('copies a .wasm file that a bundled module loads from beside itself', async () => {
		const packageFolder = path.join(root, 'node_modules/fake-wasm/dist');
		fs.mkdirSync(packageFolder, { recursive: true });
		fs.writeFileSync(
			path.join(root, 'node_modules/fake-wasm/package.json'),
			JSON.stringify({ name: 'fake-wasm', main: 'dist/fake-wasm.js' })
		);
		fs.writeFileSync(
			path.join(packageFolder, 'fake-wasm.js'),
			"module.exports = require('fs').readFileSync(__dirname + '/' + \"fake-wasm.wasm\", 'utf8');\n"
		);
		fs.writeFileSync(path.join(packageFolder, 'fake-wasm.wasm'), 'the module');
		fs.writeFileSync(path.join(packageFolder, 'unused.wasm'), 'nothing names this');
		fs.writeFileSync(path.join(root, 'index.js'), "console.log(require('fake-wasm'));\n");

		const outfile = path.join(root, 'dist/backend/index.js');
		await build({
			...baseEsbuildConfig,
			sourcemap: false,
			logLevel: 'silent',
			absWorkingDir: root,
			entryPoints: [path.join(root, 'index.js')],
			outfile,
			plugins: [copyWasmFilesNextToBundle()],
		});

		expect(execFileSync(process.execPath, [outfile], { encoding: 'utf8' })).toBe('the module\n');
		expect(fs.readdirSync(path.dirname(outfile)).sort()).toEqual(['fake-wasm.wasm', 'index.js']);
	});
});
