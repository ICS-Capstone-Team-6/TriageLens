// Camera-first home: the screen IS the camera, like the phone's camera app. The back camera
// fills the screen at once; the shutter takes a frame from it. If the camera cannot open
// (permission off, no camera) the shutter falls back to the phone's camera picker. Age band
// first (Hick: one row of choices); Under 15 turns the shutter off with a note (H5). The
// shutter is the one large target (Fitts).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AgeBand } from '../lib/records';
import { t } from '../strings';
import { useCamera } from '../lib/camera';
import { Film, ImageIcon, Info, Wifi, WifiOff } from '../ui/icons';
import { Dock, type Tab } from '../ui/kit';
import { AgeDial } from './AgeDial';

interface Props {
  age: AgeBand | 'under15' | null;
  onAge: (a: AgeBand | 'under15' | null) => void;
  onFile: (f: File) => void;
  ready: boolean;
  modelReady: boolean;
  onMonitor: () => void;
  onSignOut: (() => void) | null;
  backendNote: boolean;
  demo?: boolean;
  tabs: { id: Tab; href: string }[];
}

export function useOnline() {
  const [on, setOn] = useState(typeof navigator === 'undefined' || navigator.onLine !== false);
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false);
    addEventListener('online', up); addEventListener('offline', down);
    return () => { removeEventListener('online', up); removeEventListener('offline', down); };
  }, []);
  return on;
}

export function Home({ age, onAge, onFile, ready, modelReady, onMonitor, onSignOut, backendNote, tabs }: Props) {
  const camera = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const online = useOnline();
  const under = age === 'under15';
  const [ageSettling, setAgeSettling] = useState(false);
  // H5: require a settled, eligible age even if the caller passes ready=true.
  const canShoot = ready && age !== null && !under && !ageSettling;
  const captureAge = useRef<AgeBand | null>(null);
  useLayoutEffect(() => {
    captureAge.current = canShoot ? age : null;
    return () => { captureAge.current = null; };
  }, [age, canShoot]);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f && canShoot) onFile(f);
  };
  const cam = useCamera(true);
  const live = cam.state === 'live';
  const busy = useRef(false);
  const shoot = async () => {
    if (!canShoot || busy.current) return; // H5 again here, and one frame per tap
    if (!live) return camera.current?.click();
    busy.current = true;
    try {
      const f = await cam.capture();
      if (f && captureAge.current === age) onFile(f); // age must still be eligible after the capture
    } finally { busy.current = false; }
  };
  const hint = !modelReady ? t('hint_loading') : under ? t('hint_under15') : age === null || ageSettling ? t('hint_age') : t('hint_ready');

  return (
    <main className="cam">
      <video ref={cam.video} className={`cam-video${live ? ' on' : ''}`} autoPlay playsInline muted aria-hidden="true" />
      {!live && <div className="cam-glow" aria-hidden="true" />}

      <header className="cam-top">
        <h1 className="who">{t('app_name')}</h1>
        <span className="net" role="status">{online ? <Wifi size={16} /> : <WifiOff size={16} />}{online ? t('online') : t('offline')}</span>
      </header>
      <p className="cam-hint" role="status" aria-live="polite"><Info size={16} color="#2597d0" />{hint}</p>
      {!live && <div className="cam-film" aria-hidden="true"><Film width={150} /></div>}
      {!live && cam.state !== 'starting' && <p className="cam-note cam-warn" role="status">{t(cam.state === 'denied' ? 'cam_denied' : 'cam_unavailable')}</p>}

      <div className="cam-lower">
        {under && <p className="cam-note" role="alert"><b>{t('under15_title')}.</b> {t('under15_body')}</p>}
        {backendNote && <p className="cam-note">{t('backend_missing')}</p>}
        <p className="cam-use">{t('prototype_note')} {t('reminder')}</p>
        <AgeDial value={age} onChange={onAge} onSettlingChange={setAgeSettling} />
        <div className="shoot-row">
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
            <button className="link" type="button" onClick={onMonitor} style={{ color: '#fff', fontSize: 13, minHeight: 48 }}>{t('monitor_link')}</button>
            {onSignOut && <button className="link" type="button" onClick={onSignOut} style={{ color: '#fff', fontSize: 15, fontWeight: 600, minHeight: 48 }}>{t('sign_out')}</button>}
          </span>
          <button className="shutter" type="button" aria-label={t('take_photo')} disabled={!canShoot} onClick={() => void shoot()} />
          <button className="upload" type="button" aria-label={t('upload')} disabled={!canShoot} onClick={() => upload.current?.click()}>
            <ImageIcon size={22} color="#ffffff" />{t('upload_short')}
          </button>
        </div>
        <input ref={camera} className="file" type="file" accept="image/*" capture="environment" onChange={pick} tabIndex={-1} aria-hidden="true" />
        <input ref={upload} className="file" type="file" accept="image/*" onChange={pick} tabIndex={-1} aria-hidden="true" />
      </div>
      <Dock current="screen" tabs={tabs} />
    </main>
  );
}
