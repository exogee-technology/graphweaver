import { BigIntType, Collection } from '@mikro-orm/core';
import { Entity, PrimaryKey, Property, ManyToMany } from '@mikro-orm/decorators/legacy';

import { Task } from './task';

@Entity()
export class Tag {
	@PrimaryKey({ type: new BigIntType('string') })
	id!: string;

	@Property({ type: String })
	name!: string;

	@ManyToMany(() => Task, (task) => task.tags)
	tasks = new Collection<Task>(this);
}
