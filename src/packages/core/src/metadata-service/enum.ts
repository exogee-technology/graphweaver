import { Entity, Field } from '../decorators/index.js';
import { AdminUiEnumValueMetadata } from './enum-value.js';

@Entity('AdminUiEnumMetadata', {
	apiOptions: { excludeFromBuiltInOperations: true, excludeFromFederation: true },
})
export class AdminUiEnumMetadata {
	@Field(() => String)
	name!: string;

	@Field(() => [AdminUiEnumValueMetadata])
	values() {
		return [];
	}
}
