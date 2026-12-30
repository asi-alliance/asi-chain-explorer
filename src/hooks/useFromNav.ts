import { useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FromNavContext } from '../components/FromNav';
import { locationFrom, readFrom, withFrom } from '../utils/fromNav';

export function useHere() {
  const fromContext = useContext(FromNavContext);
  const location = useLocation();
  return fromContext ?? locationFrom(location.pathname, location.search);
}

export function useFromNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const here = useHere();
  const from = readFrom(location.search);

  return {
    here,
    from,
    to: (path: string, force = false) => withFrom(path, here, force),
    go: (path: string, force = false) => navigate(withFrom(path, here, force)),
  };
}
