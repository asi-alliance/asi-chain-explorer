import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import FromLink from '../FromLink';
import { useFromNav } from '../../hooks/useFromNav';
import { crumbLabel, crumbTarget } from '../../utils/fromNav';
import styles from './Breadcrumb.module.css';

export interface BreadcrumbItem {
  label: ReactNode;
  to?: string;
}

interface BreadcrumbProps {
  items?: BreadcrumbItem[];
  fallback?: string;
}

export default function Breadcrumb({ items = [], fallback = '/' }: BreadcrumbProps) {
  const { from } = useFromNav();
  const target = crumbTarget(from, fallback);

  return (
    <nav className={styles.crumb} aria-label="Breadcrumb">
      <Link className={styles.link} to={target}>
        {crumbLabel(target)}
      </Link>
      {items.map((item, index) => (
        <span className={styles.segment} key={`${index}-${String(item.label)}`}>
          <span aria-hidden="true">/</span>
          {item.to ? (
            <FromLink className={styles.link} to={item.to}>
              {item.label}
            </FromLink>
          ) : (
            <span
              className={styles.current}
              aria-current={index === items.length - 1 ? 'page' : undefined}
            >
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}
