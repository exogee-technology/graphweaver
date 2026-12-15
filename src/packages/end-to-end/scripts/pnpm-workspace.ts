import fs from 'node:fs';
import path from 'node:path';

/**
 * The same pnpm-workspace.yaml `graphweaver init` gives a new project (see
 * packages/cli/src/init/template.ts). pnpm 11 and later fail an install when a dependency has an
 * install script nobody approved, and this approves the ones Graphweaver brings in.
 *
 * It also makes the directory a workspace root of its own, so pnpm installs it on its own rather
 * than as part of this repository's workspace.
 */
export const writePnpmWorkspace = (directory = '.') =>
	fs.promises.writeFile(
		path.join(directory, 'pnpm-workspace.yaml'),
		`allowBuilds:
  esbuild: true
  keccak: true
  secp256k1: true
  '@apollo/protobufjs': false
  browser-tabs-lock: false
  es5-ext: false
  protobufjs: false
  serverless: false
`
	);
