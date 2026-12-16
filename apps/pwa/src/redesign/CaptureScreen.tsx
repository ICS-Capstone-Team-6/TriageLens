// Scan a chest X-ray: the screen is the camera, like the phone's own camera app. No navigation, so
// nothing pulls the person away mid-screening. Age strip first (Hick), then one large shutter (Fitts).
// Without a live camera the shutter opens the phone's camera or file picker; on a computer a file
// can also be dropped anywhere. Under 15 turns both actions off and says why (H5, TRD 3.2).
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { ImageUp, Info, X } from 'lucide-react';
import { useCamera } from '@/lib/camera';
import { useOnline } from '@/lib/useOnline';
import { t } from '@/strings';
import type { AgeBand } from '@/lib/records';
import { cn } from '@/lib/utils';
import { AgeDial } from '@/screens/AgeDial';
import { Menu, OfflineBar } from './Shell';
import { useShellContext } from './ShellContext';
import { XrayScan } from './Viz';

export type Age = AgeBand | 'under15';

export interface CaptureProps {
  age?: Age | null;
  /** The app can screen now: model and thresholds are ready and an age is chosen (canScreen). */
  ready?: boolean;
  /** The model has loaded; false shows the "getting ready" line. */
  modelReady?: boolean;
  onAge?: (a: Age | null) => void;
  onFile?: (f: File) => void;
  /** Shown when the backend is not configured (local trial only). */
  backendNote?: boolean;
}

const CORNERS = ['left-0 top-0 rounded-tl-3xl border-l-4 border-t-4', 'right-0 top-0 rounded-tr-3xl border-r-4 border-t-4', 'bottom-0 left-0 rounded-bl-3xl border-b-4 border-l-4', 'bottom-0 right-0 rounded-br-3xl border-b-4 border-r-4'];

export function CaptureScreen({ age: startAge = null, ready = true, modelReady = true, onAge, onFile, backendNote = false }: CaptureProps) {
  const [age, setAge] = useState<Age | null>(startAge);
  // The app keeps the age for a retake; follow it when it changes from outside (a new person clears it).
  const [seen, setSeen] = useState(startAge);
  if (startAge !== seen) { setSeen(startAge); setAge(startAge); }
  const [settling, setSettling] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const online = useOnline();
  const { user, onSignOut } = useShellContext();
  const camera = useCamera(true);
  const live = camera.state === 'live';
  const under = age === 'under15';
  // H5: an eligible, settled age is needed even if a caller passes ready; under 15 never captures.
  const canShoot = ready && age !== null && !under && !settling;
  const captureAge = useRef<Age | null>(null);
  useLayoutEffect(() => { captureAge.current = canShoot ? age : null; return () => { captureAge.current = null; }; }, [age, canShoot]);
  const hint = !modelReady ? t('capture_loading') : under ? t('capture_off_under15') : age === null ? t('choose_age_first') : t('hint_ready');
  const change = (next: Age | null) => { setAge(next); onAge?.(next); };
  const take = (f?: File) => { if (f && canShoot) onFile?.(f); };
  const busy = useRef(false);
  const shoot = async () => {
    if (!canShoot || busy.current) return; // one frame per tap
    if (!live) return cam.current?.click();
    busy.current = true;
    try {
      const f = await camera.capture();
      if (f && captureAge.current === age) onFile?.(f); // the age must still be eligible after the capture
    } finally { busy.current = false; }
  };

  return (
    <main className="flex min-h-dvh flex-col bg-[#111114] text-white" onDragOver={(e) => { if (canShoot) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); take(e.dataTransfer.files[0]); }}>
      {!online && <OfflineBar />}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <video ref={camera.video} className={cn('absolute inset-0 size-full object-cover', !live && 'hidden')} autoPlay playsInline muted aria-hidden="true" />
        <header className="topbar relative z-10 flex items-center gap-3 p-4">
          <a href="#/" className="grid size-16 shrink-0 place-items-center rounded-full bg-black/55"><X className="size-8" aria-hidden="true" /><span className="sr-only">{t('camera_close')}</span></a>
          <h1 className="sr-only">{t('capture_title')}</h1>
          <p id={hintId} role="status" aria-live="polite" className="mx-auto flex min-h-14 items-center gap-2 rounded-full bg-white px-5 text-base font-semibold text-[#1c1c20]"><Info className="size-5 shrink-0" aria-hidden="true" />{hint}</p>
          <Menu user={user} onSignOut={onSignOut} />
        </header>
        <div className="relative flex min-h-40 flex-1 items-center justify-center px-6 pb-4">
          <div className="relative flex size-full max-h-[560px] max-w-md items-center justify-center">
            {live ? CORNERS.map((c) => <span key={c} className={cn('absolute size-12 border-white', c)} aria-hidden="true" />)
              : <div role="img" aria-label={t('capture_camera_view')} className="w-full max-w-xs"><XrayScan className="w-full" /></div>}
          </div>
        </div>
      </div>
      <div className="sticky bottom-0 z-10 flex flex-col items-center gap-3 bg-black/70 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3">
        {under && (
          <div role="alert" className="mx-4 rounded-[20px] bg-white p-4 text-base text-[#1c1c20]">
            <p className="font-bold">{t('under15_title')}</p>
            <p>{t('under15_body')}</p>
            <a href="#/" className="flex min-h-16 items-center font-semibold underline underline-offset-4">{t('under15_back')}</a>
          </div>
        )}
        {!live && camera.state !== 'starting' && <p role="status" className="px-6 text-center text-[15px] text-white/85">{t(camera.state === 'denied' ? 'capture_cam_denied' : 'capture_cam_unavailable')}</p>}
        {backendNote && <p className="px-6 text-center text-[15px] text-white/85">{t('backend_missing')}</p>}
        <AgeDial value={age} onChange={change} onSettlingChange={setSettling} />
        <div className="grid w-full max-w-md grid-cols-3 items-center px-6">
          <span />
          <button type="button" disabled={!canShoot} aria-describedby={hintId} onClick={() => void shoot()} className="size-24 justify-self-center rounded-full border-[6px] border-[#111114] bg-white ring-4 ring-white transition-transform active:scale-95 disabled:opacity-35"><span className="sr-only">{t('take_photo')}</span></button>
          <button type="button" disabled={!canShoot} aria-describedby={hintId} onClick={() => pick.current?.click()} className="grid size-16 place-items-center justify-self-end rounded-full bg-white/20 disabled:opacity-35"><ImageUp className="size-7" aria-hidden="true" /><span className="sr-only">{t('upload')}</span></button>
        </div>
        <p className="px-6 text-center text-[13px] text-white/70">{t('prototype_note')} {t('reminder')}</p>
        <input ref={cam} className="sr-only" type="file" accept="image/*" capture="environment" tabIndex={-1} aria-hidden="true" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={pick} className="sr-only" type="file" accept="image/*" tabIndex={-1} aria-hidden="true" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </main>
  );
}
