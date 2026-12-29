import { Link } from 'react-router-dom';
import { ArrowRightLeft, ChevronRight, Zap } from 'lucide-react';
import { Deployment } from '../../types';
import { CURRENT_TOKEN } from '../../utils/constants';
import { decimalText, groupThousands } from '../../utils/amounts';
import { formatLocalDate, shortenKey, truncateHash } from '../../utils/blockDisplay';
import { formatRelativeTime } from '../../utils/time';
import { getBlockPath } from '../../utils/blockPath';
import WalletAddressLink from '../WalletAddressLink';

interface HeightDeploymentsProps {
  statusFilter: 'all' | 'finalized' | 'unfinalized';
  heightDeployments: Deployment[];
  deploymentTotal: number;
  deploymentsLoading: boolean;
  deploymentsError: boolean;
  hasMoreDeployments: boolean;
  onLoadMoreDeployments: () => void;
}

export default function HeightDeployments({
  statusFilter,
  heightDeployments,
  deploymentTotal,
  deploymentsLoading,
  deploymentsError,
  hasMoreDeployments,
  onLoadMoreDeployments,
}: HeightDeploymentsProps) {
  const filterLabel =
    statusFilter === 'all'
      ? 'blocks'
      : `${statusFilter === 'finalized' ? 'confirmed' : 'unfinalized'} blocks`;

  return (
    <div className="height-deployments">
      <div className="height-deployments__head">
        <h2>Transactions at this height</h2>
        {deploymentTotal > 0 && (
          <span className="height-deployments__count">
            {deploymentTotal} {deploymentTotal === 1 ? 'deployment' : 'deployments'}
          </span>
        )}
      </div>
      {deploymentsLoading && heightDeployments.length === 0 ? (
        <p className="height-deployments__empty text-muted">Loading transactions...</p>
      ) : deploymentsError && heightDeployments.length === 0 ? (
        <p className="height-deployments__empty text-muted">
          Transactions at this height are unavailable.
        </p>
      ) : heightDeployments.length === 0 ? (
        <p className="height-deployments__empty text-muted">
          No deployments in the {filterLabel} at this height.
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
                  amountText = `Transfer ${CURRENT_TOKEN}`;
                }
              }
              const typeLabel = transfer
                ? 'Transfer'
                : deployment.deployment_type === 'asi_transfer'
                  ? 'ASI transfer'
                  : 'Deployment';
              return (
                <li key={deployment.deploy_id} className="height-deployment">
                  <span
                    className={`height-deployment__icon${transfer ? ' is-transfer' : ''}`}
                    aria-hidden="true"
                  >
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
                        {deployment.deployer_address ? (
                          <WalletAddressLink address={deployment.deployer_address} short />
                        ) : (
                          shortenKey(deployment.deployer)
                        )}
                      </span>
                      <span aria-hidden="true">·</span>
                      <Link
                        to={getBlockPath(blockHash, deployment.block_number)}
                        className="mono"
                        title={
                          blockHash ? `Block ${blockHash}` : `Height ${deployment.block_number}`
                        }
                      >
                        {blockHash ? truncateHash(blockHash) : `#${deployment.block_number}`}
                      </Link>
                      <span aria-hidden="true">·</span>
                      <span title={formatLocalDate(deployment.timestamp)}>
                        {formatRelativeTime(deployment.timestamp)}
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    size={16}
                    aria-hidden="true"
                    className="height-deployment__chevron"
                  />
                </li>
              );
            })}
          </ul>
          <div className="height-deployments__footer">
            <p className="height-deployments__hint text-muted">
              Showing {heightDeployments.length} of {deploymentTotal} deployments.
            </p>
            {hasMoreDeployments && (
              <button type="button" className="btn btn-secondary" onClick={onLoadMoreDeployments}>
                Load more transactions
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
