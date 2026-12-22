import { CodeViewer } from '../code-viewer/index.js';

export const GraphQlViewer = ({ graphql }: { graphql: string }) => (
	<CodeViewer code={graphql} language="graphql" fill />
);
