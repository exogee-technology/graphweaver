/**
 * Checks that Node can use what we publish. Run it after a build.
 *
 * - Importing each package works, and doesn't leave anything running.
 * - Relative imports in the JavaScript and the type declarations name a file that exists. Bundlers
 *   fill in a missing extension or `/index.js`, but Node, and TypeScript with `node16` or `nodenext`
 *   module resolution, don't.
 */
import { execFile } from 'node:child_process';
import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const packages = path.resolve(import.meta.dirname, '../packages');

// The Admin UI is a web page rather than a library: importing it renders it.
const notLibraries = ['@exogee/graphweaver-admin-ui'];

// Packages that refuse to load without these.
const env = {
	...process.env,
	XERO_CLIENT_ID: 'test',
	XERO_CLIENT_SECRET: 'test',
	XERO_CLIENT_REDIRECT_URIS: 'http://localhost',
};

// `import … from './x'`, `export … from './x'` and `import './x'` at the start of a line, which leaves
// out examples in comments, and `import('./x')` in types.
const relativeImport =
	/(?:^(?:import|export)\b[^'"`;]*|\bimport\()["'](\.{1,2}(?:\/[^"']*)?)["']/gm;

const findBrokenImports = (directory, pattern) =>
	globSync(pattern, { cwd: directory }).flatMap((file) => {
		const source = readFileSync(path.join(directory, file), 'utf8');

		return [...source.matchAll(relativeImport)]
			.map(([, specifier]) => specifier)
			.filter((specifier) => {
				let target = path.resolve(directory, path.dirname(file), specifier);
				if (file.endsWith('.d.ts')) target = target.replace(/\.js$/, '.d.ts');
				return !existsSync(target) || !statSync(target).isFile();
			})
			.map((specifier) => `${file} imports "${specifier}"`);
	});

const findImportError = async (directory, name) => {
	try {
		// Importing a package by its own name goes through its exports, as it would for a consumer.
		const script = `await import(${JSON.stringify(name)})`;
		await run(process.execPath, ['--input-type=module', '--eval', script], {
			cwd: directory,
			env,
			timeout: 30_000,
		});
	} catch (error) {
		return error.killed ? "importing it doesn't let Node exit" : error.stderr || error.message;
	}
};

const checks = globSync('*/package.json', { cwd: packages }).map(async (file) => {
	const directory = path.join(packages, path.dirname(file));
	const {
		name,
		private: isPrivate,
		main,
		exports,
	} = JSON.parse(readFileSync(path.join(packages, file), 'utf8'));
	if (isPrivate || notLibraries.includes(name) || !(main || exports)) return true;

	// Node only lets a package import itself by name when it has exports.
	const importError = await findImportError(directory, exports ? name : `./${main}`);
	const problems = [
		...(importError ? [importError] : []),
		...findBrokenImports(directory, 'lib/**/*.d.ts'),
		// Importing a package follows its JavaScript imports too, unless Node gets a separate build.
		...(exports?.['.']?.node ? findBrokenImports(directory, 'lib/**/*.js') : []),
	];

	console.log(`${problems.length ? '✗' : '✓'} ${name}`);
	for (const problem of problems.slice(0, 10)) console.log(`    ${problem.trim()}`);
	if (problems.length > 10) console.log(`    and ${problems.length - 10} more`);

	return problems.length === 0;
});

if ((await Promise.all(checks)).includes(false)) process.exit(1);
