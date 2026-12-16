// About and limits (H10) in the sign in style. One plain page: what the app is for, what it cannot do,
// what happens to the data. Jakob: three headed lists a person can scan. Miller: three, not nine groups.
// Von Restorff: the demonstration-only warning is the one tinted block. No build or version text here.
import { Ban, CircleCheck, Lock, TriangleAlert, type LucideIcon } from 'lucide-react';
import { t, type StringKey } from '@/strings';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Split } from './Page';

const DOES = ['about_does_1', 'about_does_2', 'about_does_3'] as const;
const LIMITS = ['about_limit_1', 'about_limit_2', 'about_limit_3', 'about_limit_4', 'about_limit_5', 'about_limit_6', 'about_limit_7', 'about_limit_8', 'about_limit_9'] as const;
const DATA = ['about_data_1', 'about_data_2', 'about_data_3'] as const;

function Group({ title, keys, icon: Icon }: { title: StringKey; keys: readonly StringKey[]; icon: LucideIcon }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold tracking-tight">{t(title)}</h2>
      <ul className="flex flex-col gap-2">
        {keys.map((k) => (
          <li key={k} className="flex items-start gap-3 rounded-(--radius-tile) bg-muted px-4 py-3 text-base leading-snug">
            <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <span>{t(k)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AboutScreen({ onBack }: { onBack?: () => void }) {
  return (
    <Split id="ab-title" current="screen" stickyPanel title={t('about_title')} lead={t('about_lead')} onBack={onBack} sheetClass="gap-8 lg:justify-start">
      <Alert role="note"><TriangleAlert /><AlertDescription className="text-base font-medium text-foreground">{t('about_demo')}</AlertDescription></Alert>
      <Group title="about_does_title" keys={DOES} icon={CircleCheck} />
      <Group title="about_limits_title" keys={LIMITS} icon={Ban} />
      <Group title="about_data_title" keys={DATA} icon={Lock} />
      <p className="text-base font-medium">{t('reminder')}</p>
    </Split>
  );
}
