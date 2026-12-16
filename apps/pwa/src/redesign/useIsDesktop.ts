import { useSyncExternalStore } from 'react';

const query = '(min-width: 768px)';
const has = () => typeof matchMedia === 'function';
const subscribe = (cb: () => void) => {
  if (!has()) return () => {};
  const m = matchMedia(query);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};

/** True from the md breakpoint up (768 px). */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => has() && matchMedia(query).matches, () => false);
}
