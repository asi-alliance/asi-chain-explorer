import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { AlertTriangle, ArrowRightLeft, ChevronRight, RefreshCw, Zap } from 'lucide-react';
import { GET_BLOCK_DETAILS, GET_BLOCKS_AT_HEIGHT, GET_HEIGHT_COUNTS, GET_HEIGHT_DEPLOYMENTS, GET_LATEST_HEIGHT, GET_BLOCK_SIZE } from '../graphql/queries';
import { Block, Deployment } from '../types';
import { formatRelativeTime } from '../utils/time';
import { CURRENT_TOKEN } from '../utils/constants';
import { heightInput } from '../utils/blockHeight';
import { decimalText, groupThousands } from '../utils/amounts';
import { getBlockPath } from '../utils/blockPath';
import CopyButton from '../components/CopyButton';
import ShareLinkButton from '../components/ShareLinkButton';
import WalletAddressLink from '../components/WalletAddressLink';
import BlockCrumbs from '../components/block/BlockCrumbs';
import BlockHeader from '../components/block/BlockHeader';
import HeightNav from '../components/block/HeightNav';
import DagNeighbourhood from '../components/block/DagNeighbourhood';
import BlockDeployPanel from '../components/block/BlockDeployPanel';
import BlockSidePanels from '../components/block/BlockSidePanels';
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
          <span className="skeleton skeleton--row" key={index} style={{ marginTop: '0.8rem', width: `${88 - index * 4}%` }} />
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
  const statusFilter = searchParams.get('status') === 'finalized'
    ? 'finalized'
    : searchParams.get('status') === 'unfinalized' ? 'unfinalized' : 'all';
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
  const latestHeightResult = useQuery<{ blocks: Array<{ block_number: string }> }>(GET_LATEST_HEIGHT);
  // The hash route has no height param, so take it from the loaded block to
  // count its DAG siblings as well.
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
    setHeightDeployments(previous => {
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
    skip: !activeBlockForSize?.block_hash,
    errorPolicy: 'ignore',
    fetchPolicy: 'cache-first',
  });
  const hashSiblingsResult = useQuery<{ blocks: Block[] }>(GET_BLOCKS_AT_HEIGHT, {
    variables: {
      filter: { block_number: { _eq: String(hashBlockNumber ?? '') } },
      limit: 20,
      offset: 0,
    },
    skip: !blockHash || hashBlockNumber === undefined,
  });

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
          <button type="button" className="btn btn-primary" onClick={() => void activeResult.refetch()}>
            <RefreshCw size={14} aria-hidden="true" /> Retry
          </button>
          <Link to="/" className="btn btn-secondary">← Back to home</Link>
        </div>
      </section>
    );
  }

  const matchingBlocks = (data?.blocks || []) as Block[];
  const heightData = heightCountsResult.data;
  const heightTotal = heightData?.height_total?.aggregate?.count ?? matchingBlocks.length;
  const finalizedTotal = heightData?.height_finalized?.aggregate?.count
    ?? matchingBlocks.filter((sibling) => sibling.finalization_status === 'finalized').length;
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

  const deploymentCount = block?.deployments?.length ?? block?.deployment_count ?? 0;
  const blockSize = blockSizeData?.blocks?.[0]?.block_size ?? block?.block_size;

  const staleNotice = error ? (
    <div className="data-state data-state--warning" role="status">
      <AlertTriangle size={16} aria-hidden="true" />
      <span>Block details could not be refreshed; showing the last loaded data.</span>
      <button type="button" className="btn btn-secondary data-state__retry" onClick={() => void activeResult.refetch()}>
        <RefreshCw size={14} aria-hidden="true" /> Retry
      </button>
    </div>
  ) : null;

  const formatTimestamp = (timestamp: string | number) => formatRelativeTime(timestamp);

  const formatDate = (timestamp: string | number) => {
    try {
      const ts = parseInt(timestamp.toString());
      const date = new Date(ts);
      if (isNaN(date.getTime())) return 'Invalid date';
      return date.toLocaleString();
    } catch (e) {
      return 'Invalid date';
    }
  };

  const truncateAddress = (address: string) => {
    if (!address || address.length < 32) return address;
    return `${address.slice(0, 20)}...${address.slice(-20)}`;
  };

  const finalizationLabel = (status?: string | null) =>
    status ? status.replace(/_/g, ' ') : 'Unknown';
  const finalizationClass = (status?: string | null) =>
    status === 'finalized' ? 'is-finalized' : status ? 'is-pending' : 'is-unknown';
  const siblingCount = heightTotal;
  const siblingCountLabel = siblingCount.toLocaleString('en-US');
  const siblingNoun = siblingCount === 1 ? 'sibling block' : 'sibling blocks';
  const showHeightOverview = isHeightView;
  const currentHeight = heightInput(routeHeight || String(block?.block_number ?? ''));
  const latestHeight = heightInput(latestHeightResult.data?.blocks?.[0]?.block_number || '');
  const previousHeight = currentHeight !== null && BigInt(currentHeight) > 0n
    ? (BigInt(currentHeight) - 1n).toString() : null;
  const nextHeight = currentHeight !== null && latestHeight !== null && BigInt(currentHeight) < BigInt(latestHeight)
    ? (BigInt(currentHeight) + 1n).toString() : null;
  const filteredSiblings = matchingBlocks;

  const heightNav = (
    <HeightNav previousHeight={previousHeight} nextHeight={nextHeight} latestHeight={latestHeight} />
  );

  if (showHeightOverview) {
    const timestamps = matchingBlocks
      .map((sibling) => Number(sibling.timestamp))
      .filter((timestamp) => Number.isFinite(timestamp) && timestamp > 0);
    const earliestTimestamp = timestamps.length ? Math.min(...timestamps) : null;
    const latestTimestamp = timestamps.length ? Math.max(...timestamps) : null;
    const formatClock = (timestamp: number) =>
      new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const earliestText = earliestTimestamp === null ? null : formatClock(earliestTimestamp);
    const latestText = latestTimestamp === null ? null : formatClock(latestTimestamp);
    const timeRange = earliestText === null || latestText === null
      ? 'N/A'
      : earliestText === latestText ? earliestText : `${earliestText} – ${latestText}`;
    const timeRangeTitle = earliestTimestamp === null || latestTimestamp === null
      ? undefined
      : earliestTimestamp === latestTimestamp
        ? formatDate(latestTimestamp)
        : `${formatDate(earliestTimestamp)} – ${formatDate(latestTimestamp)}`;

    const hasExactHeightTotal = heightCountsResult.data?.height_total?.aggregate?.count !== undefined;
    const filteredTotal = statusFilter === 'finalized'
      ? finalizedTotal
      : statusFilter === 'unfinalized'
        ? Math.max(heightTotal - finalizedTotal, 0)
        : heightTotal;
    const siblingTotal = hasExactHeightTotal ? filteredTotal : matchingBlocks.length;
    const hasMoreSiblings = hasExactHeightTotal
      ? matchingBlocks.length < siblingTotal
      : matchingBlocks.length >= 100;
    const deploymentTotal = heightCountsResult.data?.deployment_total?.aggregate?.count
      ?? heightDeployments.length;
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
              ...fetchMoreResult.blocks.filter((sibling: Block) => !existing.has(sibling.block_hash)),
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
        <nav className="page-actions">
          <Link to="/" className="btn btn-secondary">← Back to home</Link>
          <ShareLinkButton label="Copy link" text="Copy link" />
        </nav>
        {heightNav}

        <section className="asi-card height-overview">
          <header className="height-overview__head">
            <div>
              <p className="height-overview__eyebrow">Block height</p>
              <div className="height-overview__title-row">
                <h1 className="height-overview__title">#{routeHeight}</h1>
                <CopyButton
                  dataToCopy={String(routeHeight)}
                  label={`Copy height ${routeHeight}`}
                  iconSize={14}
                  toastMessage={`Copied height ${routeHeight}`}
                />
              </div>
            </div>
            <span
              className="height-overview__count"
              title="A DAG height can contain multiple sibling blocks"
            >
              {siblingCountLabel} {siblingNoun}
            </span>
          </header>

          <p className="height-overview__hint">
            A block height is not unique in the DAG. Select a block hash to open its details.
          </p>

          <div className="height-overview__stats">
            <div className="asi-card glass">
              <p className="text-muted">Height</p>
              <strong>#{routeHeight}</strong>
            </div>
            <div className="asi-card glass">
              <p className="text-muted">{siblingCount === 1 ? 'Sibling block' : 'Sibling blocks'}</p>
              <strong>{siblingCountLabel}</strong>
            </div>
            <div className="asi-card glass">
              <p className="text-muted">Finalized</p>
              <strong>{finalizedTotal} of {heightTotal}</strong>
            </div>
            <div className="asi-card glass">
              <p className="text-muted">Time range</p>
              <strong title={timeRangeTitle}>{timeRange}</strong>
            </div>
          </div>

          {matchingBlocks.length > 0 && (
            <p className="height-overview__limit">
              Showing {matchingBlocks.length.toLocaleString()} of {siblingTotal.toLocaleString()}{' '}
              {statusFilter === 'all' ? 'blocks' : `${statusFilter} blocks`} at this height.
            </p>
          )}
          {hasMoreSiblings && (
            <button
              type="button"
              className="btn btn-secondary height-overview__load-more"
              onClick={() => void loadMoreSiblings()}
            >
              Load more siblings
            </button>
          )}

          <div className="height-overview__legend">
            <span><i className="is-finalized" /> Finalized</span>
            <span><i className="is-pending" /> Unfinalized</span>
            <span><i className="is-unknown" /> Unknown</span>
            <div className="height-overview__filters" role="group" aria-label="Filter sibling blocks">
              {([
                ['all', 'All'],
                ['finalized', 'Finalized'],
                ['unfinalized', 'Unfinalized'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={statusFilter === value ? 'is-active' : ''}
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredSiblings.length === 0 ? (
            <p className="height-overview__empty">No {statusFilter} blocks at this height.</p>
          ) : (
            <ol className="height-overview__list">
              {filteredSiblings.map((sibling) => (
                <li key={sibling.block_hash} className="height-sibling-item">
                  <div className="height-sibling">
                    <Link
                      className="height-sibling__link"
                      to={getBlockPath(sibling.block_hash, sibling.block_number)}
                      aria-label={`Open block ${sibling.block_hash}`}
                    >
                      <span className="height-sibling__hash mono" title={sibling.block_hash}>
                        {sibling.block_hash}
                      </span>
                      <span className="height-sibling__meta">
                        Proposer <span className="mono">{truncateAddress(sibling.proposer)}</span>
                      </span>
                      <span className="height-sibling__links">
                        {sibling.parent_links?.length || 0} parents · {sibling.child_links?.length || 0} children
                      </span>
                      <span className="height-sibling__time" title={formatDate(sibling.timestamp)}>
                        {formatTimestamp(sibling.timestamp)}
                      </span>
                      <span className="height-sibling__deploys">
                        {sibling.deployments?.length ?? sibling.deployment_count ?? 0} deploys
                      </span>
                      <span className={`height-sibling__status ${finalizationClass(sibling.finalization_status)}`}>
                        {finalizationLabel(sibling.finalization_status)}
                      </span>
                      <ChevronRight size={18} aria-hidden="true" className="height-sibling__chevron" />
                    </Link>
                    <CopyButton
                      dataToCopy={sibling.block_hash}
                      label={`Copy block hash ${sibling.block_hash}`}
                      iconSize={14}
                      toastMessage="Block hash copied"
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}

          {filteredSiblings.length > 0 && (
            <div className="height-deployments">
              <div className="height-deployments__head">
                <h2>Transactions at this height</h2>
                {deploymentTotal > 0 && (
                  <span className="height-deployments__count">
                    {deploymentTotal} {deploymentTotal === 1 ? 'deployment' : 'deployments'}
                  </span>
                )}
              </div>
              {heightDeploymentsResult.loading && heightDeployments.length === 0 ? (
                <p className="height-deployments__empty text-muted">Loading transactions...</p>
              ) : heightDeploymentsResult.error && heightDeployments.length === 0 ? (
                <p className="height-deployments__empty text-muted">Transactions at this height are unavailable.</p>
              ) : heightDeployments.length === 0 ? (
                <p className="height-deployments__empty text-muted">
                  No deployments in the {statusFilter === 'all' ? 'blocks' : `${statusFilter} blocks`} at this height.
                </p>
              ) : (
                <>
                  <p className="height-deployments__hint text-muted">
                    Transactions can be recorded in any sibling block at this height.
                  </p>
                  <ul className="height-deployments__list">
                    {heightDeployments.map((deployment) => {
                      const transfer = deployment.transfers?.[0];
                      const blockHash = deployment.block_hash || '';
                      let amountText = `Transfer ${CURRENT_TOKEN}`;
                      if (transfer) {
                        try {
                          amountText = `${groupThousands(decimalText(transfer.amount_asi))} ${CURRENT_TOKEN}`;
                        } catch {
                          // Keep the generic label for an unparseable amount.
                        }
                      }
                      const typeLabel = transfer
                        ? 'Transfer'
                        : deployment.deployment_type === 'asi_transfer' ? 'ASI transfer' : 'Deployment';
                      return (
                        <li key={deployment.deploy_id} className="height-deployment">
                          <span className={`height-deployment__icon${transfer ? ' is-transfer' : ''}`} aria-hidden="true">
                            {transfer ? <ArrowRightLeft size={14} /> : <Zap size={14} />}
                          </span>
                          <div className="height-deployment__body">
                            <div className="height-deployment__title">
                              <Link to={`/transaction/${encodeURIComponent(deployment.deploy_id)}`}>
                                {transfer ? amountText : 'Deployment'}
                              </Link>
                              <span className="height-deployment__type">{typeLabel}</span>
                            </div>
                            <div className="height-deployment__meta">
                              <span className="mono" title={deployment.deployer}>
                                {deployment.deployer_address
                                  ? <WalletAddressLink address={deployment.deployer_address} short />
                                  : truncateAddress(deployment.deployer)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <Link
                                to={getBlockPath(blockHash, deployment.block_number)}
                                className="mono"
                                title={blockHash ? `Block ${blockHash}` : `Height ${deployment.block_number}`}
                              >
                                {blockHash ? `${blockHash.slice(0, 8)}…${blockHash.slice(-6)}` : `#${deployment.block_number}`}
                              </Link>
                              <span aria-hidden="true">·</span>
                              <span title={formatDate(deployment.timestamp)}>
                                {formatTimestamp(deployment.timestamp)}
                              </span>
                            </div>
                          </div>
                          <ChevronRight size={16} aria-hidden="true" className="height-deployment__chevron" />
                        </li>
                      );
                    })}
                  </ul>
                  <div className="height-deployments__footer">
                    <p className="height-deployments__hint text-muted">
                      Showing {heightDeployments.length} of {deploymentTotal} deployments.
                    </p>
                    {hasMoreDeployments && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => void loadMoreDeployments()}
                      >
                        Load more transactions
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </>
    );
  }

  if (!block) {
    return (
      <div className="status-message error">
        <strong>Block Not Found:</strong> Block {requestedBlock} was not found on the network.
      </div>
    );
  }

  const hashSiblings = hashSiblingsResult.data?.blocks?.length
    ? hashSiblingsResult.data.blocks
    : [block];

  return (
    <>
      {staleNotice}
      <nav className="page-actions">
        <ShareLinkButton label="Copy link" text="Copy link" />
      </nav>
      <BlockCrumbs height={block.block_number} blockHash={block.block_hash} />
      <BlockHeader
        blockHash={block.block_hash}
        height={block.block_number}
        status={block.finalization_status}
        siblingCount={siblingCount}
      />
      {heightNav}

      {blockHash && deploymentCount === 0 && heightTotal > 1 && (
        <div className="data-state data-state--warning" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            This block is one of {heightTotal} sibling blocks at height #{block.block_number} and contains no deployments.
            Transactions at this height can be recorded in any sibling block.{' '}
            <Link to={getBlockPath(null, block.block_number)}>View all blocks at this height</Link>.
          </span>
        </div>
      )}

      <DagNeighbourhood block={block} />

      <div className="block-page-layout">
        <BlockDeployPanel block={block} />
        <BlockSidePanels
          block={block}
          blockSize={blockSize}
          siblings={hashSiblings}
          siblingTotal={siblingCount}
        />
      </div>
    </>
  );
};

export default BlockDetailPage;
