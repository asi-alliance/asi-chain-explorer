import { useApolloClient } from '@apollo/client';
import { useEffect, useRef, useState } from 'react';
import { SEARCH_INDEX } from '../graphql/search';
import { loadSearchPage, SearchCheckpoints, SearchFilters, SearchMatchStage, SearchOrder, SearchPage, searchMatchVariables, searchResults, SearchType, searchVariables } from '../utils/search';

interface SearchState extends SearchPage {
  key: string;
  loading: boolean;
  error: Error | null;
}

export function useSearchResults(query: string, page: number, order: SearchOrder, type: SearchType,
  filters: SearchFilters = {}) {
  const client = useApolloClient();
  const minAmount = filters.minAmount ?? '';
  const maxAmount = filters.maxAmount ?? '';
  const hasAmountFilter = type === 'transfers' && (!!minAmount || !!maxAmount);
  const active = !!query || hasAmountFilter;
  const checkpointState = useRef<{ client: typeof client; key: string; pages: SearchCheckpoints } | null>(null);
  const key = JSON.stringify([query, page, order, type, minAmount, maxAmount]);
  const [state, setState] = useState<SearchState>({ key: '', rows: [], hasMore: false, loading: false, error: null });
  useEffect(() => {
    const searchKey = JSON.stringify([query, order, type, minAmount, maxAmount]);
    if (checkpointState.current?.client !== client || checkpointState.current.key !== searchKey) {
      checkpointState.current = { client, key: searchKey, pages: new Map() };
    }
    const checkpoints = checkpointState.current.pages;
    const controller = new AbortController();
    setState({ key, rows: [], hasMore: false, loading: active, error: null });
    if (active) {
      void loadSearchPage(async (stream, offset, limit, cursor, stage: SearchMatchStage | undefined) => {
        const { data } = await client.query({
          query: SEARCH_INDEX,
          variables: stage
            ? searchMatchVariables(query, limit, 'desc', stream, stage, { minAmount, maxAmount })
            : searchVariables(query, limit, order === 'match' ? 'desc' : order, stream, offset, cursor, { minAmount, maxAmount }),
          fetchPolicy: 'no-cache',
          // Reject HTTP-200 GraphQL errors instead of paging an empty or partial stream.
          errorPolicy: 'none',
          context: { fetchOptions: { signal: controller.signal }, queryDeduplication: false },
        });
        return searchResults(data, order === 'match' ? 'desc' : order);
      }, page, order, type, controller.signal, checkpoints, query).then(result => {
        if (!controller.signal.aborted) setState({ key, ...result, loading: false, error: null });
      }).catch(error => {
        if (!controller.signal.aborted) {
          controller.abort();
          setState({ key, rows: [], hasMore: false, loading: false,
            error: error instanceof Error ? error : new Error('Search request failed') });
        }
      });
    }
    return () => controller.abort();
  }, [active, client, key, query, page, order, type, minAmount, maxAmount]);
  // Never render rows or navigation from an earlier URL while its effect cleans up.
  return state.key === key ? state : { rows: [], hasMore: false, loading: active, error: null };
}

