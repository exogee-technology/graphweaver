import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, type Rolldown } from 'vite';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { viteConfig } from './vite-config.js';

describe('viteConfig', () => {
	let root: string;

	const write = (file: string, contents: string) => {
		const target = path.join(root, file);
		fs.mkdirSync(path.dirname(target), { recursive: true });
		fs.writeFileSync(target, contents);
	};

	const writePackage = (directory: string, name: string, version: string) => {
		const base = `${directory}/node_modules/${name}`;
		write(`${base}/package.json`, JSON.stringify({ name, version, main: 'index.js' }));
		write(`${base}/index.js`, `export const version = '${name}@${version}';`);
	};

	beforeEach(() => {
		root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graphweaver-vite-')));
		vi.spyOn(process, 'cwd').mockReturnValue(root);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		fs.rmSync(root, { recursive: true, force: true });
	});

	test("loads one copy of React and Mantine when the project's versions differ from the Admin UI's", async () => {
		for (const name of ['react', 'react-dom', '@mantine/core']) {
			writePackage('admin-ui', name, '1.0.0');
			writePackage('project', name, '1.0.1');
		}

		const imports = `
			import { version as react } from 'react';
			import { version as reactDom } from 'react-dom';
			import { version as mantine } from '@mantine/core';
		`;
		write('project/page.js', `${imports} export const page = [react, reactDom, mantine];`);
		write(
			'admin-ui/main.js',
			`${imports} import { page } from '../project/page.js'; console.log(react, reactDom, mantine, page);`
		);

		const { resolve } = await viteConfig({ rootDirectory: path.join(root, 'admin-ui') });
		const { output } = (await build({
			configFile: false,
			logLevel: 'silent',
			root: path.join(root, 'admin-ui'),
			resolve,
			build: { write: false, minify: false, rolldownOptions: { input: 'main.js' } },
		})) as Rolldown.RolldownOutput;

		const [{ code }] = output;
		expect(new Set(code.match(/[@\w/-]+@1\.0\.\d/g))).toEqual(
			new Set(['react@1.0.0', 'react-dom@1.0.0', '@mantine/core@1.0.0'])
		);
	});
});
