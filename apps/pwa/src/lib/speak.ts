// Reading a result aloud. Only a voice that runs on the phone is used: it works with no signal,
// and the words are never sent to a speech service.
const voice = () => (typeof speechSynthesis === 'undefined' ? undefined
  : speechSynthesis.getVoices().find((v) => v.localService && v.lang.toLowerCase().startsWith('en')));

export const canSpeak = () => Boolean(voice());

/** Calls back when the phone's voices have loaded (some browsers load them late). */
export function onVoices(f: () => void) {
  if (typeof speechSynthesis === 'undefined') return () => {};
  speechSynthesis.addEventListener?.('voiceschanged', f);
  return () => speechSynthesis.removeEventListener?.('voiceschanged', f);
}

export function speak(text: string) {
  const v = voice();
  if (!v) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

export const stopSpeaking = () => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); };
