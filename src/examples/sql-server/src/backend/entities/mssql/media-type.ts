import { Collection } from '@mikro-orm/core';
import { Entity, OneToMany, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { Track } from './track';

@Entity({ tableName: 'MediaType' })
export class MediaType {
	@PrimaryKey({ fieldName: 'MediaTypeId', type: 'integer' })
	mediaTypeId!: number;

	@Property({ fieldName: 'Name', type: 'string', length: 120, nullable: true })
	name?: string;

	@OneToMany({ entity: () => Track, mappedBy: 'mediaType' })
	tracks = new Collection<Track>(this);
}
