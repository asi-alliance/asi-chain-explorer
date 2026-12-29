import { Block } from '../../types';
import BlockLifecyclePanel from './BlockLifecyclePanel';
import BlockAttributesPanel from './BlockAttributesPanel';
import HeightSiblingsPanel from './HeightSiblingsPanel';

interface BlockSidePanelsProps {
  block: Block;
  blockSize?: string | number | null;
  siblings: Block[];
  siblingTotal: number;
  hasMoreSiblings: boolean;
  onLoadMoreSiblings: () => void;
}

export default function BlockSidePanels({
  block,
  blockSize,
  siblings,
  siblingTotal,
  hasMoreSiblings,
  onLoadMoreSiblings,
}: BlockSidePanelsProps) {
  return (
    <aside className="block-side">
      <BlockLifecyclePanel
        timestamp={block.timestamp}
        status={block.finalization_status}
        indexedAt={block.created_at}
      />
      <BlockAttributesPanel block={block} blockSize={blockSize} />
      <HeightSiblingsPanel
        block={block}
        siblings={siblings}
        siblingTotal={siblingTotal}
        hasMoreSiblings={hasMoreSiblings}
        onLoadMoreSiblings={onLoadMoreSiblings}
      />
    </aside>
  );
}
