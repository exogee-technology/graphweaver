import { BooleanCell } from './boolean.js';
import { JsonCell } from './json.js';
import { MediaCell } from './media.js';
import { NanoDurationCell } from './nano-duration.js';
import { NanoTimestampCell } from './nano-timestamp.js';

export const cells = {
	JSON: JsonCell,
	Boolean: BooleanCell,
	NanoDuration: NanoDurationCell,
	NanoTimestamp: NanoTimestampCell,
	GraphweaverMedia: MediaCell,
};
