import { gql } from '@apollo/client';

// The build finds this by scanning the Admin UI package, and trusts it when the schema has
// `traces`. It isn't called `TracesList` because that's the generated list query for the `Trace`
// entity, and operation names have to be unique within the Admin UI's allow list.
export const queryForTrace = gql`
	query TraceViewerSpans($id: String!) {
		traces(filter: { traceId: $id }, pagination: { orderBy: { timestamp: ASC } }) {
			id
			spanId
			traceId
			parentId
			name
			timestamp
			duration
			attributes
		}
	}
`;
