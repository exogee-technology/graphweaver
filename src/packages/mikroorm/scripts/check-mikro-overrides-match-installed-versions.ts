import { readFileSync } from 'node:fs';

const read = (relativePath: string) => readFileSync(new URL(relativePath, import.meta.url), 'utf8');

const packageVersion = JSON.parse(read('../package.json')).devDependencies['@mikro-orm/core'];

// The overrides live in the workspace's pnpm-workspace.yaml. It's one line we're after, so match it
// rather than pull in a YAML parser.
const overrideVersion = read('../../../pnpm-workspace.yaml').match(
	/^\s+'@mikro-orm\/core':\s*'?([^'\s]+)'?\s*$/m
)?.[1];

console.log(
	`Checking @mikro-orm/core version. Installed: '${packageVersion}', Overridden: '${overrideVersion}'`
);

if (packageVersion !== overrideVersion) {
	throw new Error(
		`@mikro-orm/core version mismatch. Installed: '${packageVersion}', Overridden: '${overrideVersion}'`
	);
} else {
	console.log('Success: versions match.');
}
