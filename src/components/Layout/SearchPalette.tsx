import type { RefObject } from 'react';
import AdvancedSearch from '../AdvancedSearch';
import styles from './Layout.module.css';

interface SearchPaletteProps {
  dialogRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
}

export default function SearchPalette({ dialogRef, onClose }: SearchPaletteProps) {
  return (
    <div
      className={styles.palette}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={styles.paletteDialog}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Search the chain"
      >
        <div className={styles.paletteTop}>
          <AdvancedSearch
            variant="palette"
            autoFocus
            showRecent
            onNavigate={onClose}
            placeholder="Search: height, block hash, deploy id, address…"
          />
          <button type="button" className={styles.paletteClose} onClick={onClose}>
            Close
          </button>
        </div>
        <p className={styles.paletteHint}>
          <kbd>Esc</kbd> close · <kbd>↵</kbd> open · <kbd>Ctrl K</kbd> toggle
        </p>
      </div>
    </div>
  );
}
