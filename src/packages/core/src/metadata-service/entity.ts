import { GraphQLJSON } from '@exogee/graphweaver-scalars';

import { AdminUiFieldMetadata } from './field.js';
import { AdminUiEntityAttributeMetadata } from './entity-attribute.js';
import { Entity, Field } from '../decorators/index.js';
import { AggregationType, Sort } from '../types.js';
import type { Filter } from '../types.js';
import { graphweaverMetadata } from '../metadata.js';

graphweaverMetadata.collectEnumInformation({
	target: AggregationType,
	name: 'AggregationType',
});

@Entity('AdminUiEntityMetadata', {
	apiOptions: { excludeFromBuiltInOperations: true, excludeFromFederation: true },
})
export class AdminUiEntityMetadata {
	@Field(() => String)
	name!: string;

	@Field(() => String)
	plural!: string;

	@Field(() => String, { nullable: true })
	backendId?: string | null;

	@Field(() => String, { nullable: true })
	backendDisplayName?: string | null;

	@Field(() => String, { nullable: true })
	summaryField?: string | null;

	@Field(() => String)
	fieldForDetailPanelNavigationId!: string;

	@Field(() => String)
	primaryKeyField!: string;

	@Field(() => [AdminUiFieldMetadata])
	fields?: AdminUiFieldMetadata[] = [];

	@Field(() => GraphQLJSON, { nullable: true })
	defaultFilter?: Filter<unknown>;

	@Field(() => GraphQLJSON, { nullable: true })
	defaultSort?: Partial<Record<string, Sort>>;

	@Field(() => AdminUiEntityAttributeMetadata)
	attributes?: AdminUiEntityAttributeMetadata;

	@Field(() => [AggregationType])
	supportedAggregationTypes!: AggregationType[];

	@Field(() => Boolean)
	supportsPseudoCursorPagination!: boolean;

	@Field(() => Boolean)
	hideInSideBar!: boolean;

	@Field(() => Boolean)
	excludeFromTracing!: boolean;
}
