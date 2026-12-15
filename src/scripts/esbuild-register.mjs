// Runs TypeScript in Node through esbuild: `node --import <this file> some-script.ts`.
//
// Node can strip types by itself, but our tests and scripts use decorators and import each other
// without file extensions, which it won't do. This does just those two things.
//
// - TypeScript files under our own folders are transpiled to ES modules. Anything in node_modules
//   and every JavaScript file load exactly as they would without us, so packages such as graphql
//   that ship both CommonJS and ES module builds still have one copy in the process.
// - An import that Node can't resolve is retried as a TypeScript file or a folder's index.ts:
//   `./utils`, `./utils.js` and `@exogee/graphweaver/src/operations` all find their `.ts` source.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const TYPESCRIPT = /\.[cm]?tsx?$/;
const SUFFIXES = ['.ts', '.tsx', '/index.ts', '/index.tsx'];
const UNRESOLVED = new Set(['ERR_MODULE_NOT_FOUND', 'ERR_UNSUPPORTED_DIR_IMPORT']);

registerHooks({
	resolve(specifier, context, nextResolve) {
		try {
			return nextResolve(specifier, context);
		} catch (error) {
			if (!UNRESOLVED.has(error?.code)) throw error;

			const base = specifier.replace(/\.js$/, '');
			for (const suffix of SUFFIXES) {
				try {
					return nextResolve(base + suffix, context);
				} catch {
					// Try the next one.
				}
			}

			throw error;
		}
	},

	load(url, context, nextLoad) {
		if (!url.startsWith('file:') || url.includes('/node_modules/')) return nextLoad(url, context);

		const path = fileURLToPath(url);
		if (!TYPESCRIPT.test(path)) return nextLoad(url, context);

		const { code } = transformSync(readFileSync(path, 'utf8'), {
			loader: path.endsWith('x') ? 'tsx' : 'ts',
			format: 'esm',
			platform: 'node',
			target: `node${process.versions.node.split('.')[0]}`,
			sourcefile: path,
			sourcemap: 'inline',
			// These match the repository's tsconfig, which esbuild doesn't read when transforming.
			tsconfigRaw: {
				compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false },
			},
		});

		return { format: 'module', source: code, shortCircuit: true };
	},
});
