import { gql } from '@exogee/graphweaver-admin-ui-components';

// topSellingTracks and setAlbumPrice are custom operations, defined in
// src/backend/custom-operations. Because this page uses them, `graphweaver build` adds them to
// the trusted documents for the Admin UI.
export const topSellingTracks = gql`
	query topSellingTracks($limit: Float) {
		topSellingTracks(limit: $limit) {
			trackId
			name
			unitPrice
			album {
				albumId
				title
				artist {
					artistId
					name
				}
			}
			genre {
				genreId
				name
			}
		}
	}
`;

export const setAlbumPrice = gql`
	mutation setAlbumPrice($albumId: ID!, $unitPrice: Float!) {
		setAlbumPrice(albumId: $albumId, unitPrice: $unitPrice) {
			trackId
			name
			unitPrice
			album {
				albumId
				title
				artist {
					artistId
					name
				}
			}
		}
	}
`;
