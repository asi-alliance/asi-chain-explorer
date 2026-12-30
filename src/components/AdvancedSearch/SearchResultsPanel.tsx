import { Link } from 'react-router-dom';
import FromLink from '../FromLink';
import { addressPath } from '../../utils/addressPath';
import { formatLocalTime } from '../../utils/time';
import { UNVERIFIED_TRANSFER_TITLE } from '../../utils/transferStatus';
import {
  groupResults,
  optionId,
  relativeTime,
  searchPageUrl,
  shortId,
  type QuickResult,
  type ResultGroup,
} from '../../utils/quickSearch';
import type { RecentSearch } from '../../hooks/useRecentSearches';
import styles from './AdvancedSearch.module.css';

interface SearchResultsPanelProps {
  variant?: 'header' | 'palette' | 'page';
  trimmed: string;
  wallet: boolean;
  tooShort: boolean;
  loading: boolean;
  error: Error | null;
  results: QuickResult[];
  activeIndex: number;
  showRecent: boolean;
  recent: RecentSearch[];
  onActiveIndex: (index: number) => void;
  onRememberQuery: () => void;
  onRetry: () => void;
  onClearRecent: () => void;
  onPickRecent: (query: string) => void;
  onClose: () => void;
  onNavigate?: () => void;
}

function rowClass(active: boolean, isDefault: boolean) {
  return `${styles.row} ${active || isDefault ? styles.isActive : ''}`.trim();
}

function joinClass(...parts: Array<string | false | undefined>) {
  return parts.filter(Boolean).join(' ');
}

export default function SearchResultsPanel({
  variant = 'header',
  trimmed,
  wallet,
  tooShort,
  loading,
  error,
  results,
  activeIndex,
  showRecent,
  recent,
  onActiveIndex,
  onRememberQuery,
  onRetry,
  onClearRecent,
  onPickRecent,
  onClose,
  onNavigate,
}: SearchResultsPanelProps) {
  const groups = groupResults(results);
  const heightResult = groups.find((group) => group.key === 'height')?.items[0];
  const listedGroups = groups.filter((group) => group.key !== 'height');
  const visibleResults = groups.flatMap((group) => group.items);
  const defaultActive = activeIndex < 0;
  const showIdleHint = !trimmed && !wallet;
  const showFooter = Boolean(trimmed) && !wallet && !tooShort && !loading && !error;
  const searchUrl = searchPageUrl(trimmed);

  const rememberAndLeave = () => {
    onRememberQuery();
    onNavigate?.();
    onClose();
  };

  return (
    <div
      id="asi-search-results"
      className={joinClass(
        styles.panel,
        variant === 'palette' && styles.panelPalette,
        variant === 'page' && styles.panelPage,
      )}
    >
      <div className={styles.scroll}>
        {wallet && (
          <section className={styles.group}>
            <div className={styles.groupHead}>
              <span>Addresses · 1</span>
            </div>
            <FromLink
              className={rowClass(false, defaultActive)}
              to={addressPath(trimmed)}
              aria-label={`Wallet address ${trimmed}`}
              onClick={() => {
                onRememberQuery();
                onClose();
                onNavigate?.();
              }}
            >
              <span className={styles.title} title={trimmed}>
                {shortId(trimmed, 8, 4)}
              </span>
              <span className={styles.meta}>Wallet address</span>
            </FromLink>
          </section>
        )}

        {!wallet && loading && (
          <div className={styles.skeletons} aria-hidden="true">
            {[0, 1, 2].map((row) => (
              <div className={styles.skeleton} key={row}>
                <span className={styles.skeletonLines}>
                  <span className={styles.skeletonBarStart} />
                  <span className={styles.skeletonBarEnd} />
                </span>
              </div>
            ))}
          </div>
        )}

        {!wallet && !loading && error && (
          <div className={styles.state} role="alert">
            <p className={styles.stateTitle}>Search is temporarily unavailable.</p>
            <p className={styles.stateText}>Check your connection and try again.</p>
            <button type="button" className={styles.retry} onClick={onRetry}>
              Try again
            </button>
          </div>
        )}

        {!wallet && !loading && !error && tooShort && (
          <div className={styles.state}>
            <p className={styles.stateTitle}>Keep typing…</p>
            <p className={styles.stateText}>Enter at least 2 characters, or a block height.</p>
          </div>
        )}

        {!wallet && !loading && !error && !tooShort && trimmed && results.length === 0 && (
          <div className={styles.state}>
            <p className={styles.stateText}>No matches. Check the height or identifier.</p>
          </div>
        )}

        {!wallet && !loading && !error && results.length > 0 && (
          <div className={styles.list} role="listbox" aria-label="Search results">
            {heightResult && (
              <FromLink
                id={optionId(heightResult)}
                className={`${styles.height} ${
                  activeIndex === 0 || (defaultActive && visibleResults[0] === heightResult)
                    ? styles.isActive
                    : ''
                }`}
                to={heightResult.path}
                role="option"
                aria-selected={activeIndex === 0}
                tabIndex={-1}
                onMouseEnter={() => onActiveIndex(0)}
                onClick={() => {
                  onRememberQuery();
                  onClose();
                  onNavigate?.();
                }}
              >
                {heightResult.title}
              </FromLink>
            )}
            {listedGroups.map((group) => (
              <SearchResultGroup
                key={group.key}
                group={group}
                trimmed={trimmed}
                visibleResults={visibleResults}
                activeIndex={activeIndex}
                defaultActive={defaultActive}
                heightResult={heightResult}
                onActiveIndex={onActiveIndex}
                onRememberQuery={onRememberQuery}
                onClose={onClose}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        )}

        {showRecent && !trimmed && recent.length > 0 && (
          <div className={styles.recent}>
            <div className={styles.recentHead}>
              <span>Recent searches</span>
              <button type="button" className={styles.recentClear} onClick={onClearRecent}>
                Clear
              </button>
            </div>
            {recent.map((item) => (
              <button
                key={`${item.query}-${item.at}`}
                type="button"
                className={styles.recentItem}
                onClick={() => onPickRecent(item.query)}
              >
                {item.query}
              </button>
            ))}
          </div>
        )}

        {showIdleHint && !loading && !error && !(showRecent && recent.length > 0) && (
          <div className={`${styles.state} ${styles.stateIdle}`}>
            <p className={styles.stateTitle}>Search the chain</p>
            <p className={styles.stateText}>
              Block height or hash, transaction ID, or wallet address.
            </p>
            <p className={styles.examples}>
              <code className={styles.example}>12345</code> ·{' '}
              <code className={styles.example}>0ab3…cdef</code> ·{' '}
              <code className={styles.example}>1111…</code>
            </p>
          </div>
        )}
      </div>

      {showFooter && (
        <div className={styles.footer}>
          <span className={styles.keys} aria-hidden="true">
            {results.length > 0 && (
              <>
                <kbd className={styles.key}>↑</kbd>
                <kbd className={styles.key}>↓</kbd> navigate <kbd className={styles.key}>↵</kbd>{' '}
                open
              </>
            )}
            <kbd className={styles.key}>esc</kbd> close
          </span>
          <Link className={styles.all} to={searchUrl} onClick={rememberAndLeave}>
            See all results
          </Link>
        </div>
      )}
    </div>
  );
}

function SearchResultGroup({
  group,
  trimmed,
  visibleResults,
  activeIndex,
  defaultActive,
  heightResult,
  onActiveIndex,
  onRememberQuery,
  onClose,
  onNavigate,
}: {
  group: ResultGroup;
  trimmed: string;
  visibleResults: QuickResult[];
  activeIndex: number;
  defaultActive: boolean;
  heightResult?: QuickResult;
  onActiveIndex: (index: number) => void;
  onRememberQuery: () => void;
  onClose: () => void;
  onNavigate?: () => void;
}) {
  return (
    <div className={styles.group} role="group" aria-labelledby={`asi-search-group-${group.key}`}>
      <div className={styles.groupHead} id={`asi-search-group-${group.key}`}>
        <span>
          {group.label} · {group.total}
        </span>
        {group.truncated && group.searchType && (
          <Link
            className={styles.more}
            to={searchPageUrl(trimmed, group.searchType)}
            onClick={() => {
              onRememberQuery();
              onNavigate?.();
              onClose();
            }}
          >
            View all
          </Link>
        )}
      </div>
      {group.items.map((result) => {
        const index = visibleResults.indexOf(result);
        const active = index === activeIndex;
        const isDefault = defaultActive && index === 0 && !heightResult;
        return (
          <FromLink
            key={result.key}
            id={optionId(result)}
            className={rowClass(active, isDefault)}
            to={result.path}
            role="option"
            title={result.tooltip ?? result.title}
            aria-label={[result.tooltip ?? result.title, result.meta].filter(Boolean).join('. ')}
            aria-selected={active}
            tabIndex={-1}
            onMouseEnter={() => onActiveIndex(index)}
            onClick={() => {
              onRememberQuery();
              onClose();
              onNavigate?.();
            }}
          >
            <span className={styles.title}>{result.title}</span>
            <span className={styles.meta} title={result.meta}>
              {result.meta}
              {result.timestamp > 0 && (
                <time
                  className={styles.srOnly}
                  dateTime={new Date(result.timestamp).toISOString()}
                  title={formatLocalTime(result.timestamp)}
                >
                  {result.genesis ? 'Genesis' : relativeTime(result.timestamp)}
                </time>
              )}
            </span>
            {result.status === 'unverified' && (
              <span
                className={`${styles.badge} ${styles.badgeUnverified}`}
                title={UNVERIFIED_TRANSFER_TITLE}
              >
                Unverified
              </span>
            )}
          </FromLink>
        );
      })}
    </div>
  );
}
