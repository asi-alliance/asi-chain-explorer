import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useFromNav } from '../../hooks/useFromNav';
import { useQuickSearch } from '../../hooks/useQuickSearch';
import { useRecentSearches } from '../../hooks/useRecentSearches';
import { addressPath } from '../../utils/addressPath';
import {
  SEARCH_PLACEHOLDER,
  groupResults,
  optionId,
  searchPageUrl,
  type QuickResult,
} from '../../utils/quickSearch';
import SearchResultsPanel from './SearchResultsPanel';
import styles from './AdvancedSearch.module.css';

interface AdvancedSearchProps {
  placeholder?: string;
  variant?: 'header' | 'palette' | 'page';
  autoFocus?: boolean;
  showRecent?: boolean;
  onNavigate?: () => void;
  className?: string;
}

function joinClass(...parts: Array<string | false | undefined>) {
  return parts.filter(Boolean).join(' ');
}

export default function AdvancedSearch({
  placeholder = SEARCH_PLACEHOLDER,
  variant = 'header',
  autoFocus = false,
  showRecent = false,
  onNavigate,
  className,
}: AdvancedSearchProps) {
  const navigate = useNavigate();
  const { go } = useFromNav();
  const search = useQuickSearch();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const { recent, add: addRecent, clear: clearRecent } = useRecentSearches();

  const groups = useMemo(() => groupResults(search.results), [search.results]);
  const visibleResults = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const activeResult = activeIndex >= 0 ? visibleResults[activeIndex] : undefined;
  const searchUrl = searchPageUrl(search.trimmed);
  const shortcut = useMemo(() => {
    if (typeof navigator === 'undefined') return 'Ctrl K';
    return /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';
  }, []);

  const close = () => {
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const rememberQuery = () => addRecent(search.trimmed);

  const openResult = (result: QuickResult) => {
    rememberQuery();
    close();
    onNavigate?.();
    go(result.path);
  };

  const openSearchPage = () => {
    if (!search.trimmed) return;
    rememberQuery();
    close();
    onNavigate?.();
    navigate(searchUrl);
  };

  useEffect(() => {
    setActiveIndex(-1);
  }, [search.results]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsidePress = (event: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsidePress);
    document.addEventListener('touchstart', closeOnOutsidePress);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsidePress);
      document.removeEventListener('touchstart', closeOnOutsidePress);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!autoFocus) return;
    inputRef.current?.focus();
    setIsOpen(true);
  }, [autoFocus]);

  useEffect(() => {
    if (!activeResult) return;
    document.getElementById(optionId(activeResult))?.scrollIntoView?.({ block: 'nearest' });
  }, [activeResult]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        close();
      }
      return;
    }

    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      openSearchPage();
      return;
    }

    if (search.wallet && event.key === 'Enter') {
      event.preventDefault();
      rememberQuery();
      close();
      onNavigate?.();
      go(addressPath(search.trimmed));
      return;
    }

    if (!isOpen) {
      if (event.key === 'ArrowDown' && search.trimmed) {
        event.preventDefault();
        setIsOpen(true);
      } else if (event.key === 'Enter' && search.trimmed) {
        event.preventDefault();
        openSearchPage();
      }
      return;
    }

    if (!visibleResults.length) {
      if (event.key === 'Enter' && search.trimmed) {
        event.preventDefault();
        openSearchPage();
      }
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActiveIndex((current) => (current < visibleResults.length - 1 ? current + 1 : current));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActiveIndex((current) => (current > 0 ? current - 1 : -1));
        break;
      case 'Home':
        event.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        event.preventDefault();
        setActiveIndex(visibleResults.length - 1);
        break;
      case 'Enter':
        event.preventDefault();
        openResult(activeResult ?? visibleResults[0]);
        break;
    }
  };

  const clear = () => {
    search.reset();
    close();
    inputRef.current?.focus();
  };

  const rootClass = joinClass(styles.search, className);
  const fieldClass = joinClass(styles.field, variant === 'palette' && styles.fieldPalette);
  const inputClass = joinClass(
    styles.input,
    Boolean(search.query) && styles.hasClear,
    variant === 'palette' && styles.inputPalette,
    variant === 'page' && styles.inputPage,
  );

  return (
    <div
      ref={containerRef}
      className={rootClass}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && !event.currentTarget.contains(next)) close();
      }}
    >
      <div className={fieldClass} onClick={() => inputRef.current?.focus()}>
        <Search className={styles.leading} size={16} aria-hidden="true" />
        <input
          ref={inputRef}
          className={inputClass}
          type="search"
          role="combobox"
          aria-label="Search blocks, transactions, and wallet addresses"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={isOpen ? 'asi-search-results' : undefined}
          aria-activedescendant={activeResult ? optionId(activeResult) : undefined}
          placeholder={placeholder}
          title={placeholder}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          value={search.query}
          onChange={(event) => {
            search.setQuery(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
        />

        <div className={styles.actions}>
          {search.loading && <span className={`loading ${styles.spinner}`} aria-hidden="true" />}
          {!search.query && !isOpen && variant === 'palette' && (
            <kbd className={styles.kbd} aria-hidden="true">
              {shortcut}
            </kbd>
          )}
          {search.query && (
            <button
              type="button"
              className={styles.clear}
              aria-label="Clear search"
              onClick={clear}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <p className={styles.srOnly} role="status" aria-live="polite">
        {search.loading
          ? 'Searching'
          : search.error
            ? 'Search is temporarily unavailable'
            : search.trimmed && !search.wallet
              ? search.results.length
                ? `${search.results.length} result${search.results.length === 1 ? '' : 's'}`
                : 'No results'
              : ''}
      </p>

      {isOpen && (
        <SearchResultsPanel
          variant={variant}
          trimmed={search.trimmed}
          wallet={search.wallet}
          tooShort={search.tooShort}
          loading={search.loading}
          error={search.error}
          results={search.results}
          activeIndex={activeIndex}
          showRecent={showRecent}
          recent={recent}
          onActiveIndex={setActiveIndex}
          onRememberQuery={rememberQuery}
          onRetry={() => void search.runSearch(search.trimmed)}
          onClearRecent={clearRecent}
          onPickRecent={(query) => {
            search.setQuery(query);
            setIsOpen(true);
            inputRef.current?.focus();
          }}
          onClose={close}
          onNavigate={onNavigate}
        />
      )}
    </div>
  );
}
