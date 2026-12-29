import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import {
  GET_BLOCK_DETAILS,
  GET_BLOCK_DEPLOYMENTS,
  GET_BLOCKS_AT_HEIGHT,
  GET_HEIGHT_COUNTS,
  GET_HEIGHT_DEPLOYMENTS,
  GET_LATEST_HEIGHT,
  GET_BLOCK_SIZE,
} from '../graphql/queries';
import { Block, Deployment } from '../types';
import { heightInput } from '../utils/blockHeight';
import { formatLocalDate } from '../utils/blockDisplay';
import { toMillis } from '../utils/time';
import HeightOverview from '../components/block/HeightOverview';
import HashBlockView from '../components/block/HashBlockView';
import '../styles/height.css';

function HeightSkeleton() {
  return (
    <div className="height-skeleton" role="status" aria-label="Loading block details">
      <div className="page-actions">
        <span className="skeleton skeleton--button" aria-hidden="true" />
      </div>
      <div className="height-nav" aria-hidden="true">
        <span className="skeleton skeleton--nav" />
        <span className="skeleton skeleton--nav" />
      </div>
      <div className="summary-grid" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="asi-card glass" key={index}>
            <span className="skeleton skeleton--row" style={{ width: '42%' }} />
            <span className="skeleton skeleton--stat" />
          </div>
        ))}
      </div>
      <section className="asi-card" aria-hidden="true">
        <span className="skeleton skeleton--title" />
        {Array.from({ length: 8 }, (_, index) => (
          <span
            className="skeleton skeleton--row"
            key={index}
            style={{ marginTop: '0.8rem', width: `${88 - index * 4}%` }}
          />
        ))}
      </section>
    </div>
  );
}

const BlockDetailPage: React.FC = () => {
  const { blockHash, blockNumber, height } = useParams<{
    blockHash?: string;
    blockNumber?: string;
    height?: string;
  }>();
  const routeHeight = height ?? blockNumber;

  const [searchParams, setSearchParams] = useSearchParams();
  const [deploymentOffset, setDeploymentOffset] = useState(0);
  const [heightDeployments, setHeightDeployments] = useState<Deployment[]>([]);
  const requestedDeploymentOffset = useRef(0);
  const [blockDeploymentOffset, setBlockDeploymentOffset] = useState(0);
  const [blockDeployments, setBlockDeployments] = useState<Deployment[]>([]);
  const requestedBlockDeploymentOffset = useRef(0);
  const statusFilter =
    searchParams.get('status') === 'finalized'
      ? 'finalized'
      : searchParams.get('status') === 'unfinalized'
        ? 'unfinalized'
        : 'all';
  const setStatusFilter = (value: 'all' | 'finalized' | 'unfinalized') => {
    const next = new URLSearchParams(searchParams);
    if (value === 'all') next.delete('status');
    else next.set('status', value);
    setSearchParams(next);
  };
  const heightFilter = {
    block_number: { _eq: routeHeight },
    ...(statusFilter === 'finalized'
      ? { finalization_status: { _eq: 'finalized' } }
      : statusFilter === 'unfinalized'
        ? { finalization_status: { _neq: 'finalized' } }
        : {}),
  };

  const hashResult = useQuery(GET_BLOCK_DETAILS, {
    variables: { blockHash: blockHash || '' },
    skip: !blockHash,
  });
  const heightResult = useQuery(GET_BLOCKS_AT_HEIGHT, {
    variables: { filter: heightFilter, limit: 100, offset: 0 },
    skip: !routeHeight,
  });
  const latestHeightResult = useQuery<{ blocks: Array<{ block_number: string }> }>(
    GET_LATEST_HEIGHT,
  );
  const hashBlockNumber = (hashResult.data?.blocks || [])[0]?.block_number;
  const countHeight = routeHeight || (hashBlockNumber !== undefined ? String(hashBlockNumber) : '');
  const deploymentFilter = {
    block_number: { _eq: countHeight },
    ...(statusFilter === 'finalized'
      ? { block: { finalization_status: { _eq: 'finalized' } } }
      : statusFilter === 'unfinalized'
        ? { block: { finalization_status: { _neq: 'finalized' } } }
        : {}),
  };
  const heightCountsResult = useQuery<{
    height_total?: { aggregate?: { count?: number } };
    height_finalized?: { aggregate?: { count?: number } };
    deployment_total?: { aggregate?: { count?: number } };
  }>(GET_HEIGHT_COUNTS, {
    variables: { blockNumber: countHeight || '0', deploymentWhere: deploymentFilter },
    skip: !countHeight,
    errorPolicy: 'ignore',
  });
  const heightDeploymentsResult = useQuery<{ deployments: Deployment[] }>(GET_HEIGHT_DEPLOYMENTS, {
    variables: { where: deploymentFilter, limit: 50, offset: deploymentOffset },
    skip: !routeHeight || Boolean(blockHash),
  });

  useEffect(() => {
    const page = heightDeploymentsResult.data?.deployments;
    if (!page) return;
    setHeightDeployments((previous) => {
      if (requestedDeploymentOffset.current === 0) return page;
      const seen = new Set(previous.map((deployment) => deployment.deploy_id));
      return [...previous, ...page.filter((deployment) => !seen.has(deployment.deploy_id))];
    });
  }, [heightDeploymentsResult.data]);

  useEffect(() => {
    requestedDeploymentOffset.current = 0;
    setDeploymentOffset(0);
    setHeightDeployments([]);
  }, [countHeight, statusFilter]);

  const activeResult = blockHash ? hashResult : heightResult;
  const { data, loading, error } = activeResult;
  const activeBlockForSize = (data?.blocks || [])[0] as Block | undefined;
  const { data: blockSizeData } = useQuery<{
    blocks: Array<{ block_hash: string; block_size?: number | string | null }>;
  }>(GET_BLOCK_SIZE, {
    variables: { blockHash: activeBlockForSize?.block_hash || '' },
    skip: !blockHash || !activeBlockForSize?.block_hash,
    errorPolicy: 'ignore',
    fetchPolicy: 'cache-first',
  });
  const hashSiblingsResult = useQuery<{ blocks: Block[] }>(GET_BLOCKS_AT_HEIGHT, {
    variables: {
      filter: { block_number: { _eq: String(hashBlockNumber ?? '') } },
      limit: 100,
      offset: 0,
    },
    skip: !blockHash || hashBlockNumber === undefined,
  });
  const blockDeploymentsResult = useQuery<{
    deployments: Deployment[];
    deployments_aggregate?: { aggregate?: { count?: number } };
  }>(GET_BLOCK_DEPLOYMENTS, {
    variables: { blockHash: blockHash || '', limit: 50, offset: blockDeploymentOffset },
    skip: !blockHash,
  });

  useEffect(() => {
    const page = blockDeploymentsResult.data?.deployments;
    if (!page) return;
    setBlockDeployments((previous) => {
      if (requestedBlockDeploymentOffset.current === 0) return page;
      const seen = new Set(previous.map((deployment) => deployment.deploy_id));
      return [...previous, ...page.filter((deployment) => !seen.has(deployment.deploy_id))];
    });
  }, [blockDeploymentsResult.data]);

  useEffect(() => {
    requestedBlockDeploymentOffset.current = 0;
    setBlockDeploymentOffset(0);
    setBlockDeployments([]);
  }, [blockHash]);

  if (loading && !data) {
    return <HeightSkeleton />;
  }

  if (error && !data) {
    return (
      <section className="asi-card height-error" role="alert">
        <h1>Block details unavailable</h1>
        <p>The explorer could not load this block or height.</p>
        <p className="height-error__detail">{error.message}</p>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void activeResult.refetch()}
          >
            <RefreshCw size={14} aria-hidden="true" /> Retry
          </button>
          <Link to="/" className="btn btn-secondary">
            ← Back to home
          </Link>
        </div>
      </section>
    );
  }

  const matchingBlocks = (data?.blocks || []) as Block[];
  const heightData = heightCountsResult.data;
  const heightTotal = heightData?.height_total?.aggregate?.count ?? matchingBlocks.length;
  const finalizedTotal =
    heightData?.height_finalized?.aggregate?.count ??
    matchingBlocks.filter((sibling) => sibling.finalization_status === 'finalized').length;
  const isHeightView = Boolean(routeHeight) && !blockHash;
  const hasHeight = isHeightView && heightTotal > 0;
  const block = matchingBlocks[0];
  const requestedBlock = blockHash || routeHeight;

  if (!block && !hasHeight) {
    return (
      <div className="status-message error">
        <strong>Block Not Found:</strong> Block {requestedBlock} was not found on the network.
      </div>
    );
  }

  const loadedDeploymentCount = blockHash
    ? blockDeployments.length
    : (block?.deployments?.length ?? 0);
  const deploymentCount =
    blockDeploymentsResult.data?.deployments_aggregate?.aggregate?.count ??
    block?.deployment_count ??
    loadedDeploymentCount;
  const hashBlock = block ? { ...block, deployments: blockDeployments } : block;
  const blockSize = blockSizeData?.blocks?.[0]?.block_size ?? block?.block_size;

  const staleNotice = error ? (
    <div className="data-state data-state--warning" role="status">
      <AlertTriangle size={16} aria-hidden="true" />
      <span>Block details could not be refreshed; showing the last loaded data.</span>
      <button
        type="button"
        className="btn btn-secondary data-state__retry"
        onClick={() => void activeResult.refetch()}
      >
        <RefreshCw size={14} aria-hidden="true" /> Retry
      </button>
    </div>
  ) : null;

  const siblingCount = heightTotal;
  const siblingCountLabel = siblingCount.toLocaleString('en-US');
  const siblingNoun = siblingCount === 1 ? 'sibling block' : 'sibling blocks';
  const currentHeight = heightInput(routeHeight || String(block?.block_number ?? ''));
  const latestHeight = heightInput(latestHeightResult.data?.blocks?.[0]?.block_number || '');
  const previousHeight =
    currentHeight !== null && BigInt(currentHeight) > 0n
      ? (BigInt(currentHeight) - 1n).toString()
      : null;
  const nextHeight =
    currentHeight !== null && latestHeight !== null && BigInt(currentHeight) < BigInt(latestHeight)
      ? (BigInt(currentHeight) + 1n).toString()
      : null;

  if (isHeightView) {
    const timestamps = matchingBlocks
      .map((sibling) => toMillis(sibling.timestamp))
      .filter((timestamp) => Number.isFinite(timestamp) && timestamp > 0);
    const earliestTimestamp = timestamps.length ? Math.min(...timestamps) : null;
    const latestTimestamp = timestamps.length ? Math.max(...timestamps) : null;
    const formatClock = (timestamp: number) =>
      new Date(timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    const earliestText = earliestTimestamp === null ? null : formatClock(earliestTimestamp);
    const latestText = latestTimestamp === null ? null : formatClock(latestTimestamp);
    const timeRange =
      earliestText === null || latestText === null
        ? 'N/A'
        : earliestText === latestText
          ? earliestText
          : `${earliestText} – ${latestText}`;
    const timeRangeTitle =
      earliestTimestamp === null || latestTimestamp === null
        ? undefined
        : earliestTimestamp === latestTimestamp
          ? formatLocalDate(latestTimestamp)
          : `${formatLocalDate(earliestTimestamp)} – ${formatLocalDate(latestTimestamp)}`;

    const hasExactHeightTotal =
      heightCountsResult.data?.height_total?.aggregate?.count !== undefined;
    const filteredTotal =
      statusFilter === 'finalized'
        ? finalizedTotal
        : statusFilter === 'unfinalized'
          ? Math.max(heightTotal - finalizedTotal, 0)
          : heightTotal;
    const siblingTotal = hasExactHeightTotal ? filteredTotal : matchingBlocks.length;
    const hasMoreSiblings = hasExactHeightTotal
      ? matchingBlocks.length < siblingTotal
      : matchingBlocks.length >= 100;
    const deploymentTotal =
      heightCountsResult.data?.deployment_total?.aggregate?.count ?? heightDeployments.length;
    const hasMoreDeployments = heightDeployments.length < deploymentTotal;

    const loadMoreSiblings = () => {
      const existing = new Set(matchingBlocks.map((sibling) => sibling.block_hash));
      void heightResult.fetchMore({
        variables: { offset: matchingBlocks.length, limit: 100 },
        updateQuery: (previous, { fetchMoreResult }) => {
          if (!fetchMoreResult) return previous;
          return {
            ...fetchMoreResult,
            blocks: [
              ...previous.blocks,
              ...fetchMoreResult.blocks.filter(
                (sibling: Block) => !existing.has(sibling.block_hash),
              ),
            ],
          };
        },
      });
    };

    const loadMoreDeployments = () => {
      if (heightDeploymentsResult.loading || heightDeployments.length >= deploymentTotal) return;
      requestedDeploymentOffset.current = heightDeployments.length;
      setDeploymentOffset(heightDeployments.length);
    };

    return (
      <>
        {staleNotice}
        <HeightOverview
          routeHeight={String(routeHeight)}
          siblingCount={siblingCount}
          siblingCountLabel={siblingCountLabel}
          siblingNoun={siblingNoun}
          finalizedTotal={finalizedTotal}
          heightTotal={heightTotal}
          timeRange={timeRange}
          timeRangeTitle={timeRangeTitle}
          matchingBlocks={matchingBlocks}
          siblingTotal={siblingTotal}
          statusFilter={statusFilter}
          hasMoreSiblings={hasMoreSiblings}
          onLoadMoreSiblings={loadMoreSiblings}
          onStatusFilter={setStatusFilter}
          previousHeight={previousHeight}
          nextHeight={nextHeight}
          latestHeight={latestHeight}
          heightDeployments={heightDeployments}
          deploymentTotal={deploymentTotal}
          deploymentsLoading={heightDeploymentsResult.loading}
          deploymentsError={Boolean(heightDeploymentsResult.error)}
          hasMoreDeployments={hasMoreDeployments}
          onLoadMoreDeployments={loadMoreDeployments}
        />
      </>
    );
  }

  if (!block || !hashBlock) {
    return (
      <div className="status-message error">
        <strong>Block Not Found:</strong> Block {requestedBlock} was not found on the network.
      </div>
    );
  }

  const hashSiblings = hashSiblingsResult.data?.blocks?.length
    ? hashSiblingsResult.data.blocks
    : [block];
  const hasMoreHashSiblings = hashSiblings.length < siblingCount;
  const hasMoreBlockDeployments = loadedDeploymentCount < deploymentCount;

  const loadMoreHashSiblings = () => {
    const existing = new Set(hashSiblings.map((sibling) => sibling.block_hash));
    void hashSiblingsResult.fetchMore({
      variables: { offset: hashSiblings.length, limit: 100 },
      updateQuery: (previous, { fetchMoreResult }) => {
        if (!fetchMoreResult) return previous;
        return {
          ...fetchMoreResult,
          blocks: [
            ...previous.blocks,
            ...fetchMoreResult.blocks.filter((sibling: Block) => !existing.has(sibling.block_hash)),
          ],
        };
      },
    });
  };

  const loadMoreBlockDeployments = () => {
    if (blockDeploymentsResult.loading || loadedDeploymentCount >= deploymentCount) return;
    requestedBlockDeploymentOffset.current = loadedDeploymentCount;
    setBlockDeploymentOffset(loadedDeploymentCount);
  };

  return (
    <>
      {staleNotice}
      <HashBlockView
        block={hashBlock}
        siblingCount={siblingCount}
        deploymentCount={deploymentCount}
        loadedDeploymentCount={loadedDeploymentCount}
        deploymentsLoading={blockDeploymentsResult.loading}
        deploymentsError={Boolean(blockDeploymentsResult.error)}
        hasMoreDeployments={hasMoreBlockDeployments}
        onLoadMoreDeployments={loadMoreBlockDeployments}
        blockSize={blockSize}
        siblings={hashSiblings}
        hasMoreSiblings={hasMoreHashSiblings}
        onLoadMoreSiblings={loadMoreHashSiblings}
        previousHeight={previousHeight}
        nextHeight={nextHeight}
        latestHeight={latestHeight}
      />
    </>
  );
};

export default BlockDetailPage;
