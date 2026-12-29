import { Link } from 'react-router-dom';
import CopyButton from '../CopyButton';
import { truncateHash } from '../../utils/blockDisplay';
import { blockStatusClass, blockStatusLabel } from '../../utils/blockStatus';
import { getBlockPath } from '../../utils/blockPath';

interface BlockHeaderProps {
  blockHash: string;
  height: string | number;
  status?: string | null;
  siblingCount: number;
}

export default function BlockHeader({ blockHash, height, status, siblingCount }: BlockHeaderProps) {
  const label = blockStatusLabel(status);
  return (
    <header className="block-header">
      <div>
        <p className="height-overview__eyebrow">Block</p>
        <div className="height-overview__title-row">
          <h1 className="block-header__title mono" title={blockHash}>
            {truncateHash(blockHash, 12, 10)}
          </h1>
          <CopyButton
            dataToCopy={blockHash}
            label="Copy block hash"
            iconSize={14}
            toastMessage="Block hash copied"
          />
        </div>
      </div>
      <div className="block-header__chips">
        <span className={`block-chip ${blockStatusClass(status)}`}>{label}</span>
        <Link className="block-chip" to={getBlockPath(null, height)}>
          {siblingCount} {siblingCount === 1 ? 'sibling' : 'siblings'}
        </Link>
      </div>
    </header>
  );
}
