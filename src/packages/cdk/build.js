void (async () => {
	const esbuild = await import('esbuild');
	const { glob } = await import('glob');

	// Get all entry points for the build but not the test files
	const entryPoints = await glob('./src/**/*.ts', {
		ignore: ['./src/**/*.test.ts'],
	});
	await esbuild.build({
		outdir: 'lib',
		format: 'cjs',
		platform: 'node',
		sourcemap: 'linked',
		entryPoints,
	});

	// The ECS stack builds its image from this, relative to the compiled code.
	const { cp } = await import('node:fs/promises');
	await cp('./src/docker/Dockerfile', './lib/docker/Dockerfile');
})();
