import { KeyboardEvent, useMemo, useState } from 'react';
import { Block } from '../../types';
import { classifyDeployments, DeployTab } from '../../utils/deployTabs';
import DeployRows from './DeployRows';
import BondsTable from './BondsTable';
import JustificationsTable from './JustificationsTable';

interface BlockDeployPanelProps {
  block: Block;
  loadedCount: number;
  totalCount: number;
  loading: boolean;
  error: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
}

export default function BlockDeployPanel({
  block,
  loadedCount,
  totalCount,
  loading,
  error,
  hasMore,
  onLoadMore,
}: BlockDeployPanelProps) {
  const classified = useMemo(() => classifyDeployments(block.deployments), [block.deployments]);
  const tabs = useMemo(() => {
    const items: Array<{ id: DeployTab; label: string }> = [
      { id: 'deploys', label: `Deploys (${classified.deploys.length})` },
      { id: 'system', label: `System (${classified.system.length})` },
      { id: 'failed', label: `Rejected (${classified.failed.length})` },
    ];
    if ((block.justifications?.length ?? 0) > 0) {
      items.push({
        id: 'justifications',
        label: `Justifications (${block.justifications?.length})`,
      });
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
  const [active, setActive] = useState<DeployTab | null>(null);
  const current = active && tabs.some((tab) => tab.id === active) ? active : defaultTab;
  const panelId = `block-deploy-panel-${block.block_hash}`;

  const moveTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const index = tabs.findIndex((tab) => tab.id === current);
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    setActive(next.id);
  };

  return (
    <section className="asi-card block-deploy-panel">
      <div className="block-tabs" role="tablist" aria-label="Block contents" onKeyDown={moveTab}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`block-tab-${tab.id}`}
            aria-controls={panelId}
            aria-selected={current === tab.id}
            tabIndex={current === tab.id ? 0 : -1}
            className={current === tab.id ? 'is-active' : ''}
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={`block-tab-${current}`}>
        {(current === 'justifications' || current === 'bonds') && (
          <>
            {current === 'justifications' && <JustificationsTable block={block} />}
            {current === 'bonds' && <BondsTable block={block} />}
          </>
        )}
        {current !== 'justifications' && current !== 'bonds' && (
          <>
            {loading && loadedCount === 0 ? (
              <p className="text-muted">Loading deployments...</p>
            ) : error && loadedCount === 0 ? (
              <p className="text-muted">Deployments for this block are unavailable.</p>
            ) : (
              <>
                {current === 'deploys' && (
                  <DeployRows deployments={classified.deploys} decimals={block.token_decimals} />
                )}
                {current === 'system' && (
                  <DeployRows deployments={classified.system} decimals={block.token_decimals} />
                )}
                {current === 'failed' && (
                  <>
                    <p className="text-muted mb-2">
                      Included deployments that failed during execution.
                    </p>
                    <DeployRows deployments={classified.failed} decimals={block.token_decimals} />
                  </>
                )}
                {loadedCount < totalCount && (
                  <p className="text-muted">
                    Showing {loadedCount} of {totalCount} deployments.
                  </p>
                )}
                {hasMore && (
                  <button type="button" className="btn btn-secondary" onClick={onLoadMore}>
                    Load more deployments
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
