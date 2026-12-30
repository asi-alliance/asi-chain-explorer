import { Link, useLocation } from 'react-router-dom';
import styles from './Layout.module.css';

const NAVIGATION = [
  { name: 'Blocks', href: '/' },
  { name: 'Validators', href: '/validators' },
];

function isValidatorsPath(pathname: string) {
  return pathname.startsWith('/validators') || pathname.startsWith('/validator-history');
}

function isActive(href: string, pathname: string) {
  if (href === '/') return !isValidatorsPath(pathname);
  return pathname.startsWith(href);
}

export default function HeaderNav() {
  const { pathname } = useLocation();

  return (
    <nav className={styles.tabs} aria-label="Primary">
      {NAVIGATION.map((item) => {
        const active = isActive(item.href, pathname);
        return (
          <Link
            key={item.name}
            to={item.href}
            className={`${styles.tab} ${active ? styles.tabActive : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            {item.name}
          </Link>
        );
      })}
    </nav>
  );
}
