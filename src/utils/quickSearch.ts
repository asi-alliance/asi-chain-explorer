import { compactDecimal, decimalText } from './amounts';
import { heightInput } from './blockHeight';
import { getBlockPath } from './blockPath';
import { CURRENT_TOKEN } from './constants';
import { formatRelativeTime, toMillis } from './time';

export const VISIBLE_PER_GROUP = 2;
export const SEARCH_PLACEHOLDER = 'Search: height, block hash, deploy id, address…';

export interface QuickBlock {
  block_number: string;
  block_hash: string;
  proposer: string;
  timestamp: string | number;
  finalization_status?: string | null;
}

export interface QuickTransfer {
  id: string;
  deploy_id: string;
  block_number: string;
  timestamp: string | number;
  from_address: string;
  to_address: string;
  amount_asi: string | number;
  status?: string | null;
}

export interface QuickDeployment {
  deploy_id: string;
  block_number: string;
  timestamp: string | number;
  deployer: string;
  deployer_address?: string | null;
  errored?: boolean | null;
  deployment_type?: string | null;
}

export interface QuickPendingDeploy {
  sig: string;
  deployer_address: string;
  timestamp: string | number;
  is_rejected: boolean;
  phlo_limit?: string | number | null;
  phlo_price?: string | number | null;
  expiration_timestamp?: string | number | null;
  included_deployment?: { deploy_id: string } | null;
}

export interface QuickSearchData {
  blocks?: QuickBlock[];
  transfers?: QuickTransfer[];
  deployments?: QuickDeployment[];
  pending_deploys?: QuickPendingDeploy[];
  height_blocks?: { aggregate?: { count?: number } };
}

export type ResultType = 'height' | 'pending' | 'block' | 'transaction' | 'transfer';

export interface QuickResult {
  key: string;
  type: ResultType;
  path: string;
  title: string;
  meta: string;
  timestamp: number;
  status?: string;
  genesis?: boolean;
  tooltip?: string;
  rank: number;
}

export interface ResultGroup {
  key: string;
  label: string;
  items: QuickResult[];
  truncated: boolean;
  total: number;
  searchType?: 'blocks' | 'deployments' | 'transfers';
}

export const shortId = (value: string, head = 8, tail = 4): string => {
  if (!value) return '';
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
};

export const formatHeight = (value: string | number): string =>
  String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export const searchHeight = (value: string): string | null =>
  heightInput(value.replace(/[\s,#]/g, ''));

const timestampOf = (value: string | number): number => {
  const timestamp = toMillis(value);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
};

export const relativeTime = (timestamp: number): string => {
  if (!timestamp) return '';
  return formatRelativeTime(timestamp);
};

const formatAmount = (value: string | number): string => {
  try {
    return compactDecimal(decimalText(value), 8);
  } catch {
    return String(value);
  }
};

export const isAbortError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'name' in error &&
  (error as { name?: string }).name === 'AbortError';

const statusLabel = (status: string): string =>
  ({
    unverified: 'Unverified',
    failed: 'Failed',
    pending: 'Pending',
    rejected: 'Rejected',
    finalized: 'Confirmed',
    unfinalized: 'Unfinalized',
  })[status] ?? status;

const deployTypeLabel = (value?: string | null): string => {
  if (!value) return 'Transaction';
  if (value === 'asi_transfer' || value === 'ASI Transfer') return 'ASI transfer';
  if (value === 'smart_contract') return 'Contract';
  return value.replace(/_/g, ' ');
};

const blockStatusLabel = (block: QuickBlock): string => {
  if (String(block.block_number) === '0') return 'Genesis';
  if (!block.finalization_status || block.finalization_status === 'finalized') return 'Confirmed';
  return 'Unfinalized';
};

export const optionId = (result: QuickResult): string =>
  `asi-search-option-${result.key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

const rankOf = (values: string[], needle: string): number => {
  if (!needle) return 2;
  const normalized = values.map((value) => String(value ?? '').toLowerCase());
  if (normalized.some((value) => value === needle)) return 0;
  if (normalized.some((value) => value.startsWith(needle))) return 1;
  return 2;
};

const byRankThenTime = (left: QuickResult, right: QuickResult) =>
  left.rank - right.rank || right.timestamp - left.timestamp;

export function buildResults(data: QuickSearchData | undefined, query: string): QuickResult[] {
  const needle = query.trim().toLowerCase();
  const transfers = data?.transfers ?? [];
  const deployments = data?.deployments ?? [];
  const deploymentIds = new Set(deployments.map((deployment) => deployment.deploy_id));

  // A numeric query is a height, not a block identifier: one height can hold
  // several DAG siblings, so send the user to the height page first.
  const exactHeight = searchHeight(query.trim());
  const loadedBlocks = data?.blocks?.length ?? 0;
  const heightTotal = data?.height_blocks?.aggregate?.count;
  const blockCount = heightTotal ?? loadedBlocks;
  const heightMeta =
    blockCount > 0
      ? `${blockCount} block${blockCount === 1 ? '' : 's'}`
      : 'View all blocks at this height';
  const heightResults: QuickResult[] =
    exactHeight === null
      ? []
      : [
          {
            key: `height:${exactHeight}`,
            type: 'height',
            path: `/height/${exactHeight}`,
            title: `Height ${formatHeight(exactHeight)} · ${heightMeta}`,
            meta: '',
            timestamp: 0,
            rank: 0,
          },
        ];

  const blocks: QuickResult[] = (data?.blocks ?? []).map((block) => ({
    key: `block:${block.block_hash}`,
    type: 'block',
    path: getBlockPath(block.block_hash, block.block_number),
    title: shortId(block.block_hash),
    meta: `#${formatHeight(block.block_number)} · ${blockStatusLabel(block)}`,
    timestamp: timestampOf(block.timestamp),
    genesis: String(block.block_number) === '0',
    tooltip: block.block_hash,
    rank: rankOf([String(block.block_number), block.block_hash, block.proposer], needle),
  }));

  const transactions: QuickResult[] = deployments.map((deployment) => {
    const typeLabel = deployTypeLabel(deployment.deployment_type);
    const status = deployment.errored ? 'Failed' : 'Confirmed';
    return {
      key: `transaction:${deployment.deploy_id}`,
      type: 'transaction',
      path: `/transaction/${encodeURIComponent(deployment.deploy_id)}`,
      title: shortId(deployment.deploy_id),
      meta: [typeLabel, status].filter(Boolean).join(' · '),
      timestamp: timestampOf(deployment.timestamp),
      status: deployment.errored ? 'failed' : undefined,
      genesis: String(deployment.block_number) === '0',
      tooltip: deployment.deploy_id,
      rank: rankOf(
        [
          String(deployment.block_number),
          deployment.deploy_id,
          deployment.deployer,
          deployment.deployer_address ?? '',
        ],
        needle,
      ),
    };
  });

  const transferResults: QuickResult[] = transfers
    .filter((transfer) => !deploymentIds.has(transfer.deploy_id))
    .map((transfer) => ({
      key: `transfer:${transfer.id}`,
      type: 'transfer',
      path: `/transaction/${encodeURIComponent(transfer.deploy_id)}`,
      title: `${formatAmount(transfer.amount_asi)} ${CURRENT_TOKEN}`,
      tooltip: `${decimalText(transfer.amount_asi)} ${CURRENT_TOKEN}`,
      meta: [
        `${shortId(transfer.from_address, 6, 4)} → ${shortId(transfer.to_address, 6, 4)}`,
        transfer.status && transfer.status !== 'success' ? statusLabel(transfer.status) : '',
      ]
        .filter(Boolean)
        .join(' · '),
      timestamp: timestampOf(transfer.timestamp),
      status: transfer.status && transfer.status !== 'success' ? transfer.status : undefined,
      genesis: String(transfer.block_number) === '0',
      rank: rankOf(
        [
          String(transfer.block_number),
          transfer.deploy_id,
          transfer.from_address,
          transfer.to_address,
        ],
        needle,
      ),
    }));

  const pending = data?.pending_deploys?.[0];
  const pendingIndexed =
    pending !== undefined &&
    (deploymentIds.has(pending.sig) ||
      transfers.some((transfer) => transfer.deploy_id === pending.sig) ||
      pending.included_deployment?.deploy_id !== undefined);
  const pendingResults: QuickResult[] =
    pending && !pendingIndexed
      ? [
          {
            key: `pending:${pending.sig}`,
            type: 'pending',
            path: `/transaction/${encodeURIComponent(pending.sig)}`,
            title: shortId(pending.sig),
            meta: pending.is_rejected ? 'Rejected; retrying' : 'Waiting in validator buffer',
            timestamp: timestampOf(pending.timestamp),
            status: pending.is_rejected ? 'rejected' : 'pending',
            tooltip: pending.sig,
            rank: 0,
          },
        ]
      : [];

  return [
    ...heightResults,
    ...pendingResults,
    ...blocks.sort(byRankThenTime),
    ...transactions.sort(byRankThenTime),
    ...transferResults.sort(byRankThenTime),
  ];
}

export function groupResults(results: QuickResult[]): ResultGroup[] {
  const heights = results.filter((result) => result.type === 'height');
  const pending = results.filter((result) => result.type === 'pending');
  const blocks = results.filter((result) => result.type === 'block');
  const transactions = results.filter((result) => result.type === 'transaction');
  const transfers = results.filter((result) => result.type === 'transfer');

  return [
    { key: 'height', label: 'Height', items: heights, truncated: false, total: heights.length },
    { key: 'pending', label: 'Pending', items: pending, truncated: false, total: pending.length },
    {
      key: 'blocks',
      label: 'Blocks',
      items: blocks.slice(0, VISIBLE_PER_GROUP),
      truncated: blocks.length > VISIBLE_PER_GROUP,
      total: blocks.length,
      searchType: 'blocks' as const,
    },
    {
      key: 'transactions',
      label: 'Transactions',
      items: transactions.slice(0, VISIBLE_PER_GROUP),
      truncated: transactions.length > VISIBLE_PER_GROUP,
      total: transactions.length,
      searchType: 'deployments' as const,
    },
    {
      key: 'transfers',
      label: 'Transfers',
      items: transfers.slice(0, VISIBLE_PER_GROUP),
      truncated: transfers.length > VISIBLE_PER_GROUP,
      total: transfers.length,
      searchType: 'transfers' as const,
    },
  ].filter((group) => group.items.length > 0);
}

export function searchPageUrl(query: string, searchType?: ResultGroup['searchType']): string {
  const trimmed = query.trim();
  if (!trimmed) return '/search';
  const params = new URLSearchParams({ q: trimmed });
  if (searchType) params.set('type', searchType);
  return `/search?${params.toString()}`;
}
