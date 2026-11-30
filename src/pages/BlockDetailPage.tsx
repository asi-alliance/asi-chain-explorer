import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { AlertTriangle, ArrowRightLeft, ChevronRight, RefreshCw, Zap } from 'lucide-react';
import { GET_BLOCK_DETAILS, GET_BLOCKS_AT_HEIGHT, GET_HEIGHT_COUNTS, GET_HEIGHT_DEPLOYMENTS, GET_LATEST_HEIGHT, GET_BLOCK_SIZE } from '../graphql/queries';
import { Block, Deployment } from '../types';
import { formatRelativeTime } from '../utils/time';
import { CURRENT_TOKEN } from '../utils/constants';
import { getParentHashes } from '../utils/blockParent';
import { heightInput } from '../utils/blockHeight';
import { decimalText, formatRaw, groupThousands } from '../utils/amounts';
import { getBlockPath } from '../utils/blockPath';
import CopyButton from '../components/CopyButton';
import ShareLinkButton from '../components/ShareLinkButton';
import WalletAddressLink from '../components/WalletAddressLink';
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

const DEPLOYMENT_TYPE_LABELS: Record<string, string> = {
  asi_transfer: 'ASI Transfer',
  validator_operation: 'Validator Operation',
  registry_lookup: 'Registry Lookup',
  smart_contract: 'Contract Call',
  genesis_mint: 'Genesis Mint',
  genesis_bond: 'Genesis Bond',
};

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

  // Validator keys are 130 characters; a compact label keeps the summary card
  // inside its border. The full key stays in the title and aria-label.
  const shortenKey = (key: string) => {
    if (!key || key.length <= 20) return key;
    return `${key.slice(0, 8)}…${key.slice(-8)}`;
  };

  const formatBlockSize = (value: string | number | null | undefined) => {
    const size = Number(value);
    if (!Number.isFinite(size) || size < 0) return 'N/A';
    if (size < 1000) return `${size} B`;
    if (size < 1_000_000) return `${(size / 1000).toFixed(2)} KB`;
    return `${(size / 1_000_000).toFixed(2)} MB`;
  };

  const getTransactionType = (deploy: Deployment) => {
    if (deploy.deployment_type) {
      return DEPLOYMENT_TYPE_LABELS[deploy.deployment_type] || deploy.deployment_type;
    }
    
    if (deploy.term) {
      if (deploy.term.includes('ASIVault') && deploy.term.includes('transfer')) {
        return 'ASI Transfer';
      } else if (deploy.term.includes('validator') || deploy.term.includes('bond')) {
        return 'Validator Operation';
      } else if (deploy.term.includes('ch_')) {
        return 'Channel Operation';
      }
    }
    
    return 'Contract Deployment';
  };

  // Try to extract transfer details from Rholang term
  const extractTransferDetails = (term: string) => {
    const cleanTerm = term.replace(/\\n/g, ' ');
    const matchPattern = /match\s*\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*(\d+)n?\s*\)/;
    const match = cleanTerm.match(matchPattern);
    
    if (match) {
      return {
        from: match[1],
        to: match[2],
        amount: formatRaw(match[3], block?.token_decimals)
      };
    }
    return null;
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
    <div className="height-nav">
      {previousHeight === null ? (
        <span className="height-nav__disabled">← Previous height</span>
      ) : (
        <Link className="btn btn-secondary" to={`/height/${previousHeight}`}>← Height #{previousHeight}</Link>
      )}
      {latestHeight !== null && (
        <Link className="height-nav__latest" to={`/height/${latestHeight}`}>Latest #{latestHeight}</Link>
      )}
      {nextHeight === null ? (
        <span className="height-nav__disabled">Next height →</span>
      ) : (
        <Link className="btn btn-secondary" to={`/height/${nextHeight}`}>Height #{nextHeight} →</Link>
      )}
    </div>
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

  return (
    <>
      {staleNotice}
      {/* Navigation */}
      <nav className="page-actions">
        <Link to="/" className="btn btn-secondary">← Back to home</Link>
        <ShareLinkButton label="Copy link" text="Copy link" />
      </nav>
      {heightNav}

      {/* Block Summary Cards */}
      <div className="summary-grid mb-3">
        <div className="asi-card glass">
          <p className="text-muted" style={{ marginBottom: '0.5rem' }}>Height</p>
          <div className="detail-copy-row">
            <h3 className="text-success" style={{ margin: 0 }}>
              <Link to={getBlockPath(null, block.block_number)}>
                {block.block_number.toLocaleString()}
              </Link>
            </h3>
            <CopyButton dataToCopy={String(block.block_number)} label="Copy height" iconSize={13} />
          </div>
        </div>
        <div className="asi-card glass block-proposer-card">
          <p className="text-muted" style={{ marginBottom: '0.5rem' }}>Proposer</p>
          <h3>
            <Link
              className="mono block-proposer-link"
              to="/validators"
              title={block.proposer}
              aria-label={`View validators for proposer ${block.proposer}`}
            >
              {shortenKey(block.proposer)}
            </Link>
          </h3>
        </div>
        <div className="asi-card glass">
          <p className="text-muted" style={{ marginBottom: '0.5rem' }}>Time</p>
          <h3 style={{ margin: 0 }}>
            {formatTimestamp(block.timestamp)}
          </h3>
        </div>
        <div className="asi-card glass">
          <p className="text-muted" style={{ marginBottom: '0.5rem' }}>Status</p>
          <h3
            className={block.finalization_status === 'finalized' || !block.finalization_status ? 'text-success' : 'text-warning'}
            style={{ margin: 0 }}
          >
            {block.finalization_status ? `✓ ${finalizationLabel(block.finalization_status)}` : '✓ Confirmed'}
          </h3>
        </div>
      </div>

      {blockHash && (
        <p className="text-muted" style={{ margin: '-0.5rem 0 1.5rem' }}>
          <Link to={getBlockPath(null, block.block_number)}>View all blocks at height #{block.block_number}</Link>
        </p>
      )}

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

      {/* Block Details */}
      <section className="asi-card">
        <h2 style={{ marginBottom: '1.5rem' }}>Block Details</h2>
        <dl style={{ 
          display: 'grid', 
          gridTemplateColumns: 'max-content 1fr', 
          gap: 'var(--spacing-sm) var(--spacing-lg)',
          margin: 0 
        }}>
          <dt>Block Hash</dt>
          <dd className="mono detail-copy-row">
            <span className="detail-hash">{block.block_hash}</span>
            <CopyButton dataToCopy={block.block_hash} label="Copy block hash" iconSize={13} />
          </dd>
          
          <dt>Parent Hash{getParentHashes(block).length > 1 ? 'es' : ''}</dt>
          <dd className="mono">
            {getParentHashes(block).length > 0
              ? getParentHashes(block).map((ph, i) => (
                  <React.Fragment key={ph}>
                    {i > 0 && <span style={{ display: 'block', height: '0.25rem' }} />}
                    <Link to={getBlockPath(ph)}>{ph}</Link>
                  </React.Fragment>
                ))
              : 'N/A (genesis)'}
          </dd>

          <dt>Child Hash{(block.child_links?.length || 0) > 1 ? 'es' : ''}</dt>
          <dd className="mono">
            {(block.child_links?.length || 0) > 0
              ? block.child_links?.map((child, index) => (
                  <React.Fragment key={child.block_hash}>
                    {index > 0 && <span style={{ display: 'block', height: '0.25rem' }} />}
                    <Link to={getBlockPath(child.block_hash)}>{child.block_hash}</Link>
                  </React.Fragment>
                ))
              : 'None indexed'}
          </dd>
          
          <dt>State Hash</dt>
          <dd className="mono">{block.state_hash || 'N/A'}</dd>
          
          <dt>State Root Hash</dt>
          <dd className="mono">{block.state_root_hash || 'N/A'}</dd>
          
          <dt>Pre-State Hash</dt>
          <dd className="mono">{block.pre_state_hash || 'N/A'}</dd>
          
          <dt>Proposer</dt>
          <dd className="mono detail-copy-row">
            <span style={{ fontSize: '11px' }} title={block.proposer}>{shortenKey(block.proposer)}</span>
            <CopyButton dataToCopy={block.proposer} label="Copy proposer" iconSize={13} />
          </dd>
          
          <dt>Timestamp</dt>
          <dd>
            {formatDate(block.timestamp)} 
            <span className="text-muted"> ({formatTimestamp(block.timestamp)})</span>
          </dd>
          
          <dt>Finalization Status</dt>
          <dd>
            <span className={block.finalization_status === 'finalized' || !block.finalization_status ? 'text-success' : 'text-warning'}>
              {finalizationLabel(block.finalization_status || 'finalized')}
            </span>
          </dd>
          
          <dt>Version</dt>
          <dd>{block.version || 'N/A'}</dd>
          
          <dt>Sequence Number</dt>
          <dd>{block.seq_num ?? 'N/A'}</dd>
          
          <dt>Shard ID</dt>
          <dd className="mono">{block.shard_id || 'N/A'}</dd>
          
          <dt>Fault Tolerance</dt>
          <dd>{block.fault_tolerance !== undefined ? block.fault_tolerance : 'N/A'}</dd>

          <dt>Block Size</dt>
          <dd>{formatBlockSize(blockSize)}</dd>
          
          <dt>Deployment Count</dt>
          <dd>{deploymentCount}</dd>
        </dl>
      </section>

      {/* Advanced Block Information */}
      {(block.sig || block.extra_bytes) && (
        <section className="asi-card mt-3">
          <h2>Advanced Information</h2>
          <dl style={{ 
            display: 'grid', 
            gridTemplateColumns: 'max-content 1fr', 
            gap: 'var(--spacing-sm) var(--spacing-lg)',
            margin: 0 
          }}>
            {block.sig && (
              <>
                <dt>Block Signature</dt>
                <dd>
                  <details>
                    <summary style={{ cursor: 'pointer', color: 'var(--asi-pulse-blue)' }}>
                      View Signature
                    </summary>
                    <pre style={{ 
                      marginTop: '0.5rem',
                      padding: '1rem',
                      background: 'var(--deep-space)',
                      borderRadius: '6px',
                      fontSize: '12px',
                      wordBreak: 'break-all'
                    }}>
                      {block.sig}
                    </pre>
                  </details>
                </dd>
                
                <dt>Signature Algorithm</dt>
                <dd>{block.sig_algorithm || 'secp256k1'}</dd>
              </>
            )}
            
            {block.extra_bytes && (
              <>
                <dt>Extra Data</dt>
                <dd>
                  <details>
                    <summary style={{ cursor: 'pointer', color: 'var(--asi-pulse-blue)' }}>
                      View Extra Bytes
                    </summary>
                    <pre style={{ 
                      marginTop: '0.5rem',
                      padding: '1rem',
                      background: 'var(--deep-space)',
                      borderRadius: '6px',
                      fontSize: '12px'
                    }}>
                      {block.extra_bytes}
                    </pre>
                  </details>
                </dd>
              </>
            )}
          </dl>
        </section>
      )}

      {/* Bonds Map */}
      {block.bonds_map && block.bonds_map.length > 0 && (
        <section className="asi-card mt-3">
          <h2>Validator Bonds Map</h2>
          <p className="text-muted mb-2">
            Current bond stakes for {block.bonds_map.length} validators
          </p>
          <table>
            <thead>
              <tr>
                <th>Validator</th>
                <th>Stake</th>
              </tr>
            </thead>
            <tbody>
              {block.bonds_map.map((bond, index) => (
                <tr key={index}>
                  <td className="mono" style={{ fontSize: '11px' }}>
                    {bond.validator}
                  </td>
                  <td>{formatRaw(bond.stake, block.token_decimals)} {CURRENT_TOKEN}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Justifications */}
      {block.justifications && block.justifications.length > 0 && (
        <section className="asi-card mt-3">
          <h2>Block Justifications</h2>
          <p className="text-muted mb-2">
            {block.justifications.length} justifications from validators
          </p>
          <table>
            <thead>
              <tr>
                <th>Validator</th>
                <th>Latest Block Hash</th>
              </tr>
            </thead>
            <tbody>
              {block.justifications.map((just, index) => (
                <tr key={index}>
                  <td className="mono" style={{ fontSize: '11px' }}>
                    {just.validator ? `${just.validator.slice(0, 20)}...${just.validator.slice(-20)}` : 'N/A'}
                  </td>
                  <td className="mono" style={{ fontSize: '11px' }}>
                    {just.latestBlockHash ? `${just.latestBlockHash.slice(0, 20)}...${just.latestBlockHash.slice(-20)}` : 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}


      {/* Deployments */}
      {block.deployments && block.deployments.length > 0 && (
        <section className="asi-card mt-3">
          <h2>Transactions / Deployments</h2>
          <p className="text-muted mb-2">
            {deploymentCount} deployments in this block
          </p>
          
          <div>
            {block.deployments.map((deploy, index) => {
              const transactionType = getTransactionType(deploy);
              const isTransfer = transactionType === 'ASI Transfer';
              const transferDetails = isTransfer && deploy.term ? extractTransferDetails(deploy.term) : null;
              
              return (
                <div key={deploy.deploy_id} className="deployment-item" style={{ marginBottom: '1.5rem' }}>
                  <div style={{ 
                    padding: '1rem', 
                    background: 'var(--charcoal-500)', 
                    borderRadius: '8px', 
                    border: isTransfer ? '1px solid var(--asi-lime)' : '1px solid var(--border-color)'
                  }}>
                    <div style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'start', 
                      marginBottom: '0.75rem' 
                    }}>
                      <h4 style={{ margin: 0, color: 'var(--asi-lime)', fontSize: '1.1rem' }}>
                        {transactionType}
                      </h4>
                      <span className={deploy.errored ? 'text-error' : 'text-success'} 
                            style={{ fontSize: '14px' }}>
                        {deploy.errored ? '✗ Failed' : '✓ Success'}
                      </span>
                    </div>
                    
                    <dl style={{ 
                      margin: 0, 
                      display: 'grid', 
                      gridTemplateColumns: '120px 1fr', 
                      gap: '0.5rem', 
                      alignItems: 'start' 
                    }}>
                      {transferDetails && (
                        <>
                          <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                            From
                          </dt>
                          <dd className="mono" style={{ fontSize: '12px', margin: 0, wordBreak: 'break-all' }}>
                            <WalletAddressLink address={transferDetails.from} short />
                          </dd>
                          
                          <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                            To
                          </dt>
                          <dd className="mono" style={{ fontSize: '12px', margin: 0, wordBreak: 'break-all' }}>
                            <WalletAddressLink address={transferDetails.to} short />
                          </dd>
                          
                          <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                            Amount
                          </dt>
                          <dd style={{ 
                            fontSize: '14px', 
                            margin: 0, 
                            color: 'var(--asi-lime)', 
                            fontWeight: 600 
                          }}>
                            {transferDetails.amount} {CURRENT_TOKEN}
                          </dd>
                        </>
                      )}
                      
                      <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                        Deploy ID
                      </dt>
                      <dd className="mono" style={{ fontSize: '12px', margin: 0, wordBreak: 'break-all' }}>
                        <Link
                          className="height-link"
                          to={`/transaction/${encodeURIComponent(deploy.deploy_id)}`}
                        >
                          {deploy.deploy_id}
                        </Link>
                      </dd>
                      
                      <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                        Deployer
                      </dt>
                      <dd className="mono" style={{ fontSize: '12px', margin: 0, wordBreak: 'break-all' }} title={deploy.deployer}>
                        {deploy.deployer_address
                          ? <WalletAddressLink address={deploy.deployer_address} short />
                          : deploy.deployer}
                      </dd>
                      
                      <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                        Phlo Cost
                      </dt>
                      <dd style={{ fontSize: '13px', margin: 0 }}>
                        {deploy.phlo_cost?.toLocaleString() || '0'}
                        {deploy.phlo_limit && deploy.phlo_price && (
                          <span className="text-muted" style={{ fontSize: '12px' }}>
                            {' '}(limit: {deploy.phlo_limit.toLocaleString()}, price: {deploy.phlo_price})
                          </span>
                        )}
                      </dd>
                      
                      {deploy.valid_after_block_number != null && (
                        <>
                          <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                            Valid After Block
                          </dt>
                          <dd style={{ fontSize: '13px', margin: 0 }}>
                            {deploy.valid_after_block_number}
                          </dd>
                        </>
                      )}
                      
                      {deploy.status && (
                        <>
                          <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                            Status
                          </dt>
                          <dd style={{ fontSize: '13px', margin: 0 }}>
                            {deploy.status}
                          </dd>
                        </>
                      )}
                      
                      {deploy.errored && deploy.error_message && (
                        <>
                          <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                            Error
                          </dt>
                          <dd className="text-error" style={{ fontSize: '13px', margin: 0 }}>
                            {deploy.error_message}
                          </dd>
                        </>
                      )}

                      {/* Show transfers from the transfers table if available */}
                      {deploy.transfers && deploy.transfers.length > 0 && (
                        <>
                          <dt style={{ fontSize: '13px', color: 'var(--text-tertiary)', margin: 0 }}>
                            Transfers
                          </dt>
                          <dd style={{ fontSize: '13px', margin: 0 }}>
                            {deploy.transfers.map((transfer) => (
                              <div key={transfer.id} style={{ marginBottom: '0.35rem' }}>
                                <WalletAddressLink address={transfer.from_address} short />
                                <span aria-hidden="true"> → </span>
                                <WalletAddressLink address={transfer.to_address} short />
                                <Link
                                  className="height-link"
                                  to={`/transaction/${encodeURIComponent(deploy.deploy_id)}?tab=transfers`}
                                  title="Open the transfer transaction"
                                >
                                  {' '}tx
                                </Link>
                                <span className="text-muted">
                                  {' '}
                                  {groupThousands(formatRaw(transfer.amount_dust, transfer.token_decimals))} {CURRENT_TOKEN}
                                </span>
                              </div>
                            ))}
                          </dd>
                        </>
                      )}
                    </dl>
                    
                    {/* Deployment Signature */}
                    {deploy.sig && (
                      <details style={{ marginTop: '0.75rem' }}>
                        <summary style={{ 
                          cursor: 'pointer', 
                          color: 'var(--asi-pulse-blue)', 
                          fontSize: '14px', 
                          padding: '0.5rem 0' 
                        }}>
                          View Deployment Signature
                        </summary>
                        <div style={{ 
                          margin: '0.5rem 0 0 0', 
                          padding: '1rem', 
                          background: 'var(--deep-space)', 
                          borderRadius: '6px', 
                          fontSize: '12px', 
                          border: '1px solid var(--border-color)' 
                        }}>
                          <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '100px 1fr', gap: '0.5rem' }}>
                            <dt style={{ color: 'var(--text-tertiary)' }}>Signature:</dt>
                            <dd className="mono" style={{ margin: 0, wordBreak: 'break-all' }}>{deploy.sig}</dd>
                            
                            <dt style={{ color: 'var(--text-tertiary)' }}>Algorithm:</dt>
                            <dd style={{ margin: 0 }}>{deploy.sig_algorithm || 'secp256k1'}</dd>
                          </dl>
                        </div>
                      </details>
                    )}
                    
                    {deploy.term && (
                      <details style={{ marginTop: '0.75rem' }}>
                        <summary style={{ 
                          cursor: 'pointer', 
                          color: 'var(--asi-pulse-blue)', 
                          fontSize: '14px', 
                          padding: '0.5rem 0' 
                        }}>
                          View Rholang Code
                        </summary>
                        <pre style={{ 
                          margin: '0.5rem 0 0 0', 
                          padding: '1rem', 
                          background: 'var(--deep-space)', 
                          borderRadius: '6px', 
                          fontSize: '13px', 
                          lineHeight: '1.6', 
                          border: '1px solid var(--border-color)', 
                          maxHeight: '500px', 
                          overflow: 'auto' 
                        }}>
                          <code style={{ 
                            color: 'var(--asi-lime)', 
                            fontFamily: "'Fira Mono', 'SF Mono', Monaco, monospace", 
                            display: 'block',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word'
                          }}>
                            {deploy.term
                              .replace(/\\"/g, '"')
                              .replace(/\\\\/g, '\\')
                              .replace(/\\n/g, '\n')
                              .replace(/\\t/g, '  ')}
                          </code>
                        </pre>
                      </details>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
};

export default BlockDetailPage;
