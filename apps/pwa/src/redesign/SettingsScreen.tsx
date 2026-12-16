// Profile and settings: who is signed in, and the accessibility settings for this phone.
// Every setting is one whole row or tile to press, at least 64 px, for gloved hands.
import { Check, Contrast, LogOut, UserRound, Volume2, Wind, type LucideIcon } from 'lucide-react';
import { setPrefs, usePrefs, type TextSize } from '@/lib/prefs';
import { speak } from '@/lib/speak';
import { t, type StringKey } from '@/strings';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Work } from './Page';
import { useShellContext } from './ShellContext';
import { useCanSpeak } from './useCanSpeak';

export type Role = 'admin' | 'clinician' | 'worker';

const SIZES: { value: TextSize; sample: string }[] = [{ value: 'normal', sample: 'text-xl' }, { value: 'large', sample: 'text-2xl' }, { value: 'larger', sample: 'text-3xl' }];
const Head = ({ children }: { children: React.ReactNode }) => <h2 className="px-1 text-2xl font-bold tracking-tight">{children}</h2>;

function Toggle({ icon: Icon, label, hint, on, disabled, onChange }: { icon: LucideIcon; label: string; hint: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="flex min-h-22 w-full items-center gap-4 px-4 py-3 text-left active:bg-muted disabled:opacity-60">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-muted" aria-hidden="true"><Icon className="size-6" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold">{label}</span>
        <span className="block text-[15px] text-muted-foreground">{hint}</span>
      </span>
      <span className={cn('flex h-9 w-16 shrink-0 items-center rounded-full p-1 transition-colors', on ? 'justify-end bg-primary' : 'justify-start bg-[#8a8994]')} aria-hidden="true">
        <span className="grid size-7 place-items-center rounded-full bg-white text-[#1c1c20]">{on && <Check className="size-5" />}</span>
      </span>
    </button>
  );
}

export function SettingsScreen({ email, role, onBack }: { email: string; role: Role; onBack: () => void }) {
  const prefs = usePrefs();
  const voice = useCanSpeak();
  const { user, onSignOut } = useShellContext();
  return (
    <Work id="set-title" current="screen" title={t('settings_title')} onBack={onBack} className="max-w-3xl">
      <section className="flex items-center gap-4 rounded-[24px] bg-card p-4" aria-label={t('settings_account')}>
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-primary text-xl font-bold text-primary-foreground" aria-hidden="true">{user || <UserRound className="size-7" />}</span>
        <span className="min-w-0">
          <span className="block break-words text-lg font-semibold">{email}</span>
          <span className="block text-[15px] text-muted-foreground">{t(`settings_role_${role}` as StringKey)}</span>
        </span>
      </section>

      <Head>{t('settings_access')}</Head>
      <fieldset className="rounded-[24px] bg-card p-4">
        <legend className="sr-only">{t('settings_text')}</legend>
        <p className="mb-3 text-lg font-semibold" aria-hidden="true">{t('settings_text')}</p>
        <div className="grid grid-cols-3 gap-3">
          {SIZES.map(({ value, sample }) => (
            <label key={value} className="relative flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-[20px] bg-muted text-center has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
              <input type="radio" name="text-size" className="absolute inset-0 cursor-pointer opacity-0" checked={prefs.textSize === value} onChange={() => setPrefs({ textSize: value })} />
              <span className={cn('font-bold leading-none', sample)} aria-hidden="true">Aa</span>
              <span className="text-[15px] font-semibold">{t(`settings_text_${value}` as StringKey)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col divide-y divide-border overflow-hidden rounded-[24px] bg-card">
        <Toggle icon={Contrast} label={t('settings_contrast')} hint={t('settings_contrast_hint')} on={prefs.contrast} onChange={(contrast) => setPrefs({ contrast })} />
        <Toggle icon={Wind} label={t('settings_motion')} hint={t('settings_motion_hint')} on={prefs.lessMotion} onChange={(lessMotion) => setPrefs({ lessMotion })} />
        <Toggle icon={Volume2} label={t('settings_speak')} hint={t(voice ? 'settings_speak_hint' : 'settings_speak_none')} on={voice && prefs.readAloud} disabled={!voice} onChange={(readAloud) => { setPrefs({ readAloud }); if (readAloud) speak(t('reminder')); }} />
      </div>
      <p className="px-1 text-[15px] text-muted-foreground">{t('settings_saved')}</p>

      {onSignOut && <Button type="button" variant="outline" onClick={onSignOut} className="h-18 w-full rounded-[20px] bg-card text-lg font-semibold"><LogOut data-icon="inline-start" />{t('sign_out')}</Button>}
    </Work>
  );
}
