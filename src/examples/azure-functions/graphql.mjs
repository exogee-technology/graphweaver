// Azure Functions v4 entry: loads the built backend (dev: .graphweaver/backend from graphweaver start; deploy: use dist/ folder and its graphql.mjs)
import { app } from '@azure/functions';
import { azureHandler } from './.graphweaver/backend/index.mjs';

app.http('graphql', {
	methods: ['GET', 'POST', 'OPTIONS'],
	authLevel: 'anonymous',
	route: '/', // respond at root (http://localhost:9001/) so it matches other Graphweaver backends
	handler: azureHandler,
});
