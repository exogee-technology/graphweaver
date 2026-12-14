import { Collection, Ref } from '@mikro-orm/core';
import { Entity, ManyToOne, OneToMany, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { Artist } from './artist';
import { Track } from './track';

@Entity({ tableName: 'Album' })
export class Album {
	@PrimaryKey({ fieldName: 'AlbumId', type: 'integer' })
	albumId!: number;

	@Property({ fieldName: 'Title', type: 'string', length: 160 })
	title!: string;

	@ManyToOne({ entity: () => Artist, ref: true, fieldName: 'ArtistId', index: 'IFK_AlbumArtistId' })
	artist!: Ref<Artist>;

	@OneToMany({ entity: () => Track, mappedBy: 'album' })
	tracks = new Collection<Track>(this);
}
