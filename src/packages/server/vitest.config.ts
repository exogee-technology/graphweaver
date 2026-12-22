import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['src/**/*.{test,spec}.?(c|m)[jt]s?(x)'],
		server: {
			deps: {
				// Load the other packages in this repository from their builds, as Node would. Otherwise
				// Vite processes them, and they get a different copy of graphql from everything else.
				external: [/\/packages\/[^/]+\/lib\//],
			},
		},
	},
});
