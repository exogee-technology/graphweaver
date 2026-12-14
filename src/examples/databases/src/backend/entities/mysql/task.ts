import { ExternalIdField } from '@exogee/graphweaver-mikroorm';
import { BigIntType } from '@mikro-orm/core';
import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';

@Entity()
export class Task {
	@PrimaryKey({ type: new BigIntType() })
	id!: bigint;

	@Property({ type: String })
	description!: string;

	@Property({ type: Boolean, fieldName: 'completed' })
	isCompleted!: boolean;

	@Property({ type: Date })
	createdAt!: Date;

	@Property({ type: Date })
	updatedAt!: Date;

	@Property({ type: Date, nullable: true })
	dueAt?: Date;

	@ExternalIdField({ from: 'user' })
	@Property({ type: new BigIntType('string') })
	userId!: string;
}
