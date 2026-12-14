import { BigIntType, EnumArrayType } from '@mikro-orm/core';
import { Enum, Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { ApiKeyEntity } from '@exogee/graphweaver-auth';
import { Roles } from '../../auth/roles';

@Entity({ tableName: 'api_key' })
export class ApiKey implements ApiKeyEntity<Roles> {
	@PrimaryKey({ type: new BigIntType('string') })
	id!: string;

	@Property({ type: String, fieldName: 'api_key' })
	key!: string;

	@Property({ type: String })
	secret!: string;

	@Property({ type: Boolean, default: false })
	revoked!: boolean;

	@Enum({ type: EnumArrayType, items: () => Roles, array: true, default: [] })
	roles!: Roles[];
}
