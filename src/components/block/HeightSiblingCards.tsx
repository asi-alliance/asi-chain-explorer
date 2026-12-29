import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Block } from '../../types';
import { getBlockPath } from '../../utils/blockPath';
import { blockStatusClass, blockStatusLabel } from '../../utils/blockStatus';
import { formatLocalDate, shortenKey, truncateHash } from '../../utils/blockDisplay';
import { formatRelativeTime } from '../../utils/time';
import CopyButton from '../CopyButton';

interface HeightSiblingCardsProps {
  siblings: Block[];
  statusFilter: 'all' | 'finalized' | 'unfinalized';
}

export default function HeightSiblingCards({ siblings, statusFilter }: HeightSiblingCardsProps) {
  if (siblings.length === 0) {
    const emptyLabel =
      statusFilter === 'finalized'
        ? 'Confirmed'
        : statusFilter === 'unfinalized'
          ? 'Unfinalized'
          : 'matching';
    return <p className="height-overview__empty">No {emptyLabel} blocks at this height.</p>;
  }

  return (
    <ol className="height-overview__list">
      {siblings.map((sibling) => {
        const status = blockStatusLabel(sibling.finalization_status);
        return (
          <li key={sibling.block_hash} className="height-sibling-item">
            <div className="height-sibling height-sibling--card">
              <Link
                className="height-sibling__link"
                to={getBlockPath(sibling.block_hash, sibling.block_number)}
                aria-label={`Open block ${sibling.block_hash}`}
              >
                <span className="height-sibling__hash mono" title={sibling.block_hash}>
                  {truncateHash(sibling.block_hash, 12, 10)}
                </span>
                <span className="height-sibling__meta">
                  Proposer{' '}
                  <span className="mono" title={sibling.proposer}>
                    {shortenKey(sibling.proposer)}
                  </span>
                </span>
                <span className="height-sibling__links">
                  {sibling.parent_links?.length || 0} parents · {sibling.child_links?.length || 0}{' '}
                  children
                </span>
                <span className="height-sibling__time" title={formatLocalDate(sibling.timestamp)}>
                  {formatRelativeTime(sibling.timestamp)}
                </span>
                <span className="height-sibling__deploys">
                  {sibling.deployments?.length ?? sibling.deployment_count ?? 0} deploys
                </span>
                <span
                  className={`height-sibling__status ${blockStatusClass(sibling.finalization_status)}`}
                >
                  {status}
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
        );
      })}
    </ol>
  );
}
