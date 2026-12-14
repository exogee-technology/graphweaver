import { describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { BaseDataProvider, Entity, Field, ID, TraceData } from '@exogee/graphweaver';

/** Keeps the traces it is given. */
class TraceProvider extends BaseDataProvider<unknown> {
	traces: TraceData[] = [];

	async createTraces(traces: Partial<unknown>[]) {
		this.traces.push(...(traces as TraceData[]));
		return traces;
	}
}

class ThingProvider extends BaseDataProvider<{ id: string; name: string }> {
	async find() {
		return [{ id: '1', name: 'Thing' }];
	}
}

@Entity('Thing', { provider: new ThingProvider('things') })
export class Thing {
	@Field(() => ID)
	id!: string;

	@Field(() => String)
	name!: string;
}

const traceProvider = new TraceProvider('traces');

const graphweaver = new Graphweaver({ openTelemetry: { traceProvider } });

describe('Tracing', () => {
	test('exports the spans of a request to the trace provider', async () => {
		const response = await graphweaver.executeOperation({
			query: gql`
				query {
					things {
						id
					}
				}
			`,
		});
		assert(response.body.kind === 'single');
		assert.strictEqual(response.body.singleResult.errors, undefined);

		// Spans are exported as they end, which can be just after the response is sent.
		for (let wait = 0; wait < 50 && traceProvider.traces.length === 0; wait++) {
			await new Promise((resolve) => setTimeout(resolve, 20));
		}

		assert(traceProvider.traces.length > 0, 'No spans were exported');
		for (const trace of traceProvider.traces) {
			assert.match(trace.traceId, /^[0-9a-f]{32}$/);
			assert.strictEqual(typeof trace.name, 'string');
			assert(['number', 'bigint'].includes(typeof trace.duration));
		}
	});
});
