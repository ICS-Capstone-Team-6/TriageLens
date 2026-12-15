// Storage check (H9). Saved cases live only in this phone's browser storage; there is no sync
// yet, so losing that storage loses the case. The warning is for the two ways it can happen
// quietly: the phone is nearly full, or the browser did not agree to keep the data.
// The 100 MB line is an engineering choice, not a clinical one: cases hold no images.
import { useEffect, useState } from 'react';

export const LOW_FREE_BYTES = 100 * 1024 * 1024;

export interface StorageState {
  /** null when the browser cannot say. */
  persisted: boolean | null;
  freeBytes: number | null;
}

export type StorageWarning = 'low' | 'not_kept' | null;

/** Low space is shown ahead of "may be cleared": it is the one the worker can fix now. */
export function storageWarning(s: StorageState): StorageWarning {
  if (s.freeBytes !== null && s.freeBytes < LOW_FREE_BYTES) return 'low';
  if (s.persisted === false) return 'not_kept';
  return null;
}

type Nav = { storage?: { persisted?: () => Promise<boolean>; estimate?: () => Promise<{ usage?: number; quota?: number }> } };

export async function readStorage(nav: Nav = navigator as Nav): Promise<StorageState> {
  const st = nav.storage;
  const persisted = await st?.persisted?.().catch(() => null) ?? null;
  const est = await st?.estimate?.().catch(() => null);
  const freeBytes = est && typeof est.quota === 'number' && typeof est.usage === 'number' ? Math.max(0, est.quota - est.usage) : null;
  return { persisted, freeBytes };
}

export function useStorageWarning(): StorageWarning {
  const [w, setW] = useState<StorageWarning>(null);
  useEffect(() => {
    let live = true;
    void readStorage().then((s) => { if (live) setW(storageWarning(s)); }, () => {});
    return () => { live = false; };
  }, []);
  return w;
}
