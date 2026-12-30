import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { locationFrom } from '../../utils/fromNav';
import { FromNavContext } from './FromNavContext';

export default function FromNavProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const here = locationFrom(location.pathname, location.search);
  return <FromNavContext.Provider value={here}>{children}</FromNavContext.Provider>;
}
