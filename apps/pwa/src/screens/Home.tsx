// Scan: age band, then the photo (camera on a phone, drop zone on a computer). The screen is in
// src/redesign (CaptureScreen); this keeps the name and props the app uses.
import { CaptureScreen } from '../redesign/CaptureScreen';
import type { AgeBand } from '../lib/records';

export { useOnline } from '../lib/useOnline';

interface Props {
  age: AgeBand | 'under15' | null;
  onAge: (a: AgeBand | 'under15' | null) => void;
  onFile: (f: File) => void;
  ready: boolean;
  modelReady: boolean;
  onMonitor: () => void;
  backendNote: boolean;
  demo?: boolean;
}

export function Home({ age, onAge, onFile, ready, modelReady, onMonitor, backendNote }: Props) {
  return <CaptureScreen age={age} onAge={onAge} onFile={onFile} ready={ready} modelReady={modelReady} onMonitor={onMonitor} backendNote={backendNote} />;
}
