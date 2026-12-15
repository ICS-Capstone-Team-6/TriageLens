// Idle sign-out (ADR-34): a signed-in phone left untouched is signed out, but only when the
// sign-in server can be reached, so the next worker can always sign in again. The time of the
// last use is stored, so closing the app or locking the phone does not restart the count.
import { useEffect } from 'react';

export const IDLE_LIMIT_MS = 15 * 60_000;
const CHECK_MS = 30_000;
export const LAST_ACTIVE_KEY = 'triagelens.lastActive';

function lastActive(): number | null {
  try { return Number(localStorage.getItem(LAST_ACTIVE_KEY)) || null; } catch { return null; }
}
export function markActive() {
  try { localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now())); } catch { /* storage off: no timeout */ }
}
export function clearActive() {
  try { localStorage.removeItem(LAST_ACTIVE_KEY); } catch { /* storage off */ }
}
function expired(): boolean {
  const at = lastActive();
  return at !== null && Date.now() - at >= IDLE_LIMIT_MS;
}
/** For work that is watched, not touched (dictation, incoming requests). It never revives a
 * session that has already been idle too long. */
export function holdActive() {
  if (!expired()) markActive();
}

export function useIdleSignOut(active: boolean, onIdle: () => void, reachable: () => Promise<boolean>) {
  useEffect(() => {
    if (!active) return;
    if (lastActive() === null) markActive();
    let live = true;
    let busy = false;
    const check = async (used: boolean) => {
      if (!expired()) { if (used) markActive(); return; }
      if (busy) return;
      busy = true;
      const ok = navigator.onLine && await reachable();
      busy = false;
      if (!live || !expired()) return;
      if (ok) onIdle();
      // Offline and in use: keep the phone signed in, and count again from this touch.
      else if (used) markActive();
    };
    const used = () => void check(true);
    const look = () => void check(false);
    addEventListener('pointerdown', used, true);
    addEventListener('keydown', used, true);
    addEventListener('online', look);
    document.addEventListener('visibilitychange', look);
    const timer = setInterval(look, CHECK_MS);
    look();
    return () => {
      live = false;
      clearInterval(timer);
      removeEventListener('pointerdown', used, true);
      removeEventListener('keydown', used, true);
      removeEventListener('online', look);
      document.removeEventListener('visibilitychange', look);
    };
  }, [active, onIdle, reachable]);
}
