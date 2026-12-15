export * from './date-serializer.js';

export interface Serializer {
	fromCrm: (value: unknown) => any;
	toCrm: (value: unknown) => any;
}
