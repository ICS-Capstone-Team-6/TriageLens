// Age band dial, like the mode strip of a phone camera: one row that slides sideways and
// snaps the chosen band to the centre (replaces the wrapping button grid, which broke into
// three lines on small phones). Laws of UX: Jakob (it behaves like the phone's own camera),
// Fitts (each stop is a full-height 48 px target and can also be tapped), Hick (one row).
//
// Safety (H5, TRD 3.2): the dial opens on a blank "Age" stop, so a band is still chosen on
// purpose for every screening. A swipe only counts once the strip has come to rest, so a
// fling across Under 15 never selects it on the way past.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AgeBand } from '../lib/records';
import { t } from '../strings';

export type AgeChoice = AgeBand | 'under15' | null;

const STOPS: { id: AgeChoice; label: () => string }[] = [
  { id: null, label: () => t('age_dial_blank') },
  { id: 'under15', label: () => t('age_under_15') },
  ...(['15-24', '25-34', '35-44', '45-54', '55-64', '65+'] as AgeBand[]).map((b) => ({ id: b as AgeChoice, label: () => b })),
];

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function AgeDial({ value, onChange, onSettlingChange }: {
  value: AgeChoice;
  onChange: (age: AgeChoice) => void;
  onSettlingChange?: (settling: boolean) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const settle = useRef<number | undefined>(undefined);
  const settling = useRef(false);
  const touching = useRef(false);
  const steering = useRef<number | undefined>(undefined); // timer while the code moves the strip
  const index = Math.max(0, STOPS.findIndex((s) => s.id === value));
  const [near, setNear] = useState(index); // the stop under the centre mark while sliding

  const centreOn = useCallback((i: number, smooth: boolean) => {
    const el = strip.current, it = items.current[i];
    if (!el || !it) return;
    window.clearTimeout(steering.current);
    const left = it.offsetLeft + it.offsetWidth / 2 - el.clientWidth / 2;
    if (typeof el.scrollTo === 'function') el.scrollTo({ left, behavior: smooth && !reduced() ? 'smooth' : 'auto' });
    else el.scrollLeft = left;
    steering.current = window.setTimeout(() => { steering.current = undefined; }, smooth ? 400 : 50);
  }, []);

  const cancelSettle = useCallback(() => {
    window.clearTimeout(settle.current);
    settle.current = undefined;
    if (!settling.current) return;
    settling.current = false;
    onSettlingChange?.(false);
  }, [onSettlingChange]);

  // Follow the value from outside, e.g. the reset to the blank stop after each screening.
  useLayoutEffect(() => {
    cancelSettle();
    setNear(index);
    centreOn(index, false);
  }, [index, centreOn, cancelSettle]);

  useEffect(() => () => {
    window.clearTimeout(settle.current);
    window.clearTimeout(steering.current);
  }, []);

  const nearest = () => {
    const el = strip.current;
    if (!el) return index;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 0, gap = Infinity;
    items.current.forEach((it, i) => {
      if (!it) return;
      const d = Math.abs(it.offsetLeft + it.offsetWidth / 2 - mid);
      if (d < gap) { gap = d; best = i; }
    });
    return best;
  };

  const commit = (i: number) => {
    setNear(i);
    if (STOPS[i].id !== value) {
      onChange(STOPS[i].id);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(8); // a small detent
    }
  };

  const scheduleSettle = () => {
    window.clearTimeout(settle.current);
    if (touching.current) return;
    settle.current = window.setTimeout(() => {
      commit(nearest());
      cancelSettle();
    }, 140);
  };

  const onScroll = () => {
    if (steering.current !== undefined) return;
    setNear(nearest());
    if (!settling.current) {
      settling.current = true;
      onSettlingChange?.(true);
    }
    scheduleSettle();
  };

  const takeControl = () => {
    window.clearTimeout(steering.current);
    steering.current = undefined;
  };

  const startTouch = () => {
    takeControl();
    touching.current = true;
    window.clearTimeout(settle.current);
  };

  const endTouch = (e: React.TouchEvent) => {
    if (e.touches.length > 0) return;
    touching.current = false;
    if (settling.current) scheduleSettle();
  };

  const choose = (i: number) => {
    const j = Math.min(STOPS.length - 1, Math.max(0, i));
    cancelSettle();
    commit(j);
    centreOn(j, true);
    items.current[j]?.focus({ preventScroll: true });
  };

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (e.key === 'Home') { e.preventDefault(); return choose(1); }
    if (e.key === 'End') { e.preventDefault(); return choose(STOPS.length - 1); }
    if (!step) return;
    e.preventDefault();
    choose(index + step);
  };

  return (
    <div className="dial">
      <div ref={strip} className="dial-strip" role="radiogroup" aria-label={t('age_question')}
        onScroll={onScroll} onKeyDown={onKey} onPointerDown={takeControl} onWheel={takeControl}
        onTouchStart={startTouch} onTouchEnd={endTouch} onTouchCancel={endTouch}>
        {STOPS.map((s, i) => (
          <button className={`dial-stop${i === near ? ' near' : ''}${s.id === null ? ' blank' : ''}`}
            key={s.id ?? 'blank'}
            ref={(el) => { items.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={s.id === value}
            tabIndex={i === index ? 0 : -1}
            onClick={() => choose(i)}
          >
            {s.label()}
          </button>
        ))}
      </div>
      <span className="dial-mark" aria-hidden="true" />
    </div>
  );
}
