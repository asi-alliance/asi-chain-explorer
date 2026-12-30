import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import FromLink from './FromLink';
import { formatLocalTime, formatRelativeTime } from '../utils/time';
import { Activity, Clock, Zap, Database, TrendingUp, AlertTriangle, RefreshCw, ArrowUp } from 'lucide-react';
import { useQuery } from '@apollo/client';
import { GET_LATEST_BLOCKS, GET_LATEST_TRANSFERS, GET_LATEST_DEPLOYMENTS } from '../graphql/queries';
import { CURRENT_TOKEN } from '../utils/constants';
import { getBlockPath } from '../utils/blockPath';
import { useNow } from '../hooks/useNow';
import { usePageActive } from '../hooks/usePageActive';

const ACTIVITY_QUERY_LIMIT = 10;
const ACTIVITY_POLL_MS = 10_000;
const NOW_REFRESH_MS = 10_000;

interface ActivityBlock {
  block_number: string | number;
  block_hash?: string;
  proposer?: string;
  timestamp?: string | number;
  deployment_count?: number;
}

interface ActivityTransfer {
  id: string | number;
  deploy_id?: string;
  amount_asi?: string | number;
  from_address?: string;
  to_address?: string;
  created_at?: string;
  timestamp?: string | number;
}

interface ActivityDeployment {
  deploy_id: string;
  deployer?: string;
  deployment_type?: string;
  timestamp?: string | number;
  transfers?: Array<{ id: string | number }>;
}

interface ActivityItem {
  id: string;
  type: 'block' | 'transfer' | 'deployment';
  title: string;
  description: string;
  timestamp: number;
  /** Entity page for this row; null only when the source row has no id. */
  href: string | null;
  ariaLabel: string;
  icon: React.ReactNode;
  color: string;
}

interface RealtimeActivityFeedProps {
  maxItems?: number;
  showConnectionStatus?: boolean;
  compact?: boolean;
  height?: string;
}

function ActivitySkeleton() {
  return (
    <div className="live-activity-skeleton" role="status" aria-label="Loading live activity">
      {Array.from({ length: 4 }, (_, index) => (
        <div className="live-activity-skeleton__row" key={index} aria-hidden="true">
          <span className="skeleton live-activity-skeleton__icon" />
          <span className="live-activity-skeleton__body">
            <span className="skeleton live-activity-skeleton__title" />
            <span className="skeleton live-activity-skeleton__line" />
          </span>
        </div>
      ))}
    </div>
  );
}

function ActivityRow({ activity, compact, now }: { activity: ActivityItem; compact: boolean; now: number }) {
  return (
    <li className={`live-activity__row${compact ? ' live-activity__row--compact' : ''}`}>
      <span
        className="live-activity__icon"
        style={{ color: activity.color, ...(compact ? {} : { backgroundColor: `${activity.color}20` }) }}
        aria-hidden="true"
      >
        {activity.icon}
      </span>
      <div className="live-activity__body">
        {activity.href ? (
          <FromLink
            to={activity.href}
            className="live-activity__title"
            aria-label={activity.ariaLabel}
          >
            {activity.title}
          </FromLink>
        ) : (
          <span className="live-activity__title">{activity.title}</span>
        )}
        <div className="live-activity__description" title={activity.description}>
          {activity.description}
        </div>
        <div className="live-activity__meta">
          <Clock size={compact ? 10 : 12} aria-hidden="true" />
          <span title={formatLocalTime(activity.timestamp)}>
            {activity.timestamp && !isNaN(activity.timestamp)
              ? formatRelativeTime(activity.timestamp, now)
              : 'just now'}
          </span>
          {!compact && (
            <>
              <span aria-hidden="true">•</span>
              <span style={{ color: activity.color }}>
                {activity.type.charAt(0).toUpperCase() + activity.type.slice(1)}
              </span>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

const RealtimeActivityFeed: React.FC<RealtimeActivityFeedProps> = ({
  maxItems = 30,
  showConnectionStatus = true,
  compact = false,
  height = '400px'
}) => {
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [pendingActivities, setPendingActivities] = useState<ActivityItem[] | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const activitiesRef = useRef<ActivityItem[]>([]);
  const now = useNow(NOW_REFRESH_MS);
  const active = usePageActive();
  const pollInterval = active ? ACTIVITY_POLL_MS : 0;

  // Fetch real-time data using GraphQL queries with polling
  const {
    data: blocksData,
    loading: blocksLoading,
    error: blocksError,
    refetch: refetchBlocks,
  } = useQuery<{ blocks: ActivityBlock[] }>(GET_LATEST_BLOCKS, {
    variables: { limit: ACTIVITY_QUERY_LIMIT },
    pollInterval,
  });

  const {
    data: transfersData,
    loading: transfersLoading,
    error: transfersError,
    refetch: refetchTransfers,
  } = useQuery<{ transfers: ActivityTransfer[] }>(GET_LATEST_TRANSFERS, {
    variables: { limit: ACTIVITY_QUERY_LIMIT },
    pollInterval,
  });

  const {
    data: deploymentsData,
    loading: deploymentsLoading,
    error: deploymentsError,
    refetch: refetchDeployments,
  } = useQuery<{ deployments: ActivityDeployment[] }>(GET_LATEST_DEPLOYMENTS, {
    variables: { limit: ACTIVITY_QUERY_LIMIT },
    pollInterval,
  });

  // Memoize the fallbacks: a new [] on every render re-ran the effect below in a loop.
  const blocks = useMemo(() => blocksData?.blocks || [], [blocksData]);
  const transfers = useMemo(() => transfersData?.transfers || [], [transfersData]);
  const deployments = useMemo(() => deploymentsData?.deployments || [], [deploymentsData]);
  const loading = blocksLoading || transfersLoading || deploymentsLoading;
  const hasError = Boolean(blocksError || transfersError || deploymentsError);
  const hasData = blocks.length > 0 || transfers.length > 0 || deployments.length > 0;
  const connectionState = hasError
    ? (hasData ? 'degraded' : 'offline')
    : (loading && !hasData ? 'connecting' : 'live');
  const connectionColor = connectionState === 'live'
    ? '#10b981'
    : connectionState === 'connecting'
      ? '#9ca3af'
      : connectionState === 'degraded'
        ? '#f59e0b'
        : '#ef4444';
  const connectionText = connectionState === 'live'
    ? 'Live'
    : connectionState === 'connecting'
      ? 'Connecting'
      : connectionState === 'degraded'
        ? 'Degraded'
        : 'Offline';

  // Convert data to activity items
  useEffect(() => {
    activitiesRef.current = activities;
  }, [activities]);

  useEffect(() => {
    const newActivities: ActivityItem[] = [];

    // Group DAG siblings by height. A busy height should occupy one activity
    // slot, not one slot per sibling, while a single block keeps its exact hash.
    const blocksByHeight = new Map<string, ActivityBlock[]>();
    blocks.slice(0, ACTIVITY_QUERY_LIMIT).forEach(block => {
      const key = String(block.block_number);
      const siblings = blocksByHeight.get(key) ?? [];
      siblings.push(block);
      blocksByHeight.set(key, siblings);
    });

    blocksByHeight.forEach((siblings, blockNumber) => {
      if (siblings.length === 1) {
        const block = siblings[0];
        const hash = block.block_hash ? String(block.block_hash) : '';
        newActivities.push({
          id: `block-${hash || blockNumber}`,
          type: 'block',
          title: `Block #${blockNumber}`,
          description: `${hash ? `${hash.slice(0, 8)}… · ` : ''}Proposed by ${block.proposer?.slice(0, 8) || 'Unknown'}... with ${block.deployment_count || 0} deployments`,
          timestamp: Number(block.timestamp) || Date.now(),
          href: getBlockPath(block.block_hash, blockNumber),
          ariaLabel: hash ? `Open block ${hash}` : `Open height ${blockNumber}`,
          icon: <Database size={16} />,
          color: '#10b981'
        });
        return;
      }

      const latest = siblings.reduce((current, candidate) => (
        (Number(candidate.timestamp) || 0) > (Number(current.timestamp) || 0) ? candidate : current
      ), siblings[0]);
      const deploymentCount = siblings.reduce(
        (sum, sibling) => sum + Number(sibling.deployment_count || 0), 0
      );
      newActivities.push({
        id: `height-${blockNumber}`,
        type: 'block',
        title: `Height #${blockNumber}`,
        description: `${siblings.length} sibling blocks · ${deploymentCount} deployments`,
        timestamp: Number(latest.timestamp) || Date.now(),
        href: getBlockPath(null, blockNumber),
        ariaLabel: `Open height ${blockNumber} with ${siblings.length} sibling blocks`,
        icon: <Database size={16} />,
        color: '#10b981'
      });
    });

    // Add latest transfers
    transfers.slice(0, ACTIVITY_QUERY_LIMIT).forEach(transfer => {
      const deployId = transfer.deploy_id ? String(transfer.deploy_id) : '';
      newActivities.push({
        id: `transfer-${transfer.id}`,
        type: 'transfer',
        title: `Transfer: ${transfer.amount_asi || '0'} ${CURRENT_TOKEN}`,
        description: `From ${transfer.from_address?.slice(0, 8) || 'Unknown'}... to ${transfer.to_address?.slice(0, 8) || 'Unknown'}...`,
        timestamp: Number(transfer.timestamp) || Date.now(),
        href: deployId ? `/transaction/${encodeURIComponent(deployId)}?tab=transfers` : null,
        ariaLabel: deployId ? `Open transaction ${deployId}` : 'Transfer',
        icon: <TrendingUp size={16} />,
        color: '#3b82f6'
      });
    });

    // Add latest deployments. A transfer is itself a deployment; the transfer
    // stream already renders it with amount and parties, so skip the generic
    // deployment row for those deploys.
    deployments.slice(0, ACTIVITY_QUERY_LIMIT).forEach(deployment => {
      if (deployment.transfers && deployment.transfers.length > 0) return;
      newActivities.push({
        id: `deployment-${deployment.deploy_id}`,
        type: 'deployment',
        title: `New Deployment`,
        description: `By ${deployment.deployer?.slice(0, 8) || 'Unknown'}... - ${deployment.deployment_type || 'Unknown type'}`,
        timestamp: Number(deployment.timestamp) || Date.now(),
        href: `/transaction/${encodeURIComponent(deployment.deploy_id)}`,
        ariaLabel: `Open deployment ${deployment.deploy_id}`,
        icon: <Zap size={16} />,
        color: '#f59e0b'
      });
    });

    // Sort by timestamp and limit
    const sortedActivities = newActivities
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, maxItems);

    const current = activitiesRef.current;
    const currentIds = new Set(current.map(activity => activity.id));
    const newCount = sortedActivities.filter(activity => !currentIds.has(activity.id)).length;
    const atTop = (scrollRef.current?.scrollTop ?? 0) <= 8;

    if (sortedActivities.length === 0) {
      setActivities([]);
      setPendingActivities(null);
      setPendingCount(0);
    } else if (current.length === 0 || atTop) {
      setActivities(sortedActivities);
      setPendingActivities(null);
      setPendingCount(0);
    } else if (newCount > 0) {
      setPendingActivities(sortedActivities);
      setPendingCount(newCount);
    }
  }, [blocks, transfers, deployments, maxItems]);

  const showPending = () => {
    if (!pendingActivities) return;
    setActivities(pendingActivities);
    setPendingActivities(null);
    setPendingCount(0);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  const getConnectionStatusColor = () => connectionColor;

  const getConnectionStatusText = () => connectionText;

  const retryActivity = () => {
    if (blocksError) void refetchBlocks();
    if (transfersError) void refetchTransfers();
    if (deploymentsError) void refetchDeployments();
  };

  return (
    <div className="asi-card live-activity" style={{ height }}>
      <div className="section-header live-activity__header">
        <div className="live-activity__heading">
          <Activity size={compact ? 20 : 24} aria-hidden="true" />
          <div>
            <h2>
              <Link to="/transactions" className="live-activity__heading-link">
                Live Activity
              </Link>
            </h2>
            {!compact && <p>Live updates from the ASI Chain network</p>}
          </div>
        </div>
        {showConnectionStatus && (
          <div style={{ display: 'flex', alignItems: 'center', gap: compact ? '0.5rem' : '0.75rem' }}>
            <div
              className="status-indicator"
              style={{
                background: getConnectionStatusColor(),
                width: compact ? '8px' : '12px',
                height: compact ? '8px' : '12px',
                borderRadius: '50%',
                boxShadow: compact ? undefined : `0 0 10px ${getConnectionStatusColor()}`
              }}
            />
            {compact ? (
              <span style={{ fontSize: '0.875rem', color: '#6b7280' }}>
                {getConnectionStatusText()}
              </span>
            ) : (
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.875rem', fontWeight: 500 }}>
                  {getConnectionStatusText()}
                </div>
                <div style={{ color: '#6b7280' }}>
                  {activities.length} recent activities
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {pendingCount > 0 && (
        <button
          type="button"
          className="live-activity__new"
          onClick={showPending}
          aria-label={`Show ${pendingCount} new activities`}
        >
          <ArrowUp size={13} aria-hidden="true" /> {pendingCount} new
        </button>
      )}

      {hasError && activities.length > 0 && (
        <div className="live-activity__notice" role="status">
          <AlertTriangle size={13} aria-hidden="true" />
          <span>Some updates are unavailable.</span>
          <button
            type="button"
            className="live-activity__notice-retry"
            onClick={retryActivity}
            aria-label="Retry live activity"
          >
            Retry
          </button>
        </div>
      )}

      <div className="live-activity__scroll" ref={scrollRef} aria-busy={loading && activities.length === 0}>
        {loading && activities.length === 0 && <ActivitySkeleton />}
        {activities.length > 0 && (
          <ul className="live-activity__list">
            {activities.map(activity => (
              <ActivityRow key={activity.id} activity={activity} compact={compact} now={now} />
            ))}
          </ul>
        )}

        {!loading && activities.length === 0 && (
          hasError ? (
            <div className="live-activity__state" role="alert">
              <span className="live-activity__state-icon">
                <AlertTriangle size={20} aria-hidden="true" />
              </span>
              <p className="live-activity__state-title">Activity is unavailable</p>
              <p className="live-activity__state-copy">
                Blocks, transfers, and deployments could not be loaded.
              </p>
              <button
                type="button"
                className="live-activity__retry"
                onClick={retryActivity}
                aria-label="Retry live activity"
              >
                <RefreshCw size={13} aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#6b7280' }}>
              <Activity size={48} style={{ marginBottom: '1rem', opacity: 0.3 }} aria-hidden="true" />
              <p>No recent activity</p>
              <p style={{ fontSize: '0.875rem' }}>
                New blocks, transfers, and deployments will appear here in real-time
              </p>
            </div>
          )
        )}
      </div>
    </div>
  );
};

export default RealtimeActivityFeed;
