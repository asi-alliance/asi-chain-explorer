import { useCallback, useEffect, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client';
import { useLocation } from 'react-router-dom';
import { QUICK_SEARCH } from '../graphql/search';
import { isVaultAddress } from '../utils/addressPath';
import { HEIGHT_ONLY_PATTERN, searchPattern } from '../utils/search';
import {
  buildResults,
  isAbortError,
  searchHeight,
  type QuickResult,
  type QuickSearchData,
} from '../utils/quickSearch';

const DEBOUNCE_MS = 300;
const MIN_TEXT_LENGTH = 2;

export function useQuickSearch() {
  const client = useApolloClient();
  const location = useLocation();
  const requestRef = useRef<AbortController | null>(null);
  const lastPathnameRef = useRef(location.pathname);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<QuickResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const trimmed = query.trim();
  const wallet = isVaultAddress(trimmed);
  const exactHeight = searchHeight(trimmed);
  const tooShort =
    trimmed.length > 0 &&
    trimmed.length < MIN_TEXT_LENGTH &&
    exactHeight === null &&
    !/^\d+$/.test(trimmed);

  const runSearch = useCallback(
    async (value: string) => {
      requestRef.current?.abort();
      const controller = new AbortController();
      requestRef.current = controller;
      setLoading(true);
      setError(null);

      try {
        const height = searchHeight(value);
        const { data } = await client.query<QuickSearchData>({
          query: QUICK_SEARCH,
          variables: {
            pattern: height === null ? searchPattern(value) : HEIGHT_ONLY_PATTERN,
            height: height ?? '-1',
            sig: value.trim(),
          },
          fetchPolicy: 'no-cache',
          errorPolicy: 'none',
          context: {
            fetchOptions: { signal: controller.signal },
            queryDeduplication: false,
          },
        });
        if (!controller.signal.aborted) {
          setResults(buildResults(data, value));
        }
      } catch (caught) {
        if (!controller.signal.aborted && !isAbortError(caught)) {
          console.error('Search error:', caught);
          setResults([]);
          setError(caught instanceof Error ? caught : new Error('Search failed'));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [client],
  );

  const reset = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    setQuery('');
    setResults([]);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    setError(null);

    if (!trimmed) {
      setResults([]);
      setLoading(false);
      return;
    }

    if (tooShort || wallet) {
      setResults([]);
      setLoading(false);
      return;
    }

    setResults([]);
    setLoading(true);
    const timer = window.setTimeout(() => {
      void runSearch(trimmed);
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      requestRef.current?.abort();
    };
  }, [runSearch, tooShort, trimmed, wallet]);

  useEffect(() => {
    if (lastPathnameRef.current === location.pathname) return;
    lastPathnameRef.current = location.pathname;
    reset();
  }, [location.pathname, reset]);

  return {
    query,
    setQuery,
    trimmed,
    wallet,
    tooShort,
    results,
    loading,
    error,
    runSearch,
    reset,
  };
}
