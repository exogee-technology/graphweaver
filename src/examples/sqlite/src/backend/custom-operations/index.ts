// Custom queries and mutations sit alongside the queries and mutations Graphweaver generates for
// each entity. Use them for anything the generated API can't express, like sorting by an
// aggregate or changing many rows in one go.
//
// Things to know when writing your own:
//
// - Access control: Graphweaver doesn't run access control lists or hooks for custom
//   operations themselves. If an operation needs permission checks, do them in the resolver. Any
//   relationships the client selects on the result are resolved by Graphweaver as normal, so
//   access control and hooks do run for those.
//
// - Returning entities: when an operation's type is an entity, the resolver can return entities
//   straight from MikroORM, or anything else the entity's provider returns. Graphweaver converts
//   them, so relationship fields on the result resolve the same way they do on built-in queries.
//
// - Replacing the generated API: to expose an entity only through your own operations, pass
//   `apiOptions: { excludeFromBuiltInOperations: true }` to its @Entity decorator. Use
//   `excludeFromBuiltInWriteOperations` instead to keep the generated queries but not the
//   mutations.
import { graphweaverMetadata, ID, ResolverOptions } from '@exogee/graphweaver';
import { ConnectionManager } from '@exogee/graphweaver-mikroorm';

import { connection } from '../database';
import { Track as OrmTrack } from '../entities';
import { Track } from '../schema/track';

const entityManager = () => {
	const database = ConnectionManager.database(connection.connectionManagerId);
	if (!database) throw new Error('Database connection not found.');

	// A fork gives each operation its own identity map, so entities don't leak between requests.
	return database.em.fork();
};

graphweaverMetadata.addQuery({
	name: 'topSellingTracks',
	description: 'The tracks that have sold the most copies, best sellers first.',
	getType: () => [Track],
	args: {
		limit: { type: () => Number, nullable: true, defaultValue: 10 },
	},
	resolver: async ({ args: { limit } }: ResolverOptions<{ limit: number }>) => {
		const em = entityManager();

		const sales = await em.execute<{ trackId: number }[]>(
			`SELECT TrackId AS trackId, SUM(Quantity) AS sold
			FROM InvoiceLine
			GROUP BY TrackId
			ORDER BY sold DESC, TrackId
			LIMIT ?`,
			[Math.min(Math.max(Math.trunc(limit), 1), 100)]
		);

		const trackIds = sales.map(({ trackId }) => trackId);
		const tracks = await em.find(OrmTrack, { trackId: { $in: trackIds } });

		// These are MikroORM entities, returned as they are. Graphweaver resolves anything the client
		// selects on them, like `album { artist { name } }`, using the Album and Artist entities.
		return trackIds.flatMap((trackId) => tracks.find((track) => track.trackId === trackId) ?? []);
	},
});

graphweaverMetadata.addMutation({
	name: 'setAlbumPrice',
	description: 'Sets the price of every track on an album, and returns the tracks.',
	getType: () => [Track],
	// Arguments written as { type } are required unless marked nullable. The shorthand form,
	// `albumId: () => ID`, makes an optional argument.
	args: {
		albumId: { type: () => ID },
		unitPrice: { type: () => Number },
	},
	resolver: async ({
		args: { albumId, unitPrice },
	}: ResolverOptions<{ albumId: string; unitPrice: number }>) => {
		// This example has no authentication. In a project that does, this is where to check that
		// the user is allowed to change prices, because Graphweaver won't check it for you.
		if (!Number.isFinite(unitPrice) || unitPrice < 0) {
			throw new Error('The price must be zero or more.');
		}

		const em = entityManager();
		const tracks = await em.find(
			OrmTrack,
			{ album: { albumId: Number(albumId) } },
			{ orderBy: { trackId: 'asc' } }
		);

		for (const track of tracks) track.unitPrice = unitPrice.toFixed(2);
		await em.flush();

		return tracks;
	},
});
