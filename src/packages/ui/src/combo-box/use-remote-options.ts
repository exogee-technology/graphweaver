import { useCallback, useEffect, useRef, useState } from 'react';

import type { ComboBoxOption, LoadOptions } from './types.js';

interface RemoteOptionsState<V> {
	options: ComboBoxOption<V>[];
	page: number;
	hasMore: boolean;
	error?: unknown;
}

const initialState: RemoteOptionsState<never> = { options: [], page: 0, hasMore: true };

/**
 * Pages through `loadOptions` for the current search term. Only one request is in flight at a
 * time: a new search aborts the previous request, and an empty page means there is no more data.
 */
export const useRemoteOptions = <V>(
	loadOptions: LoadOptions<V> | undefined,
	search: string,
	enabled: boolean
) => {
	const [state, setState] = useState<RemoteOptionsState<V>>(initialState);
	const [loading, setLoading] = useState(false);
	const requestRef = useRef<AbortController | null>(null);

	// Consumers commonly pass an inline function, so read it through a ref rather than refetching on every render.
	const loadOptionsRef = useRef(loadOptions);
	useEffect(() => {
		loadOptionsRef.current = loadOptions;
	}, [loadOptions]);

	const fetchPage = useCallback(
		async (page: number) => {
			const load = loadOptionsRef.current;
			if (!load) return;

			requestRef.current?.abort();
			const controller = new AbortController();
			requestRef.current = controller;
			setLoading(true);

			try {
				const results = await load({ page, search, signal: controller.signal });
				if (controller.signal.aborted) return;

				setState((previous) => {
					const existing = page === 1 ? [] : previous.options;
					const seen = new Set(existing.map((option) => String(option.value)));
					return {
						options: [...existing, ...results.filter((option) => !seen.has(String(option.value)))],
						page,
						hasMore: results.length > 0,
					};
				});
			} catch (error) {
				if (controller.signal.aborted) return;
				setState((previous) => ({ ...previous, hasMore: false, error }));
			} finally {
				if (requestRef.current === controller) setLoading(false);
			}
		},
		[search]
	);

	useEffect(() => {
		if (!enabled || !loadOptionsRef.current) return;
		setState(initialState);
		void fetchPage(1);
	}, [enabled, fetchPage]);

	useEffect(() => () => requestRef.current?.abort(), []);

	const loadMore = useCallback(() => {
		if (!loading && state.hasMore && state.page > 0) void fetchPage(state.page + 1);
	}, [fetchPage, loading, state.hasMore, state.page]);

	return { ...state, loading, loadMore };
};
