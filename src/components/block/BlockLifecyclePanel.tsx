import { formatRelativeTime } from '../../utils/time';
import { blockLifecycle } from '../../utils/blockStatus';
import { formatLocalDate } from '../../utils/blockDisplay';

interface BlockLifecyclePanelProps {
  timestamp: string | number;
  status?: string | null;
  indexedAt?: string | null;
}

export default function BlockLifecyclePanel({
  timestamp,
  status,
  indexedAt,
}: BlockLifecyclePanelProps) {
  const lifecycle = blockLifecycle(timestamp, status, indexedAt);
  return (
    <section className="asi-card">
      <h2>Lifecycle</h2>
      <ol className="block-lifecycle">
        {lifecycle.map((step) => (
          <li key={step.id}>
            <strong>{step.label}</strong>
            {step.timestamp != null ? (
              <span title={formatLocalDate(step.timestamp)}>
                {formatRelativeTime(step.timestamp)}
              </span>
            ) : (
              <span className="text-muted">Time not recorded</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
