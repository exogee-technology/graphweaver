#!/usr/bin/env node
import * as builder from '@exogee/graphweaver-builder';
import * as utils from '@graphql-tools/utils';

const generateTypes = async () => {
	const { graphweaver } = await builder.importDevBackend();

	if (!graphweaver?.schema) {
		console.warn(
			'No schema found. To generate types make sure that you export Graphweaver from your index file.'
		);
		process.exit(0);
	}

	// Get the types output path from the config
	const codegenOptions = graphweaver.config.fileAutoGenerationOptions;

	const sdl = utils.printSchemaWithDirectives(graphweaver.schema);
	await builder.codeGenerator(sdl, codegenOptions);
};

generateTypes()
	.then(() => {
		process.exit(0);
	})
	.catch((e) => {
		console.error(
			`\n\nGenerating Types Error: \n\n${e?.message ?? 'An error occurred while generating types.'}\n\nPlease resolve the above error to auto-generate types.`
		);
		process.exit(1);
	});
