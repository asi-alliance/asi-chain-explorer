import { useSyncExternalStore } from 'react';

function subscribeVisibility(notify: () => void) {
  document.addEventListener('visibilitychange', notify);
  return () => document.removeEventListener('visibilitychange', notify);
}

const pageVisible = () => document.visibilityState !== 'hidden';

/** True while the tab is visible; false in a hidden or background tab. */
export function usePageVisible(): boolean {
  return useSyncExternalStore(subscribeVisibility, pageVisible);
}
