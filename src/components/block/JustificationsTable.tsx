import { Link } from 'react-router-dom';
import { Block } from '../../types';
import { truncateHash } from '../../utils/blockDisplay';

export default function JustificationsTable({ block }: { block: Block }) {
  const justifications = block.justifications ?? [];
  return (
    <section>
      <h2>Block Justifications</h2>
      <p className="text-muted mb-2">{justifications.length} justifications from validators</p>
      <table>
        <thead>
          <tr>
            <th>Validator</th>
            <th>Latest Block Hash</th>
          </tr>
        </thead>
        <tbody>
          {justifications.map((justification, index) => (
            <tr
              key={`${justification.validator ?? 'validator'}-${justification.latestBlockHash ?? index}`}
            >
              <td className="mono">
                {justification.validator ? truncateHash(justification.validator, 20, 20) : 'N/A'}
              </td>
              <td className="mono">
                {justification.latestBlockHash ? (
                  <Link
                    to={`/block/hash/${encodeURIComponent(justification.latestBlockHash)}`}
                    title={justification.latestBlockHash}
                  >
                    {truncateHash(justification.latestBlockHash, 20, 20)}
                  </Link>
                ) : (
                  'N/A'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
