import { Collection } from '@mikro-orm/core';
import { Entity, OneToMany, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { Album } from './album';

@Entity({ tableName: 'Artist' })
export class Artist {
	@PrimaryKey({ fieldName: 'ArtistId', type: 'number' })
	artistId!: number;

	@Property({ fieldName: 'Name', type: 'NVARCHAR(120)', nullable: true })
	name?: string;

	@OneToMany({ entity: () => Album, mappedBy: 'artist' })
	albums = new Collection<Album>(this);
}
