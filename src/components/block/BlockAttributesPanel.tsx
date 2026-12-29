import { Link } from 'react-router-dom';
import { Block } from '../../types';
import { formatRelativeTime } from '../../utils/time';
import {
  formatBlockSize,
  formatLocalDate,
  shortenKey,
  truncateHash,
} from '../../utils/blockDisplay';
import { getBlockPath } from '../../utils/blockPath';
import CopyButton from '../CopyButton';

interface BlockAttributesPanelProps {
  block: Block;
  blockSize?: string | number | null;
}

function HashValue({ value, label }: { value?: string | null; label: string }) {
  if (!value) return <>N/A</>;
  return (
    <span className="detail-copy-row">
      <span className="mono detail-hash" title={value}>
        {truncateHash(value, 12, 10)}
      </span>
      <CopyButton dataToCopy={value} label={label} iconSize={13} />
    </span>
  );
}

export default function BlockAttributesPanel({ block, blockSize }: BlockAttributesPanelProps) {
  const deploymentCount = block.deployments?.length ?? block.deployment_count ?? 0;
  return (
    <section className="asi-card">
      <h2>Attributes</h2>
      <dl className="block-attributes">
        <dt>Height</dt>
        <dd className="detail-copy-row">
          <Link to={getBlockPath(null, block.block_number)}>#{String(block.block_number)}</Link>
          <CopyButton dataToCopy={String(block.block_number)} label="Copy height" iconSize={13} />
        </dd>
        <dt>Timestamp</dt>
        <dd title={formatLocalDate(block.timestamp)}>{formatRelativeTime(block.timestamp)}</dd>
        <dt>Validator</dt>
        <dd className="detail-copy-row">
          <Link
            className="mono block-proposer-link"
            to="/validators"
            title={block.proposer}
            aria-label={`View validators for proposer ${block.proposer}`}
          >
            {shortenKey(block.proposer)}
          </Link>
          <CopyButton dataToCopy={block.proposer} label="Copy proposer" iconSize={13} />
        </dd>
        <dt>Version</dt>
        <dd>{block.version ?? 'N/A'}</dd>
        <dt>Sequence Number</dt>
        <dd>{block.seq_num ?? 'N/A'}</dd>
        <dt>Shard ID</dt>
        <dd className="mono">{block.shard_id || 'N/A'}</dd>
        <dt>Block Size</dt>
        <dd>{formatBlockSize(blockSize)}</dd>
        <dt>Fault Tolerance</dt>
        <dd>{block.fault_tolerance !== undefined ? block.fault_tolerance : 'N/A'}</dd>
        <dt>Deployment Count</dt>
        <dd>{deploymentCount}</dd>
        <dt>Pre-State Hash</dt>
        <dd>
          <HashValue value={block.pre_state_hash} label="Copy pre-state hash" />
        </dd>
        <dt>State Hash</dt>
        <dd>
          <HashValue value={block.state_hash} label="Copy state hash" />
        </dd>
        <dt>State Root Hash</dt>
        <dd>
          <HashValue value={block.state_root_hash} label="Copy state root hash" />
        </dd>
        <dt>Signature</dt>
        <dd>
          <HashValue value={block.sig} label="Copy signature" />
        </dd>
        <dt>Extra Bytes</dt>
        <dd>
          {block.extra_bytes ? (
            <span className="detail-copy-row">
              <span className="mono" title={block.extra_bytes}>
                {truncateHash(block.extra_bytes, 12, 10)}
              </span>
              <CopyButton dataToCopy={block.extra_bytes} label="Copy extra bytes" iconSize={13} />
            </span>
          ) : (
            'N/A'
          )}
        </dd>
        <dt>Justifications</dt>
        <dd>{block.justifications?.length ?? 0}</dd>
      </dl>
    </section>
  );
}
