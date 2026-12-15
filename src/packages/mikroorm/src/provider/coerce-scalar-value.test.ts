import { describe, expect, test } from 'vitest';

import { coerceScalarValue } from './coerce-scalar-value.js';

const number = { runtimeType: 'number' } as const;
const date = { runtimeType: 'Date' } as const;
const boolean = { runtimeType: 'boolean' } as const;
const string = { runtimeType: 'string' } as const;

describe('coerceScalarValue', () => {
	test('converts a string that is exactly a number for a number property', () => {
		expect(coerceScalarValue(number, '2')).toBe(2);
		expect(coerceScalarValue(number, '-1.5')).toBe(-1.5);
	});

	test('leaves strings that are not exactly a number alone', () => {
		expect(coerceScalarValue(number, 'abc')).toBe('abc');
		expect(coerceScalarValue(number, '1e3')).toBe('1e3');
		expect(coerceScalarValue(number, ' 2')).toBe(' 2');
		expect(coerceScalarValue(number, '')).toBe('');
	});

	test('converts date strings and timestamps for a Date property', () => {
		expect(coerceScalarValue(date, '2024-01-02T03:04:05.000Z')).toEqual(
			new Date('2024-01-02T03:04:05.000Z')
		);
		expect(coerceScalarValue(date, 1704164645000)).toEqual(new Date(1704164645000));
		expect(coerceScalarValue(date, '1704164645000')).toEqual(new Date(1704164645000));
	});

	test('leaves invalid dates alone', () => {
		expect(coerceScalarValue(date, 'not a date')).toBe('not a date');
	});

	test('converts 0 and 1 for a boolean property', () => {
		expect(coerceScalarValue(boolean, 1)).toBe(true);
		expect(coerceScalarValue(boolean, 0)).toBe(false);
		expect(coerceScalarValue(boolean, 2)).toBe(2);
		expect(coerceScalarValue(boolean, 'true')).toBe('true');
	});

	test('passes through null, undefined and other property types', () => {
		expect(coerceScalarValue(number, null)).toBeNull();
		expect(coerceScalarValue(number, undefined)).toBeUndefined();
		expect(coerceScalarValue(string, 2)).toBe(2);
	});
});
