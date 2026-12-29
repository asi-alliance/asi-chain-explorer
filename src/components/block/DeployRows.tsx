import { Link } from 'react-router-dom';
import { Deployment } from '../../types';
import { CURRENT_TOKEN } from '../../utils/constants';
import { deployFee } from '../../utils/deployFee';
import { truncateHash } from '../../utils/blockDisplay';
import { deploymentTypeLabel } from '../../utils/deployTabs';
import WalletAddressLink from '../WalletAddressLink';
import CopyButton from '../CopyButton';

function deployCost(deployment: Deployment, decimals?: number): string {
  const fee = deployFee(deployment.phlo_cost, deployment.phlo_price, decimals);
  return fee ? `${fee.display} ${CURRENT_TOKEN}` : 'N/A';
}

function Party({ address, fallback }: { address?: string; fallback?: string }) {
  if (address) return <WalletAddressLink address={address} short />;
  if (fallback)
    return (
      <span className="mono" title={fallback}>
        {truncateHash(fallback, 8, 6)}
      </span>
    );
  return <span>N/A</span>;
}

export default function DeployRows({
  deployments,
  decimals,
}: {
  deployments: Deployment[];
  decimals?: number;
}) {
  if (deployments.length === 0) {
    return <p className="text-muted">No deployments in this tab.</p>;
  }
  return (
    <table className="block-deploy-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Deploy ID</th>
          <th>Type</th>
          <th>From → To</th>
          <th>Cost</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {deployments.map((deployment, index) => {
          const transfer = deployment.transfers?.[0];
          return (
            <tr key={deployment.deploy_id}>
              <td>{index + 1}</td>
              <td>
                <span className="detail-copy-row">
                  <Link
                    className="mono"
                    to={`/transaction/${encodeURIComponent(deployment.deploy_id)}`}
                    title={deployment.deploy_id}
                    aria-label={deployment.deploy_id}
                  >
                    {truncateHash(deployment.deploy_id, 10, 8)}
                  </Link>
                  <CopyButton
                    dataToCopy={deployment.deploy_id}
                    label={`Copy deploy ${deployment.deploy_id}`}
                    iconSize={13}
                  />
                </span>
                {deployment.valid_after_block_number != null && (
                  <div className="block-deploy-table__extra">
                    Valid After Block {deployment.valid_after_block_number}
                  </div>
                )}
                {deployment.errored && deployment.error_message && (
                  <div className="text-error block-deploy-table__extra">
                    {deployment.error_message}
                  </div>
                )}
                {deployment.term && (
                  <details className="block-deploy-table__rholang">
                    <summary>View Rholang Code</summary>
                    <pre>{deployment.term}</pre>
                  </details>
                )}
              </td>
              <td>{deploymentTypeLabel(deployment)}</td>
              <td>
                {transfer ? (
                  <>
                    <Party address={transfer.from_address} />
                    <span aria-hidden="true"> → </span>
                    <Party address={transfer.to_address} />
                  </>
                ) : (
                  <Party address={deployment.deployer_address} fallback={deployment.deployer} />
                )}
              </td>
              <td>{deployCost(deployment, decimals)}</td>
              <td className={deployment.errored ? 'text-error' : 'text-success'}>
                {deployment.errored ? 'Failed' : 'Success'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
