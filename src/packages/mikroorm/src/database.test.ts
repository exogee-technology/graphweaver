import type { AbstractSqlConnection, SqlEntityManager } from '@mikro-orm/sql';
import { describe, expectTypeOf, test } from 'vitest';

import type { Database } from './database.js';

class Album {
	id!: string;
	title!: string;
}

// These are checked by `pnpm build:types`, which compiles the tests along with the source.
describe('Database types', () => {
	// The drivers are optional peers. If `em` mentions one that an app doesn't have, the type depends
	// on whatever TypeScript finds in its place, such as a hoisted copy of an older major version.
	// The signatures then differ between drivers, and none of the methods on `em` can be called.
	test('em and rawConnection do not depend on any particular driver', () => {
		expectTypeOf<Database['em']>().toEqualTypeOf<SqlEntityManager>();
		expectTypeOf<Database['rawConnection']>().toEqualTypeOf<AbstractSqlConnection>();
	});

	test('em methods can be called without casting', () => {
		const useEntityManager = async ({ em }: Database) => {
			const album = await em.findOneOrFail(Album, { id: '1' });
			await em.persist(album).flush();
			return {
				album,
				rows: await em.execute<{ id: string }[]>('select 1'),
				query: em.createQueryBuilder(Album).where({ title: 'x' }),
			};
		};

		type Result = Awaited<ReturnType<typeof useEntityManager>>;
		expectTypeOf<Result['album']['title']>().toEqualTypeOf<string>();
		expectTypeOf<Result['rows']>().toEqualTypeOf<{ id: string }[]>();
	});
});
