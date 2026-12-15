import { BackendProvider } from '../types.js';

export const withTransaction = async <G>(
	provider: BackendProvider<unknown>,
	callback: () => Promise<G>
) => {
	return provider.withTransaction ? provider.withTransaction<G>(callback) : callback();
};
