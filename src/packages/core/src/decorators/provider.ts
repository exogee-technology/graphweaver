import { graphweaverMetadata } from '../metadata.js';
import { BackendProvider } from '../types.js';

export function Provider<G = unknown, D = unknown>(provider: BackendProvider<D>) {
	return (target: { new (...args: any[]): G }) => {
		graphweaverMetadata.collectProviderInformationForEntity({
			provider,
			target,
		});

		return target;
	};
}
