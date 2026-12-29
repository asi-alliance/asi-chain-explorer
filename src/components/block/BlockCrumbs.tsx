import { Link } from 'react-router-dom';
import { truncateHash } from '../../utils/blockDisplay';

interface BlockCrumbsProps {
  height?: string | number | null;
  blockHash?: string | null;
}

export default function BlockCrumbs({ height, blockHash }: BlockCrumbsProps) {
  const heightText = height === null || height === undefined || height === '' ? null : String(height);
  return (
    <nav className="block-crumbs" aria-label="Breadcrumb">
      <Link to="/">Blocks</Link>
      {heightText && (
        <>
          <span aria-hidden="true">/</span>
          <Link to={`/height/${heightText}`}>#{heightText}</Link>
        </>
      )}
      {blockHash && (
        <>
          <span aria-hidden="true">/</span>
          <span className="mono" title={blockHash}>{truncateHash(blockHash)}</span>
        </>
      )}
    </nav>
  );
}
