import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { AlertTriangle, ArrowLeft, CheckCircle2, RefreshCw, Wallet } from 'lucide-react';
import { getPublicConfig } from '../runtimeConfig';
import { isCanary } from '../deployment';
import { compactDecimal, fixedDecimal, formatRaw, groupThousands, validateDecimals } from '../utils/amounts';
import { isVaultAddress } from '../utils/addressPath';
import { getBlockPath } from '../utils/blockPath';
import { CURRENT_TOKEN } from '../utils/constants';
import AddressPendingDeploys from '../components/AddressPendingDeploys';
import AddressTransferHistory, { Direction } from '../components/AddressTransferHistory';
import AddressDeployments from '../components/AddressDeployments';
import CopyButton from '../components/CopyButton';
import '../styles/address.css';

interface BalanceSnapshot {
  amount: string;
  decimals: number;
  hash: string;
  height: number;
}

interface BalanceState {
  balance?: BalanceSnapshot;
  error: string;
  loading: boolean;
  refreshing: boolean;
  updatedAt?: Date;
}

const INITIAL_BALANCE_STATE: BalanceState = { error: '', loading: true, refreshing: false };

const BALANCE_TIMEOUT_MS = 30_000;
const BALANCE_ATTEMPTS = 3;
const BALANCE_RETRY_MS = 1_000;

/**
 * Reads the finalized spendable balance. A refresh keeps the previous snapshot
 * visible while the next one loads and supersedes any read still in flight.
 * Transient failures get up to two retries; a busy indexer still supplies its
 * own delay.
 */
function useAddressBalance(address: string, revision: number): BalanceState {
  const [state, setState] = useState<BalanceState>(INITIAL_BALANCE_STATE);

  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    setState(previous => ({
      ...previous,
      error: '',
      loading: previous.balance === undefined,
      refreshing: previous.balance !== undefined,
    }));

    async function load(attemptsLeft: number, honorBusyDelay: boolean) {
      if (!active) return;
      const controller = new AbortController();
      timeout = setTimeout(() => controller.abort(), BALANCE_TIMEOUT_MS);
      try {
        const base = getPublicConfig().indexerApiUrl.replace(/\/+$/, '');
        const response = await fetch(`${base}/address/${encodeURIComponent(address)}`,
          { signal: controller.signal, cache: 'no-store' });
        if (!active) return;
        if (response.status === 503 && attemptsLeft > 1) {
          const retryAfter = response.headers?.get('Retry-After');
          const delay = honorBusyDelay && retryAfter && /^\d+$/.test(retryAfter) && Number(retryAfter) < 30
            ? Number(retryAfter) * 1000 : BALANCE_RETRY_MS;
          retryTimer = setTimeout(() => { void load(attemptsLeft - 1, false); }, delay);
          return;
        }
        if (response.status === 400) {
          setState(previous => ({ ...previous, error: 'Invalid ASI address.', loading: false, refreshing: false }));
          return;
        }
        if (!response.ok) throw new Error('Balance lookup failed');
        const row = await response.json();
        if (row.address !== address || typeof row.balance !== 'string' ||
            typeof row.block_hash !== 'string' || !/^[0-9a-f]{64}$/i.test(row.block_hash) ||
            !Number.isSafeInteger(row.block_number) || row.block_number < 0) {
          throw new Error('Malformed balance response');
        }
        const decimals = validateDecimals(row.token_decimals);
        const amount = formatRaw(row.balance, decimals);
        if (!active) return;
        setState({
          balance: { amount, decimals, hash: row.block_hash, height: row.block_number },
          error: '',
          loading: false,
          refreshing: false,
          updatedAt: new Date(),
        });
      } catch {
        if (!active) return;
        if (attemptsLeft > 1) {
          retryTimer = setTimeout(() => { void load(attemptsLeft - 1, false); }, BALANCE_RETRY_MS);
          return;
        }
        setState(previous => ({ ...previous, error: 'Balance unavailable.', loading: false, refreshing: false }));
      } finally {
        if (timeout) clearTimeout(timeout);
      }
    }

    void load(BALANCE_ATTEMPTS, true);
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      // Keep the read alive when the page is left. It is idempotent, bounded
      // by its timeout, and the next mount performs its own read.
    };
  }, [address, revision]);

  return state;
}

function AddressView({ address }: { address: string }) {
  const [direction, setDirection] = useState<Direction>('all');
  const [revision, setRevision] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const { balance, error, loading, refreshing, updatedAt } = useAddressBalance(address, revision);
  const busy = loading || refreshing;

  useEffect(() => {
    setExpanded(false);
  }, [address, revision]);

  // A browser may restore this document from its back/forward cache after the
  // balance was last read. Refresh it instead of showing a stale snapshot.
  useEffect(() => {
    const refreshAfterRestore = (event: PageTransitionEvent) => {
      if (event.persisted) setRevision(value => value + 1);
    };
    window.addEventListener('pageshow', refreshAfterRestore);
    return () => window.removeEventListener('pageshow', refreshAfterRestore);
  }, []);

  const compactBalance = balance ? compactDecimal(balance.amount) : '';
  const fullBalanceText = balance ? groupThousands(fixedDecimal(balance.amount, balance.decimals)) : '';
  const fullBalance = balance ? `${fullBalanceText} ${CURRENT_TOKEN}` : '';
  const copyBalance = balance ? fixedDecimal(balance.amount, balance.decimals) : '';
  const visibleBalance = expanded ? fullBalance : `${compactBalance} ${CURRENT_TOKEN}`;
  return (
    <div className="address-page">
      <nav className="address-breadcrumb" aria-label="Breadcrumb">
        <Link to="/"><ArrowLeft size={14} aria-hidden="true" /> Explorer</Link>
        <span aria-hidden="true">/</span>
        <span className="address-breadcrumb__current" aria-current="page">Wallet address</span>
      </nav>

      <header className="asi-card address-hero">
        <div className="address-hero__main">
          <span className="address-hero__icon"><Wallet size={24} aria-hidden="true" /></span>
          <div className="address-hero__text">
            <h1>Wallet address</h1>
            <p className="address-hero__subtitle">
              {isCanary() ? 'Finalized balance and indexed deploys on ASI Chain.' : 'Finalized balance and indexed transfer history on ASI Chain.'}
            </p>
            <div className="address-chip">
              <code>{address}</code>
              <CopyButton dataToCopy={address} label="Copy wallet address" className="address-copy" />
            </div>
          </div>
        </div>
        <div className="address-hero__actions">
          <button type="button" className="btn btn-secondary address-refresh"
            onClick={() => setRevision(value => value + 1)} aria-busy={busy}>
            <RefreshCw size={16} className={busy ? 'spin' : undefined} aria-hidden="true" />
            Refresh
          </button>
          <span className="address-updated" aria-live="polite">
            {updatedAt ? `Balance updated ${format(updatedAt, 'HH:mm:ss')}` : loading ? 'Loading balance…' : 'Not updated'}
          </span>
        </div>
      </header>

      <section className="asi-card address-balance" aria-labelledby="balance-heading" aria-busy={busy}>
        <div>
          <h2 id="balance-heading" className="address-label">Spendable balance</h2>
          {error && (
            <div className="address-alert" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{error}</span>
              <button type="button" className="btn btn-secondary address-retry"
                onClick={() => setRevision(value => value + 1)}>Retry</button>
            </div>
          )}
          {balance ? (
            <div className="address-balance__value">
              <button
                type="button"
                className="address-balance__toggle"
                onClick={() => setExpanded(value => !value)}
                aria-expanded={expanded}
                title={expanded ? 'Show compact balance' : 'Show full balance'}
              >
                {visibleBalance}
              </button>
              {expanded && (
                <CopyButton
                  dataToCopy={copyBalance}
                  label="Copy exact balance"
                  toastMessage="Balance copied"
                  iconSize={15}
                  className="address-balance__copy"
                />
              )}
            </div>
          ) : loading ? (
            <>
              <span className="address-skeleton" aria-hidden="true" />
              <p className="address-loading" role="status">
                <span className="loading" aria-hidden="true" /> Loading balance…
              </p>
            </>
          ) : null}
          {balance && (
            <p className="address-foot">
              {error ? 'Last loaded at' : 'Finalized in'} block{' '}
              <Link to={getBlockPath(balance.hash)}>#{balance.height}</Link>
            </p>
          )}
        </div>
        <div className="address-balance__side">
          <p className="address-label">Source</p>
          <p className="address-source">
            <CheckCircle2 size={16} className="text-success" aria-hidden="true" />
            {isCanary() ? 'Finalized native wallet' : 'Indexer finalized state'}
          </p>
          <p className="address-note">
            {isCanary()
              ? 'The Indexer reads the native wallet at the finalized block. The balance includes changes missing from transfer history.'
              : 'Only finalized transfers are included in this balance. Pending or unfinalized transfers are not counted.'}
          </p>
        </div>
      </section>

      <AddressPendingDeploys address={address} />

      {isCanary() ? (
        <section className="asi-card">
          <h2>Transfer history</h2>
          <p>Native transfers after genesis are unavailable. A deploy included in a block may still be awaiting settlement.</p>
        </section>
      ) : (
        <AddressTransferHistory key={`history-${revision}`} address={address} balanceHeight={balance?.height}
          direction={direction} onDirectionChange={setDirection} />
      )}

      <AddressDeployments key={`deployments-${address}-${revision}`} address={address} />
    </div>
  );
}

export default function AddressPage() {
  const { address = '' } = useParams();
  if (!isVaultAddress(address)) {
    return (
      <section className="asi-card address-invalid">
        <AlertTriangle size={40} aria-hidden="true" />
        <h1>Wallet address</h1>
        <p role="alert">Invalid ASI address.</p>
        <Link to="/" className="btn btn-secondary">Back to home</Link>
      </section>
    );
  }
  return <AddressView key={address} address={address} />;
}
