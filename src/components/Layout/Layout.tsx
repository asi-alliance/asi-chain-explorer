import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AdvancedSearch from '../AdvancedSearch';
import Logo from '../Logo';
import { useSearchPalette } from '../../hooks/useSearchPalette';
import HeaderNav from './HeaderNav';
import SearchPalette from './SearchPalette';
import styles from './Layout.module.css';

interface LayoutProps {
  children: ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const palette = useSearchPalette();

  return (
    <>
      <header className={styles.header}>
        <Link className={styles.brand} to="/" aria-label="ASI:Chain Block Explorer">
          <Logo size="large" showText />
        </Link>
        <HeaderNav />
        <div className={styles.headerRight}>
          <div className={styles.searchSlot}>
            <AdvancedSearch
              embedded
              placeholder="Search: height, block hash, deploy id, address…"
            />
          </div>
        </div>
      </header>

      <div className="container">
        <main className="fade-in">{children}</main>
      </div>

      {palette.isOpen && (
        <SearchPalette dialogRef={palette.dialogRef} onClose={palette.closePalette} />
      )}
    </>
  );
}
