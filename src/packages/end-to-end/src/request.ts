import supertestGraphql from 'supertest-graphql';

// supertest-graphql is CommonJS compiled from TypeScript, so its function is on
// `module.exports.default`, but an ES module that imports it is handed `module.exports` itself.
export const request = (supertestGraphql as unknown as { default: typeof supertestGraphql })
	.default;
