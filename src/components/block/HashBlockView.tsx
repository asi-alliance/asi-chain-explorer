import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Block } from '../../types';
import { getBlockPath } from '../../utils/blockPath';
import ShareLinkButton from '../ShareLinkButton';
import BlockCrumbs from './BlockCrumbs';
import BlockHeader from './BlockHeader';
import HeightNav from './HeightNav';
import DagNeighbourhood from './DagNeighbourhood';
import BlockDeployPanel from './BlockDeployPanel';
import BlockSidePanels from './BlockSidePanels';

interface HashBlockViewProps {
  block: Block;
  siblingCount: number;
  deploymentCount: number;
  loadedDeploymentCount: number;
  deploymentsLoading: boolean;
  deploymentsError: boolean;
  hasMoreDeployments: boolean;
  onLoadMoreDeployments: () => void;
  blockSize?: string | number | null;
  siblings: Block[];
  hasMoreSiblings: boolean;
  onLoadMoreSiblings: () => void;
  previousHeight: string | null;
  nextHeight: string | null;
  latestHeight: string | null;
}

export default function HashBlockView({
  block,
  siblingCount,
  deploymentCount,
  loadedDeploymentCount,
  deploymentsLoading,
  deploymentsError,
  hasMoreDeployments,
  onLoadMoreDeployments,
  blockSize,
  siblings,
  hasMoreSiblings,
  onLoadMoreSiblings,
  previousHeight,
  nextHeight,
  latestHeight,
}: HashBlockViewProps) {
  return (
    <>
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
      <HeightNav
        previousHeight={previousHeight}
        nextHeight={nextHeight}
        latestHeight={latestHeight}
      />

      {deploymentCount === 0 && siblingCount > 1 && (
        <div className="data-state data-state--warning" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            This block is one of {siblingCount} sibling blocks at height #{block.block_number} and
            contains no deployments. Transactions at this height can be recorded in any sibling
            block.{' '}
            <Link to={getBlockPath(null, block.block_number)}>View all blocks at this height</Link>.
          </span>
        </div>
      )}

      <DagNeighbourhood key={block.block_hash} block={block} />

      <div className="block-page-layout">
        <BlockDeployPanel
          key={block.block_hash}
          block={block}
          loadedCount={loadedDeploymentCount}
          totalCount={deploymentCount}
          loading={deploymentsLoading}
          error={deploymentsError}
          hasMore={hasMoreDeployments}
          onLoadMore={onLoadMoreDeployments}
        />
        <BlockSidePanels
          block={block}
          blockSize={blockSize}
          siblings={siblings}
          siblingTotal={siblingCount}
          hasMoreSiblings={hasMoreSiblings}
          onLoadMoreSiblings={onLoadMoreSiblings}
        />
      </div>
    </>
  );
}
