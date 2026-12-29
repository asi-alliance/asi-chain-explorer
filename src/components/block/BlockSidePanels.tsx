import { Link } from 'react-router-dom';
import { Block } from '../../types';
import { formatRelativeTime } from '../../utils/time';
import { blockLifecycle } from '../../utils/blockStatus';
import { formatBlockSize, formatLocalDate, shortenKey, truncateHash } from '../../utils/blockDisplay';
import { getBlockPath } from '../../utils/blockPath';
import CopyButton from '../CopyButton';

interface BlockSidePanelsProps {
  block: Block;
  blockSize?: string | number | null;
  siblings: Block[];
  siblingTotal: number;
}

export default function BlockSidePanels({
  block,
  blockSize,
  siblings,
  siblingTotal,
}: BlockSidePanelsProps) {
  const lifecycle = blockLifecycle(block.timestamp, block.finalization_status);
  const deploymentCount = block.deployments?.length ?? block.deployment_count ?? 0;

  return (
    <aside className="block-side">
      <section className="asi-card">
        <h2>Lifecycle</h2>
        <ol className="block-lifecycle">
          {lifecycle.map((step) => (
            <li key={step.id}>
              <strong>{step.label}</strong>
              {step.timestamp != null ? (
                <span title={formatLocalDate(step.timestamp)}>
                  {formatRelativeTime(step.timestamp)}
                </span>
              ) : (
                <span className="text-muted">Time not recorded</span>
              )}
            </li>
          ))}
        </ol>
      </section>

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
          <dd className="mono">{block.pre_state_hash || 'N/A'}</dd>
          <dt>Post-State Hash</dt>
          <dd className="mono">{block.state_hash || block.state_root_hash || 'N/A'}</dd>
          <dt>Signature</dt>
          <dd className="mono">{block.sig ? truncateHash(block.sig, 12, 10) : 'N/A'}</dd>
          <dt>Justifications</dt>
          <dd>{block.justifications?.length ?? 0}</dd>
        </dl>
      </section>

      <section className="asi-card">
        <h2>At this height</h2>
        <p>
          {siblingTotal} {siblingTotal === 1 ? 'sibling block' : 'sibling blocks'}
        </p>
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
        <Link to={getBlockPath(null, block.block_number)}>
          View all blocks at height #{String(block.block_number)}
        </Link>
      </section>
    </aside>
  );
}
