import { Block } from '../../types';
import { CURRENT_TOKEN } from '../../utils/constants';
import { formatRaw } from '../../utils/amounts';
import { truncateHash } from '../../utils/blockDisplay';
import CopyButton from '../CopyButton';

export default function BondsTable({ block }: { block: Block }) {
  const bonds = block.bonds_map ?? [];
  return (
    <section>
      <h2>Validator Bonds Map</h2>
      <p className="text-muted mb-2">Current bond stakes for {bonds.length} validators</p>
      <table>
        <thead>
          <tr>
            <th>Validator</th>
            <th>Stake</th>
          </tr>
        </thead>
        <tbody>
          {bonds.map((bond, index) => (
            <tr key={`${bond.validator}-${index}`}>
              <td>
                <span className="detail-copy-row">
                  <span className="mono" title={bond.validator}>
                    {truncateHash(bond.validator, 10, 8)}
                  </span>
                  <CopyButton
                    dataToCopy={bond.validator}
                    label={`Copy validator ${bond.validator}`}
                    iconSize={13}
                  />
                </span>
              </td>
              <td>
                {formatRaw(bond.stake, block.token_decimals)} {CURRENT_TOKEN}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
