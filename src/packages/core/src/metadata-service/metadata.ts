import { Entity, Field } from '../decorators/index.js';
import { AdminUiEntityMetadata } from './entity.js';
import { AdminUiEnumMetadata } from './enum.js';

@Entity('AdminUiMetadata', {
	apiOptions: { excludeFromBuiltInOperations: true, excludeFromFederation: true },
})
export class AdminUiMetadata {
	@Field(() => [AdminUiEntityMetadata])
	public entities: AdminUiEntityMetadata[] = [];

	@Field(() => [AdminUiEnumMetadata])
	public enums: AdminUiEnumMetadata[] = [];
}
