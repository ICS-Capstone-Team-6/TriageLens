// The Android app (Capacitor) only passes the WebView's camera and microphone requests on to
// Android when the manifest declares them. A missing line means the request is refused without a
// prompt: the camera falls back to the file picker, and dictation cannot hear anything (E8-11).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
const declared = (p: string) => manifest.includes(`<uses-permission android:name="android.permission.${p}" />`);

describe('Android manifest', () => {
  it('declares the camera for the scan', () => expect(declared('CAMERA')).toBe(true));
  it('declares the microphone for dictation', () => {
    expect(declared('RECORD_AUDIO')).toBe(true);
    expect(declared('MODIFY_AUDIO_SETTINGS')).toBe(true);
  });
  it('does not require a microphone or camera to install', () => {
    expect(manifest).toMatch(/android\.hardware\.microphone" android:required="false"/);
    expect(manifest).toMatch(/android\.hardware\.camera" android:required="false"/);
  });
});
