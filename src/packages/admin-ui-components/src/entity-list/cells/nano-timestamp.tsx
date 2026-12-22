import { UnixNanoTimestamp } from '../../utils/index.js';

export const NanoTimestampCell = (value: any) => {
	const timestamp = UnixNanoTimestamp.fromString(value);
	return <span>{timestamp.toDate().toLocaleString()}</span>;
};
