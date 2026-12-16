import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

const builderPackage = path.resolve(import.meta.dirname, '../..');
const esbuildRegister = path.resolve(builderPackage, '../../scripts/esbuild-register.mjs');

describe('buildBackend', () => {
	let root: string;

	beforeEach(() => {
		root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graphweaver-builder-')));
	});

	afterEach(() => {
		fs.rmSync(root, { recursive: true, force: true });
	});

	const writeFiles = (folder: string, files: Record<string, string>) => {
		for (const [file, contents] of Object.entries(files)) {
			fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
			fs.writeFileSync(path.join(folder, file), contents);
		}
	};

	// Serverless packages often ship without a node_modules, so whatever the bundle imports as it
	// loads has to be inside it. MikroORM's Postgres driver imports pg-cursor, which no app knows to
	// list because only MikroORM depends on it.
	test(
		'builds a Postgres app that lists pg into a bundle that starts without node_modules',
		{ timeout: 60_000 },
		() => {
			const app = path.join(root, 'app');
			writeFiles(app, {
				'package.json': JSON.stringify({
					name: 'postgres-app',
					dependencies: { '@mikro-orm/postgresql': '7', pg: '8' },
				}),
				'tsconfig.json': JSON.stringify({
					compilerOptions: {
						target: 'esnext',
						module: 'esnext',
						moduleResolution: 'bundler',
						strict: true,
						skipLibCheck: true,
						experimentalDecorators: true,
						emitDecoratorMetadata: true,
						types: [],
					},
					include: ['src'],
				}),
				'src/backend/index.ts': `
					import Graphweaver from '@exogee/graphweaver-server';
					import { Entity, Field, ID } from '@exogee/graphweaver';
					import { MikroBackendProvider } from '@exogee/graphweaver-mikroorm';
					import { Entity as DataEntity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
					import { PostgreSqlDriver } from '@mikro-orm/postgresql';

					@DataEntity()
					class OrmTask {
						@PrimaryKey({ type: 'number' })
						id!: number;

						@Property({ type: 'string' })
						description!: string;
					}

					const connection = {
						connectionManagerId: 'pg',
						mikroOrmConfig: { entities: [OrmTask], driver: PostgreSqlDriver },
					};

					@Entity('Task', { provider: new MikroBackendProvider(OrmTask, connection) })
					export class Task {
						@Field(() => ID)
						id!: number;

						@Field(() => String)
						description!: string;
					}

					export const graphweaver = new Graphweaver();
					export const azureHandler = graphweaver.azureHandler();
				`,
			});
			// What a version that built CommonJS would have left behind, which AWS Lambda would prefer.
			writeFiles(app, { 'dist/backend/index.js': '', 'dist/graphql.js': '' });
			fs.symlinkSync(path.join(builderPackage, 'node_modules'), path.join(app, 'node_modules'));

			// esbuild and the builder both take the app's folder from the process's working directory.
			execFileSync(
				process.execPath,
				[
					'--import',
					esbuildRegister,
					'--input-type=module',
					'--eval',
					`const { buildBackend } = await import(${JSON.stringify(path.join(builderPackage, 'src/build/backend.ts'))});
					await buildBackend();`,
				],
				{ cwd: app, encoding: 'utf8', stdio: 'pipe' }
			);

			// Azure provides @azure/functions, so it's the only package the deployed app can rely on.
			const deployed = path.join(root, 'deployed');
			fs.cpSync(path.join(app, 'dist'), deployed, { recursive: true });
			expect(fs.readdirSync(deployed).sort()).toEqual(['backend', 'graphql.mjs', 'host.json']);
			expect(fs.readdirSync(path.join(deployed, 'backend')).sort()).toEqual([
				'index.json',
				'index.mjs',
				'index.mjs.map',
			]);
			writeFiles(deployed, {
				'node_modules/@azure/functions/index.js': `
					exports.app = {
						http: (name, { handler }) => console.log('registered ' + name + ': ' + typeof handler),
					};
				`,
			});

			// pnpm points NODE_PATH at every package in the monorepo, which would hide a missing one.
			const { NODE_PATH: _, ...env } = process.env;
			const output = execFileSync(
				process.execPath,
				['--input-type=module', '--eval', `await import('./graphql.mjs'); process.exit(0);`],
				{ cwd: deployed, env, encoding: 'utf8', stdio: 'pipe' }
			);
			expect(output).toContain('registered graphql: function');
		}
	);
});
