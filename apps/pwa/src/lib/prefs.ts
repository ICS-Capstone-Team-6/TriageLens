// Accessibility settings. They belong to the phone, not the person, so they apply from the first
// screen (sign in included) and survive sign out. Applied as attributes on <html>; the styles do the rest.
import { useSyncExternalStore } from 'react';

export type TextSize = 'normal' | 'large' | 'larger';
export interface Prefs { textSize: TextSize; contrast: boolean; lessMotion: boolean; readAloud: boolean }

const KEY = 'triagelens-prefs';
const DEFAULTS: Prefs = { textSize: 'normal', contrast: false, lessMotion: false, readAloud: false };

function read(): Prefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>;
    return {
      textSize: v.textSize === 'large' || v.textSize === 'larger' ? v.textSize : 'normal',
      contrast: v.contrast === true,
      lessMotion: v.lessMotion === true,
      readAloud: v.readAloud === true,
    };
  } catch { return DEFAULTS; }
}

let current: Prefs | null = null;
const listeners = new Set<() => void>();
export const getPrefs = (): Prefs => (current ??= read());

export function applyPrefs(p: Prefs = getPrefs()) {
  const d = document.documentElement.dataset;
  d.text = p.textSize;
  d.contrast = p.contrast ? 'high' : 'normal';
  d.motion = p.lessMotion ? 'less' : 'system';
}

export function setPrefs(change: Partial<Prefs>) {
  current = { ...getPrefs(), ...change };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage off: lasts until reload */ }
  applyPrefs(current);
  listeners.forEach((f) => f());
}

export const usePrefs = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, getPrefs, getPrefs);

/** True when either the app setting or the phone asks for less movement. */
export const lessMotion = () => getPrefs().lessMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
