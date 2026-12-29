import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Block } from '../../types';
import { getBlockPath } from '../../utils/blockPath';
import { truncateHash } from '../../utils/blockDisplay';
import {
  collapseNeighbours,
  DagNeighbour,
  listChildNeighbours,
  listParentNeighbours,
} from '../../utils/dagNeighbourhood';

interface DagNeighbourhoodProps {
  block: Block;
}

function NeighbourNode({ node, kind }: { node: DagNeighbour; kind: 'parent' | 'child' }) {
  const linkLabel = node.isMainLink
    ? `Primary ${kind} link`
    : `Secondary ${kind} link`;
  return (
    <Link
      className={`dag-node dag-node--${kind}${node.isMainLink ? ' is-primary' : ' is-secondary'}`}
      to={getBlockPath(node.hash)}
      title={node.hash}
    >
      <span className="dag-node__kind">{linkLabel}</span>
      <span className="dag-node__hash mono">{truncateHash(node.hash)}</span>
      <span className="dag-node__height">
        {node.height === null ? 'Height unknown' : `#${node.height}`}
      </span>
    </Link>
  );
}

function NeighbourColumn({
  title,
  heightLabel,
  nodes,
  kind,
  empty,
}: {
  title: string;
  heightLabel: string;
  nodes: DagNeighbour[];
  kind: 'parent' | 'child';
  empty: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const collapsed = collapseNeighbours(nodes, expanded);
  return (
    <div className="dag-column">
      <p className="dag-column__label">{title}</p>
      <p className="dag-column__height">{heightLabel}</p>
      {collapsed.visible.length === 0 ? (
        <p className="dag-column__empty">{empty}</p>
      ) : (
        <div className="dag-column__nodes">
          {collapsed.visible.map((node) => (
            <NeighbourNode key={node.hash} node={node} kind={kind} />
          ))}
        </div>
      )}
      {collapsed.hidden.length > 0 && (
        <button type="button" className="btn btn-secondary dag-column__more" onClick={() => setExpanded(true)}>
          Show all {collapsed.total} {kind === 'parent' ? 'parents' : 'children'}
        </button>
      )}
    </div>
  );
}

export default function DagNeighbourhood({ block }: DagNeighbourhoodProps) {
  const parents = listParentNeighbours(block);
  const children = listChildNeighbours(block);
  const height = String(block.block_number);
  const parentHeights = [...new Set(parents.map((node) => node.height).filter(Boolean))];
  const childHeights = [...new Set(children.map((node) => node.height).filter(Boolean))];

  return (
    <section className="asi-card dag-neighbourhood" aria-labelledby="dag-neighbourhood-title">
      <h2 id="dag-neighbourhood-title">DAG neighbourhood</h2>
      <div className="dag-neighbourhood__grid">
        <NeighbourColumn
          title="Parents"
          heightLabel={parentHeights.length === 1 ? `#${parentHeights[0]}` : 'Previous'}
          nodes={parents}
          kind="parent"
          empty={parents.length === 0 ? 'Genesis' : 'None indexed'}
        />
        <div className="dag-column dag-column--self">
          <p className="dag-column__label">This block</p>
          <p className="dag-column__height">#{height}</p>
          <div className="dag-node dag-node--self">
            <span className="dag-node__kind">Current</span>
            <span className="dag-node__hash mono" title={block.block_hash}>
              {truncateHash(block.block_hash)}
            </span>
            <span className="dag-node__height">#{height}</span>
          </div>
        </div>
        <NeighbourColumn
          title="Children"
          heightLabel={childHeights.length === 1 ? `#${childHeights[0]}` : 'Next'}
          nodes={children}
          kind="child"
          empty="None indexed"
        />
      </div>
    </section>
  );
}
