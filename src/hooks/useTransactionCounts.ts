import { useQuery } from '@apollo/client';
import { GET_TRANSACTION_COUNT_SNAPSHOT, GET_TRANSACTION_COUNTS } from '../graphql/transactions';
import { readTransactionCounts, TransactionCounts } from '../utils/counts';

type SnapshotResult = { indexer_state: { value: string }[] };
type Aggregate = { aggregate: { count: number } };
type AggregateResult = {
  deployments_aggregate: Aggregate;
  contract_deployments: Aggregate;
  other_deployments: Aggregate;
  transfers_aggregate: Aggregate;
};

interface Page {
  category: keyof TransactionCounts;
  offset: number;
  size: number;
  rows: number | undefined;
}

export function useTransactionCounts(active: boolean, searching: boolean, page: Page) {
  const probe = useQuery<SnapshotResult>(GET_TRANSACTION_COUNT_SNAPSHOT, {
    skip: searching,
    fetchPolicy: 'no-cache',
    pollInterval: active && !searching ? 60_000 : 0,
    notifyOnNetworkStatusChange: true,
  });
  const snapshot = searching || probe.error
    ? null
    : readTransactionCounts(probe.data?.indexer_state?.[0]?.value);

  // The list requests one extra row. Recount if a newer page would be
  // unreachable or if a repair removed rows since the last snapshot.
  const remaining = snapshot ? snapshot[page.category] - page.offset : 0;
  const matchesPage = snapshot && (page.offset === 0 || remaining > 0) &&
    (page.rows === undefined || page.rows === Math.min(page.size + 1, remaining));
  const waiting = probe.loading && !probe.data && !probe.error;
  const fallback = !searching && !waiting && !matchesPage;
  const live = useQuery<AggregateResult>(GET_TRANSACTION_COUNTS, {
    skip: !fallback,
    fetchPolicy: 'network-only',
    pollInterval: active && fallback ? 300_000 : 0,
  });

  const data = fallback ? live.data : undefined;
  const counts = matchesPage ? snapshot : data && {
    deployments: data.deployments_aggregate.aggregate.count,
    contracts: data.contract_deployments.aggregate.count,
    other: data.other_deployments.aggregate.count,
    transfers: data.transfers_aggregate.aggregate.count,
  };
  return {
    counts,
    asOf: matchesPage ? snapshot.as_of_ms : undefined,
    error: fallback ? live.error : undefined,
    refetch: live.refetch,
  };
}
