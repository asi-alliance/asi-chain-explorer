import { Link, LinkProps } from 'react-router-dom';
import { useFromNav } from '../../hooks/useFromNav';

type FromLinkProps = Omit<LinkProps, 'to'> & {
  to: string;
  carryFrom?: boolean;
};

export default function FromLink({ to, carryFrom = false, ...props }: FromLinkProps) {
  const { to: withReturn } = useFromNav();
  return <Link to={withReturn(to, carryFrom)} {...props} />;
}
