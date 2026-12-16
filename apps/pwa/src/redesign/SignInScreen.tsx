// Sign in. Layout after the reference: a coloured header that carries the title, and a white sheet that
// rises over it and holds the form. Redesigned for this app, phone to wide screen, on UX laws.
// - Tesler and Hick: the form is on the first screen: email, password, one primary action.
// - Jakob and Postel: a plain email and password form, usual autofill, show or hide password, trimmed
//   email, no password rules. Labels stay visible (a placeholder is not a label).
// - Fitts: 56 px fields, a full-width primary button, a 48 px show button. Enter submits.
// - Doherty: the button answers at once and the fields lock while it works.
// - Von Restorff: one dark filled action on the page. Royal blue holds the header.
// - Common region: the form sits on one sheet. Errors sit right above the fields.
// - Aesthetic-usability: a real photo under a blue wash, a sheet that overlaps it, soft filled fields.
// Phone: header on top, sheet over its lower edge. Tablet and up: photo panel left, sheet over its edge.
// Motion is off under reduced motion.
import { useId, useRef, useState, type FormEvent } from 'react';
import { CircleAlert, Eye, EyeOff, Loader2, WifiOff } from 'lucide-react';
import { t } from '@/strings';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import clinician from './assets/clinician.webp';
import { useIsDesktop } from './useIsDesktop';
import { useOnline } from '@/lib/useOnline';

export interface SignInProps {
  onSignIn?: (email: string, password: string) => Promise<void>;
  /** Message from a failed sign in. */
  error?: string | null;
  /** A note above the form, e.g. that the app signed out after being idle. */
  note?: string | null;
  /** Forces the connection state; by default it follows the browser. */
  online?: boolean;
}

export function SignInScreen({ onSignIn, error = null, note = null, online: forced }: SignInProps) {
  const live = useOnline();
  const online = forced ?? live;
  const desktop = useIsDesktop();
  const [help, setHelp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const errId = useId();
  const canSubmit = email.trim() !== '' && password !== '' && !busy;
  const field = 'h-14 border-input bg-muted px-5 text-base';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit || !onSignIn) return;
    setBusy(true);
    try {
      await onSignIn(email.trim(), password);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh bg-brand-deep md:grid md:grid-cols-12">
      <header className="relative flex h-72 items-end overflow-hidden md:col-span-6 md:h-auto md:min-h-dvh">
        <img src={clinician} width={1200} height={800} alt={t('signin_photo_alt')} decoding="async" className="absolute inset-0 size-full object-cover object-[58%_10%] md:object-[60%_20%]" />
        <div className="absolute inset-0 bg-brand-deep/60" aria-hidden="true" />
        <div className="relative flex w-full flex-col gap-1 px-6 pb-14 text-white md:p-12 md:pb-16">
          <p className="rise text-lg font-medium text-white/90">{t('welcome_to')}</p>
          <h1 className="rise text-5xl font-semibold leading-none tracking-tighter md:text-7xl" style={{ animationDelay: '60ms' }}>{t('app_name')}</h1>
          <p className="rise mt-2 max-w-md text-base text-white/90 md:text-lg" style={{ animationDelay: '120ms' }}>{t('welcome_body')}</p>
          <p className="mt-6 hidden text-sm text-white/80 md:block">{t('photo_credit_clinician')}</p>
        </div>
      </header>

      <section aria-label={t('signin_form_label')} className="relative -mt-8 flex min-h-[calc(100dvh-15rem)] flex-col justify-center rounded-t-(--radius-card) bg-card px-6 py-8 md:col-span-6 md:mt-0 md:-ml-6 md:min-h-dvh md:rounded-l-(--radius-card) md:rounded-tr-none md:px-16 md:py-12">
        <div className="mx-auto flex w-full max-w-md flex-col gap-6">
          <h2 className="rise text-3xl font-semibold tracking-tight" style={{ animationDelay: '120ms' }}>{t('signin_heading')}</h2>

          <form onSubmit={(e) => void submit(e)} noValidate className="rise flex flex-col gap-5" style={{ animationDelay: '180ms' }}>
            {note && (
              <Alert role="status">
                <AlertDescription>{note}</AlertDescription>
              </Alert>
            )}
            {error && (
              <Alert variant="destructive" id={errId} role="alert">
                <CircleAlert />
                <AlertTitle>{t('signin_error_title')}</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {!online && (
              <Alert role="status">
                <WifiOff />
                <AlertDescription>{t('signin_no_signal')}</AlertDescription>
              </Alert>
            )}
            <FieldGroup>
              <Field data-invalid={error ? true : undefined}>
                <FieldLabel htmlFor="si-email" className="text-base">{t('email')}</FieldLabel>
                <Input ref={emailRef} id="si-email" name="email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} enterKeyHint="next" placeholder={t('signin_email_placeholder')} value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} aria-invalid={Boolean(error)} aria-describedby={error ? errId : undefined} className={field} />
              </Field>
              <Field data-invalid={error ? true : undefined}>
                <FieldLabel htmlFor="si-password" className="text-base">{t('password')}</FieldLabel>
                <div className="relative">
                  <Input id="si-password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" enterKeyHint="go" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} aria-invalid={Boolean(error)} aria-describedby={error ? errId : undefined} className={cn(field, 'pr-16')} />
                  <Button type="button" variant="ghost" size="icon" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? t('hide') : t('show')} className="absolute right-1 top-1 size-12">
                    {show ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </Field>
            </FieldGroup>
            <Button type="submit" disabled={!canSubmit} aria-busy={busy} className="h-14 w-full text-base">
              {busy && <Loader2 data-icon="inline-start" className="motion-safe:animate-spin" />}
              {busy ? t('signin_working') : t('signin_button')}
            </Button>
          </form>

          <div className="rise flex flex-col items-center gap-2 text-center" style={{ animationDelay: '240ms' }}>
            <p className="text-sm text-muted-foreground">{t('signin_offline_note')}</p>
            <p className="flex flex-wrap items-center justify-center gap-x-1 text-base">
              {t('signin_need_account_prompt')}
              <Button type="button" variant="link" onClick={() => setHelp(true)} className="h-12 px-1 text-base underline underline-offset-4">{t('signin_need_account_link')}</Button>
            </p>
            <p className="text-sm text-muted-foreground">{t('prototype_note')} {t('reminder')}</p>
            <p className="text-xs text-muted-foreground md:hidden">{t('photo_credit_clinician')}</p>
          </div>
        </div>
      </section>

      <Sheet open={help} onOpenChange={setHelp}>
        <SheetContent side={desktop ? 'right' : 'bottom'} className={cn('p-6', desktop ? 'w-full max-w-md' : 'rounded-t-(--radius-card)')}>
          <SheetHeader className="p-0 text-left">
            <SheetTitle className="text-2xl font-semibold tracking-tight">{t('need_account')}</SheetTitle>
            <SheetDescription className="sr-only">{t('help_step1')}</SheetDescription>
          </SheetHeader>
          <ol className="mt-4 flex list-decimal flex-col gap-3 pl-5 text-base">
            <li>{t('help_step1')}</li>
            <li>{t('help_step2')}</li>
            <li>{t('help_step3')}</li>
          </ol>
          <Button type="button" onClick={() => { setHelp(false); emailRef.current?.focus(); }} className="mt-6 h-14 w-full text-base">{t('have_account')}</Button>
        </SheetContent>
      </Sheet>
    </main>
  );
}
