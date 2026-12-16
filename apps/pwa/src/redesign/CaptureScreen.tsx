// Scan a chest X-ray, in the sign in style: a blue panel that carries the title and the photo tips,
// and a white sheet that rises over its edge and holds the two steps (age, then the image).
// - Hick and Miller: two steps, one choice each. Age first, then the image.
// - Tesler: the app does the checking (age gate, framing) so the person does not.
// - Fitts: 48 px age buttons, 56 px actions, a drop zone as large as the sheet allows.
// - Jakob: a camera view on a phone (like the camera app), drag and drop on a computer (like any upload).
// - Forgiveness: under 15 turns both actions off and says why, with a way back (H5).
// - Doherty: the status line answers at once: what is missing, or that all is ready.
// Phone: panel on top, sheet over its lower edge, camera view in the sheet. Laptop: panel left, sheet
// right over its edge, a drop zone instead of the camera view. Motion is off under reduced motion.
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Camera, ImageUp, Info, TriangleAlert } from 'lucide-react';
import { useCamera } from '@/lib/camera';
import { t } from '@/strings';
import type { AgeBand } from '@/lib/records';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { Shell, type NavTab } from './Shell';
import { useIsDesktop } from './useIsDesktop';
import { XrayScan } from './Viz';

export type Age = AgeBand | 'under15';
const AGES: { id: Age; label: string }[] = [
  { id: 'under15', label: t('age_under_15') },
  ...(['15-24', '25-34', '35-44', '45-54', '55-64', '65+'] as AgeBand[]).map((a) => ({ id: a, label: a })),
];

export interface CaptureProps {
  age?: Age | null;
  /** The app can screen now: model and thresholds are ready and an age is chosen (canScreen). */
  ready?: boolean;
  /** The model has loaded; false shows the "getting ready" line. */
  modelReady?: boolean;
  onAge?: (a: Age | null) => void;
  onFile?: (f: File) => void;
  /** Open the monitoring page (a link in the footnote). */
  onMonitor?: () => void;
  /** Shown when the backend is not configured (local trial only). */
  backendNote?: boolean;
  tabs?: NavTab[];
  onSignOut?: (() => void) | null;
  banner?: React.ReactNode;
}

export function CaptureScreen({ age: startAge = null, ready = true, modelReady = true, onAge, onFile, onMonitor, backendNote = false, tabs, onSignOut, banner }: CaptureProps) {
  const [age, setAge] = useState<Age | null>(startAge);
  // The app keeps the age for a retake; follow it when it changes from outside (a new person clears it).
  const [seen, setSeen] = useState(startAge);
  if (startAge !== seen) { setSeen(startAge); setAge(startAge); }
  const [over, setOver] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const desktop = useIsDesktop();
  // The live camera only runs on a phone; a computer gets the file drop zone (Jakob).
  const camera = useCamera(!desktop);
  const live = camera.state === 'live';
  const under = age === 'under15';
  // H5: an eligible age is needed even if a caller passes ready; under 15 never captures.
  const canShoot = ready && age !== null && !under;
  const captureAge = useRef<Age | null>(null);
  useLayoutEffect(() => { captureAge.current = canShoot ? age : null; return () => { captureAge.current = null; }; }, [age, canShoot]);
  const hint = !modelReady ? t('capture_loading') : under ? t('capture_off_under15') : age === null ? t('choose_age_first') : t('hint_ready');
  const change = (v: string) => { const next = (v || null) as Age | null; setAge(next); onAge?.(next); };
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
    <Shell current="screen" tabs={tabs} onSignOut={onSignOut} banner={banner}>
      <div className="grid lg:grid-cols-12 lg:items-stretch">
        <section aria-labelledby="cap-title" className="relative overflow-hidden rounded-(--radius-card) bg-brand px-6 pb-14 pt-8 text-brand-ink lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:p-10 lg:pb-12">
          <div>
            <h1 id="cap-title" className="rise text-balance text-4xl font-semibold leading-none tracking-tighter lg:text-5xl">{t('capture_title')}</h1>
            <p className="rise mt-3 max-w-sm text-base text-white/85 md:text-lg" style={{ animationDelay: '60ms' }}>{t('home_body')}</p>
          </div>
          <div className="mt-6 hidden lg:block">
            <XrayScan className="mx-auto h-52 w-full max-w-xs" />
            <h2 className="mt-6 text-sm font-medium text-white/80">{t('capture_tips_label')}</h2>
            <ul className="mt-2 flex flex-col gap-1.5 text-base">
              <li>{t('capture_tip_1')}</li>
              <li>{t('capture_tip_2')}</li>
              <li>{t('capture_tip_3')}</li>
            </ul>
          </div>
        </section>

        <section aria-label={t('capture_photo_heading')} className="relative -mt-8 flex flex-col gap-6 rounded-(--radius-card) bg-card p-6 lg:col-span-7 lg:-ml-6 lg:mt-0 lg:justify-center lg:p-10">
          <div className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold tracking-tight">{t('age_question')}</h2>
            <ToggleGroup type="single" value={age ?? ''} onValueChange={change} aria-label={t('capture_age_group')} spacing={2} className="grid w-full grid-cols-4 lg:grid-cols-[1.4fr_repeat(6,1fr)]">
              {AGES.map(({ id, label }) => (
                <ToggleGroupItem key={id} value={id} className="h-12 w-full min-w-0 rounded-full border border-input bg-muted px-1 text-[15px] lg:text-base data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">{label}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          {under && (
            <Alert role="alert">
              <TriangleAlert />
              <AlertTitle>{t('under15_title')}</AlertTitle>
              <AlertDescription>
                {t('under15_body')}
                <a href="#/" className="mt-2 flex min-h-12 items-center font-medium underline underline-offset-4">{t('under15_back')}</a>
              </AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold tracking-tight">{t('capture_photo_heading')}</h2>

            <div className="md:hidden">
              <div role={live ? undefined : 'img'} aria-label={live ? undefined : t('capture_camera_view')} className={cn('relative grid aspect-[4/3] place-items-center overflow-hidden rounded-(--radius-tile) bg-primary', !canShoot && 'opacity-60')}>
                {!live && <XrayScan className="size-full p-3" />}
                <video ref={camera.video} className={cn('absolute inset-0 size-full object-cover', !live && 'hidden')} autoPlay playsInline muted aria-hidden="true" />
              </div>
              {!live && camera.state !== 'starting' && <p className="mt-2 text-sm text-muted-foreground" role="status">{t(camera.state === 'denied' ? 'capture_cam_denied' : 'capture_cam_unavailable')}</p>}
            </div>

            <div
              onDragOver={(e) => { if (canShoot) { e.preventDefault(); setOver(true); } }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
              className={cn('hidden min-h-56 flex-col items-center justify-center gap-2 rounded-(--radius-tile) border border-input bg-muted p-6 text-center transition-colors duration-150 md:flex', over && 'border-primary bg-accent', !canShoot && 'opacity-60')}
            >
              <ImageUp className="size-8" aria-hidden="true" />
              <p className="text-lg font-semibold tracking-tight">{t('capture_drop')}</p>
              <p className="text-base text-muted-foreground">{t('capture_drop_or')}</p>
            </div>

            <p id={hintId} role="status" aria-live="polite" className="flex items-center gap-2 text-base font-medium"><Info className="size-5 shrink-0" aria-hidden="true" />{hint}</p>

            <div className="flex flex-col gap-3">
              <Button type="button" disabled={!canShoot} aria-describedby={hintId} onClick={() => void shoot()} className="h-14 w-full text-base md:hidden"><Camera data-icon="inline-start" />{t('take_photo')}</Button>
              <Button type="button" variant="outline" disabled={!canShoot} aria-describedby={hintId} onClick={() => pick.current?.click()} className="h-14 w-full text-base md:border-transparent md:bg-primary md:text-primary-foreground md:hover:bg-primary/90"><ImageUp data-icon="inline-start" /><span className="md:hidden">{t('upload')}</span><span className="hidden md:inline">{t('capture_choose')}</span></Button>
            </div>
            <input ref={cam} className="sr-only" type="file" accept="image/*" capture="environment" tabIndex={-1} aria-hidden="true" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
            <input ref={pick} className="sr-only" type="file" accept="image/*" tabIndex={-1} aria-hidden="true" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
          </div>

          {backendNote && <p className="text-sm text-muted-foreground">{t('backend_missing')}</p>}
          <p className="text-sm text-muted-foreground">{t('prototype_note')} {t('reminder')}</p>
          {onMonitor && <button type="button" onClick={onMonitor} className="-mt-2 flex min-h-12 w-fit items-center text-sm font-medium underline underline-offset-4">{t('monitor_link')}</button>}
        </section>
      </div>
    </Shell>
  );
}
