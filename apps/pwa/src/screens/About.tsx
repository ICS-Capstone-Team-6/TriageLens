// About and limits (H10). One plain page a worker can reach from the first screen: what the
// app is for, what it cannot do, and what happens to the data. It repeats the safety case's
// limits in words a clinic can use, so the demo cannot be read as more than it is.
import { t, type StringKey } from '../strings';
import { Mark } from '../ui/icons';
import { TopBar } from '../ui/kit';

const DOES = ['about_does_1', 'about_does_2', 'about_does_3'] as const;
const LIMITS = ['about_limit_1', 'about_limit_2', 'about_limit_3', 'about_limit_4', 'about_limit_5', 'about_limit_6', 'about_limit_7', 'about_limit_8', 'about_limit_9'] as const;
const DATA = ['about_data_1', 'about_data_2', 'about_data_3'] as const;

function List({ title, keys }: { title: StringKey; keys: readonly StringKey[] }) {
  return (
    <section className="stack-tight">
      <h2 className="t-title">{t(title)}</h2>
      <ul className="about-list">{keys.map((k) => <li key={k} className="t-lead" style={{ color: 'var(--ink)' }}>{t(k)}</li>)}</ul>
    </section>
  );
}

export function About({ onBack, versions }: { onBack: () => void; versions: string }) {
  return (
    <main className="screen">
      <TopBar title={<span className="brand"><Mark size={24} />{t('about_title')}</span>} onBack={onBack} />
      <div className="body pane" style={{ gap: 24, paddingBottom: 48 }}>
        <p className="t-lead" style={{ color: 'var(--ink)' }}>{t('about_lead')}</p>
        <p className="notice notice-warn" role="note">{t('about_demo')}</p>
        <List title="about_does_title" keys={DOES} />
        <List title="about_limits_title" keys={LIMITS} />
        <List title="about_data_title" keys={DATA} />
        <section className="stack-tight">
          <h2 className="t-title">{t('about_build_title')}</h2>
          <p className="t-cap">{versions}</p>
        </section>
        <p className="remind" style={{ textAlign: 'left' }}>{t('reminder')}</p>
      </div>
    </main>
  );
}
