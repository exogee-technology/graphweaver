import { writeFileSync, mkdirSync } from 'fs';
import { packagesForBackend } from './backend.js';
import {
	graphweaverVersion,
	GRAPHQL_TARGET_VERSION,
	NODE_TYPES_TARGET_VERSION,
	TYPESCRIPT_TARGET_VERSION,
} from './constants.js';
import { Backend } from './index.js';

export const makePackageJson = (projectName: string, backends: Backend[], version?: string) => {
	const backendPackages = Object.assign(
		{},
		...backends.map((backend) => packagesForBackend(backend, version))
	);

	const packageJson = {
		name: projectName,
		version: '0.1.0',
		description: `${projectName} Graphweaver Project`,
		scripts: {
			build: 'graphweaver build',
			start: 'graphweaver start',
			watch: 'graphweaver watch',
			import: 'graphweaver import',
		},
		dependencies: {
			'@exogee/graphweaver': graphweaverVersion(version, '@exogee/graphweaver'),
			'@exogee/graphweaver-scalars': graphweaverVersion(version, '@exogee/graphweaver-scalars'),
			'@exogee/graphweaver-server': graphweaverVersion(version, '@exogee/graphweaver-server'),
			...backendPackages,
			graphql: GRAPHQL_TARGET_VERSION,
		},
		devDependencies: {
			'@types/node': NODE_TYPES_TARGET_VERSION,
			graphweaver: graphweaverVersion(version, 'graphweaver'),
			typescript: TYPESCRIPT_TARGET_VERSION,
		},
	};

	writeFileSync(`${projectName}/package.json`, JSON.stringify(packageJson, null, 4));
};

export const makeDirectories = (projectName: string) => {
	mkdirSync(projectName);
	mkdirSync(`${projectName}/src`);
	mkdirSync(`${projectName}/src/backend`);
	mkdirSync(`${projectName}/src/backend/schema`);
};

export const makeDatabase = (projectName: string, backends: Backend[]) => {
	const hasPostgres = backends.some((backend) => backend === Backend.Postgres);
	const hasMySql = backends.some((backend) => backend === Backend.Mysql);
	const hasSqlite = backends.some((backend) => backend === Backend.Sqlite);

	let example;
	if (hasPostgres) {
		example = `import { PostgreSqlDriver } from '@mikro-orm/postgresql';

export const connection = {
	connectionManagerId: 'postgres',
	mikroOrmConfig: {
		driver: PostgreSqlDriver,
		entities: [],
		dbName: process.env.DATABASE_NAME || 'your_db_name',
		user: process.env.DATABASE_USER || 'your_user',
		password: process.env.DATABASE_PASSWORD || 'your_password',
		host: process.env.DATABASE_HOST || 'localhost',
		port: process.env.DATABASE_PORT ? parseInt(process.env.DATABASE_PORT) : 5432,
	},
};`;
	} else if (hasMySql) {
		example = `import { MySqlDriver } from '@mikro-orm/mysql';

export const connection = {
	connectionManagerId: 'mysql',
	mikroOrmConfig: {
		driver: MySqlDriver,
		entities: [],
		dbName: process.env.DATABASE_NAME || 'your_db_name',
		user: process.env.DATABASE_USER || 'your_user',
		password: process.env.DATABASE_PASSWORD || 'your_password',
		port: process.env.DATABASE_PORT ? parseInt(process.env.DATABASE_PORT) : 3306,
	},
};`;
	} else if (hasSqlite) {
		example = `import { SqliteDriver } from 'mikro-orm-sqlite-wasm';

export const connection = {
	connectionManagerId: 'sqlite',
	mikroOrmConfig: {
		driver: SqliteDriver,
		entities: [],
		dbName: process.env.DATABASE_NAME || 'your_db_name_with_path',
	},
};`;
	} else {
		throw new Error(`Could not determine database type from ${backends}`);
	}

	const database = `/*
You'll want to import your database connection here or use the 'npx graphweaver@latest import' command do generate it.
Example:

${example}

*/`;

	writeFileSync(`${projectName}/src/backend/database.ts`, database);
};

export const makeIndex = (projectName: string) => {
	const index = `\
/* ${projectName} Graphweaver Project */
import Graphweaver from '@exogee/graphweaver-server';

import './schema';

export const graphweaver = new Graphweaver();
export const handler = graphweaver.handler();

`;

	writeFileSync(`${projectName}/src/backend/index.ts`, index);
};

export const makeSchemaIndex = (projectName: string) => {
	const index = `\
/* ${projectName} Graphweaver Project - Schema */
export const resolvers = []; // add your resolvers here 
`;

	writeFileSync(`${projectName}/src/backend/schema/index.ts`, index);
};

export const makeTsConfig = (projectName: string) => {
	const tsConfig = {
		compilerOptions: {
			outDir: './lib',
			rootDir: './src',
			noUnusedLocals: false,
			experimentalDecorators: true,
			emitDecoratorMetadata: true,
			target: 'es2019',
			module: 'es2020',
			moduleResolution: 'bundler',
			allowSyntheticDefaultImports: true,
			esModuleInterop: true,
			skipLibCheck: true,
		},
		exclude: ['**/node_modules/**', '**/lib/**'],
		include: ['./src'],
	};

	writeFileSync(`${projectName}/tsconfig.json`, JSON.stringify(tsConfig, null, 4));
};

export const makeReadme = (projectName: string) => {
	const readme = `# ${projectName} Graphweaver Project`;
	writeFileSync(`${projectName}/README.md`, readme);
};

// pnpm 11 and later fail an install when a dependency has an install script nobody has approved.
// These are the ones Graphweaver's packages bring in, auth included. esbuild installs its binary,
// and keccak and secp256k1 pick a prebuilt native module. The rest only print notices, check
// versions or download what they'd download on first use anyway, so they stay off. npm and Yarn
// ignore this file.
export const makePnpmWorkspace = (projectName: string) => {
	const pnpmWorkspace = `allowBuilds:
  esbuild: true
  keccak: true
  secp256k1: true
  '@apollo/protobufjs': false
  browser-tabs-lock: false
  es5-ext: false
  protobufjs: false
  serverless: false
`;
	writeFileSync(`${projectName}/pnpm-workspace.yaml`, pnpmWorkspace);
};

export const makeGitIgnore = (projectName: string) => {
	const gitIgnore = `
# Dependency directories
node_modules

# dotenv environment variables file
.env
.env.test

# Built artefacts
lib
.graphweaver
`;
	writeFileSync(`${projectName}/.gitignore`, gitIgnore);
};
