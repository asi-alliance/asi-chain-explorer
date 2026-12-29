import { Block, BlockParent, NeighbourBlock } from '../types';
import { blockHeight } from './blockHeight';
import { getParentHashes } from './blockParent';

export const DAG_VISIBLE_LIMIT = 3;

export interface DagNeighbour {
  hash: string;
  height: string | null;
  parentIndex: number;
  isPrimaryLink: boolean;
  proposer?: string;
  timestamp?: string | number;
  finalizationStatus?: string;
}

export interface CollapsedNeighbours {
  visible: DagNeighbour[];
  hidden: DagNeighbour[];
  total: number;
}

function heightText(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === '') return null;
  return String(value);
}

function neighbourFromLink(
  hash: string,
  parentIndex: number,
  neighbour: NeighbourBlock | null | undefined,
): DagNeighbour {
  return {
    hash,
    height: heightText(neighbour?.block_number),
    parentIndex,
    isPrimaryLink: parentIndex === 0,
    proposer: neighbour?.proposer,
    timestamp: neighbour?.timestamp,
    finalizationStatus: neighbour?.finalization_status,
  };
}

function compareChildNeighbours(left: BlockParent, right: BlockParent): number {
  const leftHeight = blockHeight(left.child_block?.block_number);
  const rightHeight = blockHeight(right.child_block?.block_number);
  if (leftHeight !== null && rightHeight !== null && leftHeight !== rightHeight) {
    return leftHeight < rightHeight ? -1 : 1;
  }
  if (leftHeight === null && rightHeight !== null) return 1;
  if (rightHeight === null && leftHeight !== null) return -1;
  return (left.block_hash || '').localeCompare(right.block_hash || '');
}

export function listParentNeighbours(block?: Block | null): DagNeighbour[] {
  if (!block) return [];
  if (block.parent_links && block.parent_links.length > 0) {
    return [...block.parent_links]
      .sort((a, b) => a.parent_index - b.parent_index)
      .map((link: BlockParent) =>
        neighbourFromLink(link.parent_hash, link.parent_index, link.parent_block),
      );
  }
  return getParentHashes(block).map((hash, index) => neighbourFromLink(hash, index, null));
}

export function listChildNeighbours(block?: Block | null): DagNeighbour[] {
  if (!block?.child_links?.length) return [];
  return [...block.child_links]
    .sort(compareChildNeighbours)
    .map((link) =>
      neighbourFromLink(link.block_hash || '', link.parent_index ?? 0, link.child_block),
    )
    .filter((node) => node.hash);
}

export function collapseNeighbours(
  neighbours: DagNeighbour[],
  expanded: boolean,
  limit: number = DAG_VISIBLE_LIMIT,
): CollapsedNeighbours {
  if (expanded || neighbours.length <= limit) {
    return { visible: neighbours, hidden: [], total: neighbours.length };
  }
  return {
    visible: neighbours.slice(0, limit),
    hidden: neighbours.slice(limit),
    total: neighbours.length,
  };
}

export function parentEmptyLabel(block: Block, parentCount: number): string {
  if (parentCount > 0) return 'None indexed';
  return String(block.block_number) === '0' ? 'Genesis' : 'None indexed';
}
