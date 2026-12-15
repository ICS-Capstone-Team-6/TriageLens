// Supabase client for the slice (Nana Yaw's backend, supabase/TEAM_HANDOFF.md).
// Only the browser-safe publishable key is used. Tables are reached only through the
// four RPCs; direct table access is denied by design.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const backendConfigured = Boolean(url && key);
export const supabase = backendConfigured ? createClient(url!, key!) : null;

/** True when the sign-in server answers at all. `navigator.onLine` alone is true on Wi-Fi with
 * no internet, where a signed-out worker could not sign back in. */
export async function backendReachable(): Promise<boolean> {
  if (!url) return false;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 5000);
  try {
    await fetch(`${url}/auth/v1/health`, { mode: 'no-cors', cache: 'no-store', signal: stop.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
