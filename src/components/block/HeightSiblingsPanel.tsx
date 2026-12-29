import { Link } from 'react-router-dom';
import { Block } from '../../types';
import { truncateHash } from '../../utils/blockDisplay';
import { getBlockPath } from '../../utils/blockPath';

interface HeightSiblingsPanelProps {
  block: Block;
  siblings: Block[];
  siblingTotal: number;
  hasMoreSiblings: boolean;
  onLoadMoreSiblings: () => void;
}

export default function HeightSiblingsPanel({
  block,
  siblings,
  siblingTotal,
  hasMoreSiblings,
  onLoadMoreSiblings,
}: HeightSiblingsPanelProps) {
  return (
    <section className="asi-card">
      <h2>At this height</h2>
      <p>
        {siblingTotal} {siblingTotal === 1 ? 'sibling block' : 'sibling blocks'}
      </p>
      {siblings.length < siblingTotal && (
        <p className="text-muted">
          Showing {siblings.length} of {siblingTotal} sibling blocks.
        </p>
      )}
      <ul className="block-siblings">
        {siblings.map((sibling) => (
          <li key={sibling.block_hash}>
            <Link
              className="mono"
              to={getBlockPath(sibling.block_hash, sibling.block_number)}
              aria-current={sibling.block_hash === block.block_hash ? 'page' : undefined}
            >
              {truncateHash(sibling.block_hash)}
            </Link>
          </li>
        ))}
      </ul>
      {hasMoreSiblings && (
        <button type="button" className="btn btn-secondary" onClick={onLoadMoreSiblings}>
          Load more siblings
        </button>
      )}
      <Link to={getBlockPath(null, block.block_number)}>
        View all blocks at height #{String(block.block_number)}
      </Link>
    </section>
  );
}
