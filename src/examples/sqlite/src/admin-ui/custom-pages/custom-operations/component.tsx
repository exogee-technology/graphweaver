import { useState } from 'react';
import { Alert, Button, Group, NumberInput, Select, Table } from '@mantine/core';
import { DefaultLayout } from '@exogee/graphweaver-admin-ui-components';
import {
	SetAlbumPriceMutation,
	TopSellingTracksDocument,
	TopSellingTracksQuery,
	useSetAlbumPriceMutation,
	useTopSellingTracksQuery,
} from './graphql.generated';
import styles from './styles.module.css';

type TrackRow =
	| NonNullable<TopSellingTracksQuery['topSellingTracks']>[number]
	| NonNullable<SetAlbumPriceMutation['setAlbumPrice']>[number];

// Prices are decimals, which come back as strings so they don't lose precision.
const formatPrice = (price?: string | null) => (price ? Number(price).toFixed(2) : '');

const TrackTable = ({ tracks }: { tracks: TrackRow[] }) => (
	<Table striped>
		<Table.Thead>
			<Table.Tr>
				<Table.Th>Track</Table.Th>
				<Table.Th>Album</Table.Th>
				<Table.Th>Artist</Table.Th>
				<Table.Th>Price</Table.Th>
			</Table.Tr>
		</Table.Thead>
		<Table.Tbody>
			{tracks.map((track) => (
				<Table.Tr key={track?.trackId}>
					<Table.Td>{track?.name}</Table.Td>
					<Table.Td>{track?.album?.title}</Table.Td>
					<Table.Td>{track?.album?.artist?.name}</Table.Td>
					<Table.Td>{formatPrice(track?.unitPrice)}</Table.Td>
				</Table.Tr>
			))}
		</Table.Tbody>
	</Table>
);

const TopSellingTracks = () => {
	const { data, loading, error } = useTopSellingTracksQuery({ variables: { limit: 10 } });

	if (loading) return <p>Loading...</p>;
	if (error) return <Alert color="red">{error.message}</Alert>;

	return <TrackTable tracks={data?.topSellingTracks ?? []} />;
};

const SetAlbumPrice = () => {
	// The albums of the best sellers make a handy list to pick from.
	const { data } = useTopSellingTracksQuery({ variables: { limit: 10 } });
	const albums = new Map(
		(data?.topSellingTracks ?? []).flatMap((track) =>
			track?.album ? [[track.album.albumId, track.album.title ?? track.album.albumId]] : []
		)
	);

	const [albumId, setAlbumId] = useState<string | null>(null);
	// NumberInput gives back a string for values it can't hold as a number without losing how
	// they're written, like 1.50, so parse it rather than trusting its type.
	const [unitPrice, setUnitPrice] = useState<number | string>(0.99);
	const price = typeof unitPrice === 'number' ? unitPrice : Number.parseFloat(unitPrice);
	const canSubmit = Boolean(albumId) && Number.isFinite(price);

	const [setAlbumPrice, { data: result, loading, error }] = useSetAlbumPriceMutation({
		// The prices on the best sellers table may have changed, so fetch it again.
		refetchQueries: [TopSellingTracksDocument],
	});

	const submit = () => {
		if (!albumId || !canSubmit) return;
		// Failures are shown from the hook's error state below, so there's nothing more to do here.
		setAlbumPrice({ variables: { albumId, unitPrice: price } }).catch(() => undefined);
	};

	return (
		<>
			<Group align="flex-end">
				<Select
					label="Album"
					placeholder="Choose an album"
					w={360}
					data={[...albums].map(([value, label]) => ({ value, label }))}
					value={albumId}
					onChange={setAlbumId}
				/>
				<NumberInput
					label="Price"
					min={0}
					step={0.1}
					decimalScale={2}
					fixedDecimalScale
					value={unitPrice}
					onChange={setUnitPrice}
				/>
				<Button onClick={submit} loading={loading} disabled={!canSubmit}>
					Set price
				</Button>
			</Group>

			{error && (
				<Alert color="red" className={styles.result}>
					{error.message}
				</Alert>
			)}
			{result?.setAlbumPrice && (
				<div className={styles.result}>
					<TrackTable tracks={result.setAlbumPrice} />
				</div>
			)}
		</>
	);
};

export const CustomOperations = () => (
	<DefaultLayout>
		<div className={styles.container}>
			<h1>Custom operations</h1>
			<p>
				This page uses a custom query and a custom mutation, defined in{' '}
				<code>src/backend/custom-operations</code>. Their resolvers return MikroORM entities, and
				Graphweaver resolves the album and artist on each track using the Album and Artist entities,
				just as it would for a built-in query.
			</p>

			<h2>Top selling tracks</h2>
			<p>
				The <code>topSellingTracks</code> query sorts tracks by how many copies have sold, which the
				built-in <code>tracks</code> query can't do.
			</p>
			<TopSellingTracks />

			<h2>Set an album&apos;s price</h2>
			<p>
				The <code>setAlbumPrice</code> mutation changes the price of every track on an album in one
				go, and returns the tracks it changed.
			</p>
			<SetAlbumPrice />
		</div>
	</DefaultLayout>
);
