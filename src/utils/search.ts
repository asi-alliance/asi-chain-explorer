import { gql } from '@apollo/client';
import { decimalText } from './amounts';
import { getBlockPath } from './blockPath';
import { heightInput } from './blockHeight';

export type SearchType = 'all' | 'blocks' | 'transfers' | 'deployments';
export type SearchOrder = 'asc' | 'desc' | 'match';
export type SearchMatchStage = 'exact' | 'prefix' | 'substring';
export type SearchStream = Exclude<SearchType, 'all'>;
export interface SearchFilters {
  minAmount?: string;
  maxAmount?: string;
}
export const SEARCH_PAGE_SIZE = 20;
export const SEARCH_BATCH_SIZE = 200;
const streamId = { blocks: 'block_hash', transfers: 'id', deployments: 'deploy_id' } as const;
const streamType = { blocks: 'block', transfers: 'transfer', deployments: 'deployment' } as const;
export interface SearchCursor { timestamp: string; id: string; type: SearchResult['type'] }
export type SearchCheckpoints = Map<number, SearchCursor | undefined>;
export interface SearchResultData {
  id?: string | number;
  block_hash?: string;
  block_number?: string | number;
  deploy_id?: string;
  timestamp?: string | number;
  [key: string]: unknown;
}

export interface SearchIndexData {
  blocks?: SearchResultData[];
  transfers?: SearchResultData[];
  deployments?: SearchResultData[];
}

export interface SearchResult {
  type: 'block' | 'transfer' | 'deployment';
  id: string;
  title: string;
  description: string;
  path: string;
  timestamp: number;
  data: SearchResultData;
}

export const SEARCH_INDEX = gql`
  query SearchIndex($blocks: blocks_bool_exp!, $transfers: transfers_bool_exp!,
    $deployments: deployments_bool_exp!, $limit: Int!, $offset: Int!, $order: order_by!) {
    blocks(where: $blocks, limit: $limit, offset: $offset, order_by: [{timestamp: $order}, {block_hash: asc}]) {
      block_hash block_number timestamp proposer
    }
    transfers(where: $transfers, limit: $limit, offset: $offset, order_by: [{timestamp: $order}, {id: asc}]) {
      id deploy_id block_hash block_number timestamp from_address to_address
      amount_dust amount_asi token_decimals status
    }
    deployments(where: $deployments, limit: $limit, offset: $offset, order_by: [{timestamp: $order}, {deploy_id: asc}]) {
      deploy_id block_hash block_number timestamp deployer deployer_address errored deployment_type
    }
  }
`;

/** A numeric query is a height, not a text fragment; this cannot match an indexed hash, address or ID. */
export const HEIGHT_ONLY_PATTERN = '%zzzzzzzzzzzz%';

/** Escape LIKE metacharacters so a user's % and _ are matched literally. */
export function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

export function searchPattern(query: string): string {
  return `%${escapeLikePattern(query.trim())}%`;
}

export function textPatternFor(query: string): string {
  return heightInput(query) === null ? searchPattern(query) : HEIGHT_ONLY_PATTERN;
}

export function searchVariables(query: string, limit: number, order: 'asc' | 'desc', type: SearchType,
  offset = 0, cursor?: SearchCursor, filters: SearchFilters = {}) {
  const value = query.trim();
  const exactHeight = heightInput(value);
  const pattern = textPatternFor(value);
  const disabled = { _or: [] };
  const height = exactHeight === null ? [] : [{ block_number: { _eq: exactHeight } }];
  const afterCursor = (stream: SearchStream, filter: object) => {
    if (!cursor || type !== stream) return filter;
    // A saved page boundary is a global (timestamp, type, id) cursor. Include
    // equal timestamps only for types/IDs that follow it in the merged order.
    const sameTime = streamType[stream] > cursor.type ? [{ timestamp: { _eq: cursor.timestamp } }]
      : streamType[stream] === cursor.type ? [{ timestamp: { _eq: cursor.timestamp }, [streamId[stream]]: { _gt: cursor.id } }] : [];
    return { _and: [filter, { _or: [
      { timestamp: { [order === 'desc' ? '_lt' : '_gt']: cursor.timestamp } }, ...sameTime,
    ] }] };
  };
  const amountFilters = [
    filters.minAmount ? { amount_asi: { _gte: filters.minAmount } } : null,
    filters.maxAmount ? { amount_asi: { _lte: filters.maxAmount } } : null,
  ].filter(Boolean) as object[];
  const transferText = value && (type === 'all' || type === 'transfers') ? { _or: [
    { deploy_id: { _ilike: pattern } }, { from_address: { _like: pattern } },
    { to_address: { _like: pattern } }, ...height
  ] } : null;
  const transferFilter = type === 'all' || type === 'transfers'
    ? amountFilters.length
      ? { _and: [...(transferText ? [transferText] : []), ...amountFilters] }
      : transferText ?? disabled
    : disabled;
  return {
    limit, offset, order,
    blocks: afterCursor('blocks', value && (type === 'all' || type === 'blocks') ? { _or: [
      ...height, { block_hash: { _ilike: pattern } }, { proposer: { _ilike: pattern } }
    ] } : disabled),
    transfers: afterCursor('transfers', transferFilter),
    deployments: afterCursor('deployments', value && (type === 'all' || type === 'deployments') ? { _or: [
      { deploy_id: { _ilike: pattern } }, { deployer: { _ilike: pattern } },
      { deployer_address: { _like: pattern } }, ...height
    ] } : disabled),
  };
}

/**
 * Variables for one Best-match stage. Exact matches are fetched first, then
 * prefixes and finally substrings, so an older exact ID is not hidden by newer
 * substring matches. Each stage is bounded by the caller's remaining row count.
 */
export function searchMatchVariables(query: string, limit: number, order: 'asc' | 'desc',
  stream: SearchStream, stage: SearchMatchStage, filters: SearchFilters = {}) {
  const value = query.trim();
  const exactHeight = heightInput(value);
  const disabled = { _or: [] };
  const pattern = stage === 'exact'
    ? value
    : stage === 'prefix'
      ? `${escapeLikePattern(value)}%`
      : `%${escapeLikePattern(value)}%`;
  const operator = stage === 'exact' ? '_eq' : stage === 'prefix' ? '_like' : '_ilike';
  const fields = (names: string[]) => names.map(name => ({ [name]: { [operator]: pattern } }));
  const exactHeightFilter = { _or: [{ block_number: { _eq: exactHeight } }] };
  const textOrHeight = (names: string[]) => {
    if (exactHeight !== null) return stage === 'exact' ? exactHeightFilter : disabled;
    if (!value) return disabled;
    return { _or: fields(names) };
  };
  const amountFilters = [
    filters.minAmount ? { amount_asi: { _gte: filters.minAmount } } : null,
    filters.maxAmount ? { amount_asi: { _lte: filters.maxAmount } } : null,
  ].filter(Boolean) as object[];
  const transferText = stream === 'transfers' ? textOrHeight([
    'deploy_id', 'from_address', 'to_address',
  ]) : disabled;
  const transferFilter = amountFilters.length && stream === 'transfers'
    ? { _and: [...(transferText === disabled ? [] : [transferText]), ...amountFilters] }
    : transferText;
  const textStageInactive = stage !== 'exact' && (!value || exactHeight !== null);

  return {
    limit,
    offset: 0,
    order,
    blocks: stream === 'blocks'
      ? textOrHeight(['block_hash', 'proposer'])
      : disabled,
    transfers: textStageInactive ? disabled : transferFilter,
    deployments: stream === 'deployments'
      ? textOrHeight(['deploy_id', 'deployer', 'deployer_address'])
      : disabled,
  };
}

/** Shorten a long protocol identifier for a one-line result row. */
function shortIdentifier(value: unknown, head = 10, tail = 8): string {
  const text = String(value ?? '');
  return text.length <= head + tail + 1 ? text : `${text.slice(0, head)}…${text.slice(-tail)}`;
}

export function searchResults(data: SearchIndexData | undefined, order: 'asc' | 'desc'): SearchResult[] {
  const results: SearchResult[] = [
    ...(data?.blocks || []).map(b => ({
      type: 'block' as const, id: `block:${b.block_hash}`, title: `Block #${b.block_number}`,
      description: shortIdentifier(b.block_hash, 12, 8), path: getBlockPath(b.block_hash, b.block_number), timestamp: Number(b.timestamp), data: b
    })),
    ...(data?.transfers || []).map(t => ({
      type: 'transfer' as const, id: `transfer:${t.id}`, title: `${decimalText(t.amount_asi)} ASI Transfer`,
      description: `${shortIdentifier(t.from_address)} → ${shortIdentifier(t.to_address)} (${t.status})`,
      path: `/transaction/${encodeURIComponent(String(t.deploy_id ?? ''))}`, timestamp: Number(t.timestamp), data: t
    })),
    ...(data?.deployments || []).map(d => ({
      type: 'deployment' as const, id: `deployment:${d.deploy_id}`, title: `Transaction ${shortIdentifier(d.deploy_id, 12, 8)}`,
      description: `From ${shortIdentifier(d.deployer_address || d.deployer)}${d.errored ? ' (failed)' : ''}`,
      path: `/transaction/${encodeURIComponent(String(d.deploy_id ?? ''))}`, timestamp: Number(d.timestamp), data: d
    }))
  ];
  return results.sort((a, b) => compareSearchResults(a, b, order));
}

function compareSearchResults(a: SearchResult, b: SearchResult, order: 'asc' | 'desc') {
  const aTransferId = a.data.id === undefined || a.data.id === null ? null : String(a.data.id);
  const bTransferId = b.data.id === undefined || b.data.id === null ? null : String(b.data.id);
  return (order === 'desc' ? b.timestamp - a.timestamp : a.timestamp - b.timestamp)
    || (a.type !== b.type ? (a.type < b.type ? -1 : 1) : a.type === 'transfer'
      ? (aTransferId === null || bTransferId === null ? 0
        : BigInt(aTransferId) < BigInt(bTransferId) ? -1 : BigInt(aTransferId) > BigInt(bTransferId) ? 1 : 0)
      : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export interface SearchPage {
  rows: SearchResult[];
  hasMore: boolean;
}

function matchRank(result: SearchResult, query: string): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return 2;
  const values = result.type === 'block'
    ? [result.data.block_hash, result.data.block_number]
    : result.type === 'transfer'
      ? [result.data.deploy_id, result.data.id, result.data.from_address, result.data.to_address]
      : [result.data.deploy_id, result.data.deployer, result.data.deployer_address];
  const normalized = values.map((value) => String(value ?? '').toLowerCase());
  if (normalized.some((value) => value === needle)) return 0;
  if (normalized.some((value) => value.startsWith(needle))) return 1;
  return 2;
}

function rankedResults(rows: SearchResult[], query: string): SearchResult[] {
  return [...rows].sort((left, right) =>
    matchRank(left, query) - matchRank(right, query)
    || right.timestamp - left.timestamp
    || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
}

export async function loadSearchPage(
  fetchStream: (stream: SearchStream, offset: number, limit: number, cursor?: SearchCursor,
    stage?: SearchMatchStage) => Promise<SearchResult[]>,
  page: number, order: SearchOrder, type: SearchType, signal: AbortSignal,
  checkpoints: SearchCheckpoints = new Map(), query = '',
): Promise<SearchPage> {
  if (order === 'match') {
    const streams: SearchStream[] = type === 'all' ? ['blocks', 'transfers', 'deployments'] : [type];
    const rows: SearchResult[] = [];
    for (const stream of streams) {
      const collected: SearchResult[] = [];
      const seen = new Set<string>();
      for (const stage of ['exact', 'prefix', 'substring'] as const) {
        const remaining = SEARCH_PAGE_SIZE - collected.length;
        if (remaining <= 0) break;
        const batch = await fetchStream(stream, 0, remaining, undefined, stage);
        for (const row of batch) {
          if (seen.has(row.id)) continue;
          seen.add(row.id);
          collected.push(row);
        }
      }
      rows.push(...collected);
    }
    if (signal.aborted) throw new DOMException('Search cancelled', 'AbortError');
    return { rows: rankedResults(rows, query).slice(0, SEARCH_PAGE_SIZE), hasMore: false };
  }
  const offset = (page - 1) * SEARCH_PAGE_SIZE;
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(offset + SEARCH_PAGE_SIZE)) {
    throw new Error('Search page is out of range');
  }
  const fetch = async (stream: SearchStream, start: number, limit: number, cursor?: SearchCursor) => {
    if (signal.aborted) throw new DOMException('Search cancelled', 'AbortError');
    // Hasura's offset is a GraphQL Int; do not send an overflowing variable.
    if (start > 2147483647) throw new Error('Search offset is out of range');
    return cursor ? fetchStream(stream, start, limit, cursor) : fetchStream(stream, start, limit);
  };
  if (type !== 'all') {
    const rows = await fetch(type, offset, SEARCH_PAGE_SIZE + 1);
    return { rows: rows.slice(0, SEARCH_PAGE_SIZE), hasMore: rows.length > SEARCH_PAGE_SIZE };
  }

  // Resume a recent page boundary when navigating. A fresh deep link still
  // scans bounded batches, but keyset continuation avoids repeated OFFSET
  // scans and does not duplicate/skip rows when earlier history changes.
  const startPage = Math.max(1, ...Array.from(checkpoints.keys()).filter(saved => saved <= page));
  let boundary = checkpoints.get(startPage);
  const streams = (['blocks', 'transfers', 'deployments'] as SearchStream[]).map(stream => ({
    stream, rows: [] as SearchResult[], index: 0, cursor: boundary, done: false,
  }));
  const rows: SearchResult[] = [];
  for (let position = (startPage - 1) * SEARCH_PAGE_SIZE; position <= offset + SEARCH_PAGE_SIZE; position++) {
    if (signal.aborted) throw new DOMException('Search cancelled', 'AbortError');
    if (position % SEARCH_PAGE_SIZE === 0) {
      const nextPage = position / SEARCH_PAGE_SIZE + 1;
      checkpoints.delete(nextPage);
      checkpoints.set(nextPage, boundary);
      // Cursor metadata is bounded too; a missing older checkpoint can be rebuilt.
      if (checkpoints.size > 32) checkpoints.delete(checkpoints.keys().next().value!);
    }
    await Promise.all(streams.filter(stream => stream.index === stream.rows.length && !stream.done)
      .map(async stream => {
        stream.rows = await fetch(stream.stream, 0, SEARCH_BATCH_SIZE, stream.cursor);
        stream.index = 0;
        stream.done = stream.rows.length < SEARCH_BATCH_SIZE;
      }));
    if (signal.aborted) throw new DOMException('Search cancelled', 'AbortError');
    const available = streams.filter(stream => stream.index < stream.rows.length);
    available.sort((a, b) => compareSearchResults(a.rows[a.index], b.rows[b.index], order));
    if (!available.length) break;
    const first = available[0];
    const result = first.rows[first.index++];
    boundary = { timestamp: String(result.data.timestamp), id: String(result.data[streamId[first.stream]]), type: result.type };
    first.cursor = boundary;
    if (position >= offset) rows.push(result);
    if (rows.length > SEARCH_PAGE_SIZE) return { rows: rows.slice(0, SEARCH_PAGE_SIZE), hasMore: true };
  }
  return { rows, hasMore: false };
}
