import { Link } from 'react-router-dom';
import { Block, Deployment } from '../../types';
import CopyButton from '../CopyButton';
import ShareLinkButton from '../ShareLinkButton';
import BlockCrumbs from './BlockCrumbs';
import HeightNav from './HeightNav';
import HeightSiblingCards from './HeightSiblingCards';
import HeightDeployments from './HeightDeployments';

interface HeightOverviewProps {
  routeHeight: string;
  siblingCount: number;
  siblingCountLabel: string;
  siblingNoun: string;
  finalizedTotal: number;
  heightTotal: number;
  timeRange: string;
  timeRangeTitle?: string;
  matchingBlocks: Block[];
  siblingTotal: number;
  statusFilter: 'all' | 'finalized' | 'unfinalized';
  hasMoreSiblings: boolean;
  onLoadMoreSiblings: () => void;
  onStatusFilter: (value: 'all' | 'finalized' | 'unfinalized') => void;
  previousHeight: string | null;
  nextHeight: string | null;
  latestHeight: string | null;
  heightDeployments: Deployment[];
  deploymentTotal: number;
  deploymentsLoading: boolean;
  deploymentsError: boolean;
  hasMoreDeployments: boolean;
  onLoadMoreDeployments: () => void;
}

export default function HeightOverview({
  routeHeight,
  siblingCount,
  siblingCountLabel,
  siblingNoun,
  finalizedTotal,
  heightTotal,
  timeRange,
  timeRangeTitle,
  matchingBlocks,
  siblingTotal,
  statusFilter,
  hasMoreSiblings,
  onLoadMoreSiblings,
  onStatusFilter,
  previousHeight,
  nextHeight,
  latestHeight,
  heightDeployments,
  deploymentTotal,
  deploymentsLoading,
  deploymentsError,
  hasMoreDeployments,
  onLoadMoreDeployments,
}: HeightOverviewProps) {
  return (
    <>
      <nav className="page-actions">
        <Link to="/" className="btn btn-secondary">
          ← Back to home
        </Link>
        <ShareLinkButton label="Copy link" text="Copy link" />
      </nav>
      <BlockCrumbs height={routeHeight} />
      <HeightNav
        previousHeight={previousHeight}
        nextHeight={nextHeight}
        latestHeight={latestHeight}
      />

      <section className="asi-card height-overview height-lane">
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
            <p className="text-muted">Confirmed</p>
            <strong>
              {finalizedTotal} of {heightTotal}
            </strong>
          </div>
          <div className="asi-card glass">
            <p className="text-muted">Time range</p>
            <strong title={timeRangeTitle}>{timeRange}</strong>
          </div>
        </div>

        {matchingBlocks.length > 0 && (
          <p className="height-overview__limit">
            Showing {matchingBlocks.length.toLocaleString()} of {siblingTotal.toLocaleString()}{' '}
            {statusFilter === 'all'
              ? 'blocks'
              : `${statusFilter === 'finalized' ? 'confirmed' : 'unfinalized'} blocks`}{' '}
            at this height.
          </p>
        )}
        {hasMoreSiblings && (
          <button
            type="button"
            className="btn btn-secondary height-overview__load-more"
            onClick={onLoadMoreSiblings}
          >
            Load more siblings
          </button>
        )}

        <div className="height-overview__legend">
          <span>
            <i className="is-finalized" /> Confirmed
          </span>
          <span>
            <i className="is-pending" /> Unfinalized
          </span>
          <span>
            <i className="is-unknown" /> Unknown
          </span>
          <div className="height-overview__filters" role="group" aria-label="Filter sibling blocks">
            {(
              [
                ['all', 'All'],
                ['finalized', 'Confirmed'],
                ['unfinalized', 'Unfinalized'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={statusFilter === value ? 'is-active' : ''}
                aria-pressed={statusFilter === value}
                onClick={() => onStatusFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <HeightSiblingCards siblings={matchingBlocks} statusFilter={statusFilter} />

        {matchingBlocks.length > 0 && (
          <HeightDeployments
            statusFilter={statusFilter}
            heightDeployments={heightDeployments}
            deploymentTotal={deploymentTotal}
            deploymentsLoading={deploymentsLoading}
            deploymentsError={deploymentsError}
            hasMoreDeployments={hasMoreDeployments}
            onLoadMoreDeployments={onLoadMoreDeployments}
          />
        )}
      </section>
    </>
  );
}
