import { Collection } from '@mikro-orm/core';
import { Entity, ManyToMany, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { Track } from './track';

@Entity({ tableName: 'Playlist' })
export class Playlist {
	@PrimaryKey({ fieldName: 'PlaylistId', type: 'integer' })
	playlistId!: number;

	@Property({ fieldName: 'Name', type: 'string', length: 120, nullable: true })
	name?: string;

	@ManyToMany({
		entity: () => Track,
		pivotTable: 'PlaylistTrack',
		joinColumn: 'PlaylistId',
		inverseJoinColumn: 'TrackId',
	})
	tracks = new Collection<Track>(this);
}
