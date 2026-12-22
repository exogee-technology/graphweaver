import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, type Rolldown } from 'vite';
import { afterEach, beforeEach, expect, test } from 'vitest';

import graphweaver from './index.js';

let root: string;

const write = (file: string, contents: string) => {
	const target = path.join(root, file);
	fs.mkdirSync(path.dirname(target), { recursive: true });
	fs.writeFileSync(target, contents);
};

beforeEach(() => {
	root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graphweaver-plugin-')));
});

afterEach(() => {
	fs.rmSync(root, { recursive: true, force: true });
});

test("finds the project's packages from the Admin UI, and uses their build for browsers", async () => {
	write('admin-ui/main.js', `import { target } from 'components'; console.log(target);`);
	write(
		'project/node_modules/components/package.json',
		JSON.stringify({
			name: 'components',
			type: 'module',
			exports: { node: './node.js', default: './browser.js' },
		})
	);
	write('project/node_modules/components/node.js', `export const target = 'built for node';`);
	write(
		'project/node_modules/components/browser.js',
		`export const target = 'built for browsers';`
	);

	const { output } = (await build({
		configFile: false,
		logLevel: 'silent',
		root: path.join(root, 'admin-ui'),
		plugins: [graphweaver({ projectRoot: path.join(root, 'project') })],
		build: { write: false, minify: false, rolldownOptions: { input: 'main.js' } },
	})) as Rolldown.RolldownOutput;

	expect(output[0].code).toContain('built for browsers');
	expect(output[0].code).not.toContain('built for node');
});
