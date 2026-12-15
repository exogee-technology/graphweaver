import { Entity, Field } from '../decorators/index.js';
import type { DateTimeFormat } from '../decorators/index.js';

@Entity('AdminUiFieldFormatMetadata', {
	apiOptions: { excludeFromBuiltInOperations: true, excludeFromFederation: true },
})
export class AdminUiFieldFormatMetadata {
	@Field(() => String, { nullable: false })
	type!: 'date' | 'currency';

	@Field(() => String, { nullable: true })
	timezone?: string;

	@Field(() => String, { nullable: true })
	format?: DateTimeFormat;

	@Field(() => String, { nullable: true })
	variant?: string;
}
