// Start (E8-11): the first screen after sign-in. Two ways to begin with a patient, as two
// large targets that fill the screen (Fitts; Hick: two choices). The scan tile shows a film
// being swept, the dictation tile a voice; each grows into its screen through a view
// transition where the browser has one (sky.css), and simply opens where it does not.
import { readDraft } from '../lib/dictation/draft';
import { t } from '../strings';
import { ArrowRight, Film, Mark, Wifi, WifiOff } from '../ui/icons';
import { Dock, type Tab } from '../ui/kit';

// Bar heights of the drawn voice, as fractions; fixed so it never shifts between renders.
const WAVE = [0.28, 0.5, 0.78, 0.46, 0.92, 0.62, 0.36, 0.7, 1, 0.58, 0.3, 0.66, 0.42, 0.84, 0.5, 0.24];

export function Start({ tabs, online, clinician, onPick, onSignOut }: { tabs: { id: Tab; href: string }[]; online: boolean; clinician: boolean; onPick: (hash: '#/scan' | '#/consult' | '#/about') => void; onSignOut: (() => void) | null }) {
  const go = (hash: '#/scan' | '#/consult' | '#/about') => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onPick(hash);
  };
  return (
    <main className="screen start">
      <header className="bar">
        <span className="brand"><Mark size={24} />{t('app_name')}</span>
        <span className="right net-word" role="status">{online ? <Wifi size={16} /> : <WifiOff size={16} />}{online ? t('online') : t('offline')}</span>
        {onSignOut && <button className="link" type="button" onClick={onSignOut}>{t('sign_out')}</button>}
      </header>
      <div className="start-body">
        <div className="start-head">
          <h1 className="t-display">{t('start_title')}</h1>
          <p className="t-lead">{t('start_sub')}</p>
        </div>
        <a href="#/scan" className="mode mode-scan" onClick={go('#/scan')}>
          <span className="mode-art" aria-hidden="true">
            <span className="mode-film"><Film width={76} /><span className="mode-sweep" /></span>
          </span>
          <span className="mode-text">
            <span className="mode-name">{t('start_scan')}</span>
            <span className="mode-sub">{t('start_scan_sub')}</span>
          </span>
          <span className="mode-go" aria-hidden="true"><ArrowRight size={20} /></span>
        </a>
        <a href="#/consult" className="mode mode-voice" onClick={go('#/consult')}>
          <span className="mode-art" aria-hidden="true">
            <span className="mode-wave">{WAVE.map((h, i) => <i key={i} style={{ '--h': h, '--d': `${(i % 8) * 90}ms` } as React.CSSProperties} />)}</span>
          </span>
          <span className="mode-text">
            <span className="mode-name">{t('start_dictate')}</span>
            <span className="mode-sub">{readDraft() ? t('start_dictate_draft') : t(online ? 'start_dictate_on' : 'start_dictate_off')}</span>
          </span>
          <span className="mode-go" aria-hidden="true"><ArrowRight size={20} /></span>
        </a>
        {clinician && <p className="t-small start-note">{t('start_ai')}</p>}
        <a href="#/about" className="link" style={{ minHeight: 48, display: 'inline-flex', alignItems: 'center' }} onClick={go('#/about')}>{t('about_link')}</a>
      </div>
      <Dock current="screen" tabs={tabs} />
    </main>
  );
}
