import { Entity, Field } from '../decorators/index.js';
import { ID, Sort } from '../types.js';

import {
	GraphQLJSON,
	GraphQLNanoTimestamp,
	GraphQLNanoDuration,
} from '@exogee/graphweaver-scalars';

export const addTraceEntityToSchema = () => {
	// We are applying the decorators to the Trace class here if tracing is enabled.
	Field(() => ID)(Trace.prototype, 'id');
	Field(() => String, { adminUIOptions: { hideInFilterBar: true, hideInTable: true } })(
		Trace.prototype,
		'spanId'
	);
	Field(() => String, {
		nullable: true,
		adminUIOptions: { hideInFilterBar: true, hideInTable: true },
	})(Trace.prototype, 'parentId');
	Field(() => String)(Trace.prototype, 'name');
	Field(() => GraphQLNanoTimestamp, { adminUIOptions: { hideInFilterBar: true } })(
		Trace.prototype,
		'timestamp'
	);
	Field(() => GraphQLNanoDuration, { adminUIOptions: { hideInFilterBar: true } })(
		Trace.prototype,
		'duration'
	);
	Field(() => String)(Trace.prototype, 'traceId');
	Field(() => GraphQLJSON, { adminUIOptions: { hideInFilterBar: true, hideInTable: true } })(
		Trace.prototype,
		'attributes'
	);

	Entity<Trace>('Trace', {
		adminUIOptions: {
			readonly: true,
			hideInSideBar: true,
			fieldForDetailPanelNavigationId: 'traceId',
			defaultFilter: {
				parentId: null,
				// The Admin UI's own trace list and trace viewer queries.
				name_nin: [
					'GraphweaverMetadata',
					'TracesList',
					'TraceViewerSpans',
					'trace',
					'IntrospectionQuery',
				],
			},
			defaultSort: {
				timestamp: Sort.DESC,
			},
		},
		apiOptions: {
			excludeFromBuiltInWriteOperations: true,
			excludeFromTracing: true,
		},
	})(Trace);
};

export class Trace {
	id!: string;
	spanId!: string;
	parentId?: string | null;
	name!: string;
	timestamp!: bigint;
	duration!: bigint;
	traceId!: string;
	attributes!: Record<string, unknown>;
}
