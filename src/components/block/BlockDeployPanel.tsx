import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Block, Deployment } from '../../types';
import { CURRENT_TOKEN } from '../../utils/constants';
import { formatRaw } from '../../utils/amounts';
import { deployFee } from '../../utils/deployFee';
import { truncateHash } from '../../utils/blockDisplay';
import {
  classifyDeployments,
  DeployTab,
  deploymentTypeLabel,
} from '../../utils/deployTabs';
import WalletAddressLink from '../WalletAddressLink';

interface BlockDeployPanelProps {
  block: Block;
}

function deployCost(deployment: Deployment, decimals?: number): string {
  const fee = deployFee(deployment.phlo_cost, deployment.phlo_price, decimals);
  return fee ? `${fee.display} ${CURRENT_TOKEN}` : 'N/A';
}

function Party({ address, fallback }: { address?: string; fallback?: string }) {
  if (address) return <WalletAddressLink address={address} short />;
  if (fallback) return <span className="mono" title={fallback}>{truncateHash(fallback, 8, 6)}</span>;
  return <span>N/A</span>;
}

function DeployRows({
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
                <Link
                  className="mono"
                  to={`/transaction/${encodeURIComponent(deployment.deploy_id)}`}
                  title={deployment.deploy_id}
                >
                  {deployment.deploy_id}
                </Link>
                {deployment.valid_after_block_number != null && (
                  <div className="block-deploy-table__extra">
                    Valid After Block {deployment.valid_after_block_number}
                  </div>
                )}
                {deployment.errored && deployment.error_message && (
                  <div className="text-error block-deploy-table__extra">{deployment.error_message}</div>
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

function BondsTable({ block }: { block: Block }) {
  const bonds = block.bonds_map ?? [];
  return (
    <section>
      <h2>Validator Bonds Map</h2>
      <p className="text-muted mb-2">Current bond stakes for {bonds.length} validators</p>
      <table>
        <thead>
          <tr>
            <th>Validator</th>
            <th>Stake</th>
          </tr>
        </thead>
        <tbody>
          {bonds.map((bond, index) => (
            <tr key={`${bond.validator}-${index}`}>
              <td className="mono">{bond.validator}</td>
              <td>{formatRaw(bond.stake, block.token_decimals)} {CURRENT_TOKEN}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function JustificationsTable({ block }: { block: Block }) {
  const justifications = block.justifications ?? [];
  return (
    <section>
      <h2>Block Justifications</h2>
      <p className="text-muted mb-2">{justifications.length} justifications from validators</p>
      <table>
        <thead>
          <tr>
            <th>Validator</th>
            <th>Latest Block Hash</th>
          </tr>
        </thead>
        <tbody>
          {justifications.map((justification, index) => (
            <tr key={index}>
              <td className="mono">
                {justification.validator ? truncateHash(justification.validator, 20, 20) : 'N/A'}
              </td>
              <td className="mono">
                {justification.latestBlockHash
                  ? truncateHash(justification.latestBlockHash, 20, 20)
                  : 'N/A'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function BlockDeployPanel({ block }: BlockDeployPanelProps) {
  const classified = useMemo(() => classifyDeployments(block.deployments), [block.deployments]);
  const tabs = useMemo(() => {
    const items: Array<{ id: DeployTab; label: string }> = [
      { id: 'deploys', label: `Deploys (${classified.deploys.length})` },
      { id: 'system', label: `System (${classified.system.length})` },
      { id: 'failed', label: `Failed (${classified.failed.length})` },
    ];
    if ((block.justifications?.length ?? 0) > 0) {
      items.push({ id: 'justifications', label: `Justifications (${block.justifications?.length})` });
    }
    if ((block.bonds_map?.length ?? 0) > 0) {
      items.push({ id: 'bonds', label: `Bonds map (${block.bonds_map?.length})` });
    }
    return items;
  }, [block.bonds_map, block.justifications, classified]);

  const defaultTab: DeployTab = classified.deploys.length
    ? 'deploys'
    : classified.system.length
      ? 'system'
      : classified.failed.length
        ? 'failed'
        : (block.justifications?.length ?? 0) > 0
          ? 'justifications'
          : (block.bonds_map?.length ?? 0) > 0
            ? 'bonds'
            : 'deploys';
  const [active, setActive] = useState<DeployTab>(defaultTab);
  const current = tabs.some((tab) => tab.id === active) ? active : defaultTab;

  return (
    <section className="asi-card block-deploy-panel">
      <div className="block-tabs" role="tablist" aria-label="Block contents">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={current === tab.id}
            className={current === tab.id ? 'is-active' : ''}
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {current === 'deploys' && <DeployRows deployments={classified.deploys} decimals={block.token_decimals} />}
        {current === 'system' && <DeployRows deployments={classified.system} decimals={block.token_decimals} />}
        {current === 'failed' && <DeployRows deployments={classified.failed} decimals={block.token_decimals} />}
        {current === 'justifications' && <JustificationsTable block={block} />}
        {current === 'bonds' && <BondsTable block={block} />}
      </div>
    </section>
  );
}
