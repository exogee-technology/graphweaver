import { graphweaverMetadata } from '../metadata.js';

export enum LinkPurpose {
	SECURITY = 'SECURITY',
	EXECUTION = 'EXECUTION',
}

export const addEnums = () => {
	graphweaverMetadata.collectEnumInformation({
		name: 'link__Purpose',
		target: LinkPurpose,
	});
};
