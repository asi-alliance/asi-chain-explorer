import React from 'react';
import FromLink from './FromLink';
import { format, formatDistanceStrict } from 'date-fns';
import { Clock } from 'lucide-react';
import type { PendingDeploy } from '../types';
import { useNow } from '../hooks/useNow';
import { usePendingDeploysStatus } from '../hooks/usePendingDeploysStatus';
import { heightLabel } from '../utils/blockHeight';
import { getBlockPath } from '../utils/blockPath';
import { deployTime, earliestProposalHeight, pendingDeployStatus, snapshotTime, staleSnapshotAge } from '../utils/pendingDeploys';
import type { PendingDeploysStatus } from '../utils/pendingDeploys';
import WalletAddressLink from './WalletAddressLink';

interface PendingDeployDetailsProps {
  deploy: PendingDeploy;
}

const NOW_REFRESH_MS = 5000;

const timeText = (value: unknown) => {
  const date = deployTime(value);
  return date ? format(date, 'yyyy-MM-dd HH:mm:ss') : '--';
};

const snapshotText = (value: unknown) => {
  const date = snapshotTime(value);
  return date ? format(date, 'yyyy-MM-dd HH:mm:ss') : '--';
};

// The indexer rewrites its status at least every 10 s while it reads the
// validators, and keeps the last snapshot of a validator it cannot reach. A
// "pending" row can therefore be out of date.
export const PendingSourceNotes: React.FC<{ status: PendingDeploysStatus }> = ({ status }) => {
  const now = useNow(NOW_REFRESH_MS);
  const age = staleSnapshotAge(status.updatedAt, now);
  const unreachable = status.nodes - status.reachable;
  return (
    <>
      {age !== null && (
        <p className="text-warning" role="note" aria-label="Stale snapshot" style={{ fontSize: '14px' }}>
          The indexer did not refresh the pending deploys for {formatDistanceStrict(now - age, now)}.
          This status can be out of date.
        </p>
      )}
      {age === null && unreachable > 0 && (
        <p className="text-warning" role="note" aria-label="Unreachable validators" style={{ fontSize: '14px' }}>
          The indexer cannot reach {unreachable} of {status.nodes} validators. This view is partial. The indexer drops
          snapshots aged 30 seconds or more from unreachable validators on each refresh.
        </p>
      )}
    </>
  );
};

const LivePendingSourceNotes: React.FC = () => {
  const { status } = usePendingDeploysStatus();
  return status ? <PendingSourceNotes status={status} /> : null;
};

export const PendingDeployLeftBuffer: React.FC<{ sig: string }> = ({ sig }) => (
  <section className="asi-card" aria-labelledby="pending-deploy-heading">
    <div className="section-header">
      <h2 id="pending-deploy-heading" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <Clock size={24} className="text-warning" aria-hidden="true" />
        Waiting for the Indexer
      </h2>
    </div>
    <p className="text-muted" role="status">
      This deploy is no longer visible in the pending snapshot. The indexer has not recorded it in a block yet.
      The indexer can be behind the node. If the node dropped the deploy, for example after it expired, it does not appear.
      This page updates when the deploy is indexed.
    </p>
    <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '0.5rem 1.5rem' }}>
      <dt className="text-muted">Deploy signature</dt>
      <dd style={{ margin: 0 }}><span className="mono" style={{ wordBreak: 'break-all' }}>{sig}</span></dd>
    </dl>
  </section>
);

const PendingDeployDetails: React.FC<PendingDeployDetailsProps> = ({ deploy }) => {
  const status = pendingDeployStatus(deploy);
  const earliestProposal = earliestProposalHeight(deploy.valid_after_block_number);
  const fields: Array<[string, React.ReactNode]> = [
    ['Deploy signature', <span className="mono" style={{ wordBreak: 'break-all' }}>{deploy.sig}</span>],
    ['Deployer address', <span className="mono" style={{ wordBreak: 'break-all' }}><WalletAddressLink address={deploy.deployer_address} /></span>],
    ['Submitted', timeText(deploy.timestamp)],
    ['Valid after block', heightLabel(deploy.valid_after_block_number)],
    ['Expires', deploy.expiration_timestamp && String(deploy.expiration_timestamp) !== '0'
      ? timeText(deploy.expiration_timestamp) : '--'],
    ['Phlo limit', deploy.phlo_limit ?? '--'],
    ['Phlo price', deploy.phlo_price ?? '--'],
    ['Shard', deploy.shard_id || '--'],
    ['First seen by indexer', snapshotText(deploy.fetched_at)],
  ];

  return (
    <section className="asi-card" aria-labelledby="pending-deploy-heading">
      <div className="section-header">
        <h2 id="pending-deploy-heading" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Clock size={24} className="text-warning" aria-hidden="true" />
          Deploy Pending
        </h2>
        <span className={status.className}>{status.label}</span>
      </div>
      <p className="text-muted" role="status">
        {status.state === 'included' && deploy.included_deployment ? (
          <>
            The node included this deploy in block{' '}
            <FromLink to={getBlockPath(deploy.included_deployment.block_hash, deploy.included_deployment.block_number)}>
              {heightLabel(deploy.included_deployment.block_number)}
            </FromLink>
            . This page shows the indexed deploy when it is available.
          </>
        ) : status.state === 'retrying' ? (
          'The node rejected this deploy after a merge conflict and keeps it for another attempt. It is not in a block yet. This page updates when the deploy is indexed.'
        ) : (
          'This deploy is in a validator deploy buffer and is not in a block yet. This page updates when the deploy is indexed.'
        )}
      </p>
      {status.state !== 'included' && (
        <p className="text-muted" role="note" style={{ fontSize: '14px' }}>
          {earliestProposal === null
            ? 'Earliest proposal height unavailable.'
            : `Earliest proposal #${earliestProposal}. Inclusion is not guaranteed.`}
        </p>
      )}
      <LivePendingSourceNotes />
      <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '0.5rem 1.5rem' }}>
        {fields.map(([label, value]) => (
          <React.Fragment key={label}>
            <dt className="text-muted">{label}</dt>
            <dd style={{ margin: 0 }}>{value}</dd>
          </React.Fragment>
        ))}
      </dl>
      {deploy.term && (
        <>
          <h3>Code</h3>
          <pre className="mono" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: '320px', overflow: 'auto' }}>
            {deploy.term}
          </pre>
        </>
      )}
    </section>
  );
};

export default PendingDeployDetails;
