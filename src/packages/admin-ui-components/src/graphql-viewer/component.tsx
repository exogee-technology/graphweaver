import { CodeViewer } from '../code-viewer';

export const GraphQlViewer = ({ graphql }: { graphql: string }) => (
	<CodeViewer code={graphql} language="graphql" fill />
);
