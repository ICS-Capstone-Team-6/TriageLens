// Cuts microphone audio into phrases for the offline speech model, so text appears a second
// or two after each pause instead of only at the end. Energy-based voice detection with an
// adaptive noise floor (clinic rooms are not quiet). Pure: fed 16 kHz frames, it calls
// back with a draft of the phrase so far (shown greyed) and with each finished phrase.
export interface SegmenterOptions {
  sampleRate: number;
  silenceMs: number; // a pause this long ends a phrase
  maxPhraseMs: number; // a phrase is cut at this length, even with no pause
  draftEveryMs: number; // how often to ask for a draft while someone is talking
  preRollMs: number; // audio kept from before speech starts, so first sounds are not lost
  minSpeechMs: number; // shorter bursts (a cough, a door) are dropped
}

export const DEFAULTS: SegmenterOptions = { sampleRate: 16_000, silenceMs: 650, maxPhraseMs: 14_000, draftEveryMs: 1_600, preRollMs: 250, minSpeechMs: 300 };

export function rms(f: Float32Array): number {
  let s = 0;
  for (let i = 0; i < f.length; i++) s += f[i] * f[i];
  return Math.sqrt(s / Math.max(1, f.length));
}

export class Segmenter {
  private o: SegmenterOptions;
  private floor = 0.004;
  private phrase: Float32Array[] = [];
  private phraseLen = 0;
  private pre: Float32Array[] = [];
  private preLen = 0;
  private speaking = false;
  private speechLen = 0;
  private silentLen = 0;
  private sinceDraft = 0;
  /** Last frame's level from 0 to 1, for the live waveform. */
  level = 0;

  constructor(private onDraft: (a: Float32Array) => void, private onPhrase: (a: Float32Array) => void, opts: Partial<SegmenterOptions> = {}) {
    this.o = { ...DEFAULTS, ...opts };
  }

  private ms(n: number) { return (n / this.o.sampleRate) * 1000; }

  private join(parts: Float32Array[], len: number) {
    const out = new Float32Array(len);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }

  push(frame: Float32Array) {
    const e = rms(frame);
    this.level = Math.min(1, e / 0.12);
    const voiced = e > Math.max(0.012, this.floor * 3.2);
    // The noise floor follows quiet frames only, slowly.
    if (!voiced) this.floor = this.floor * 0.97 + e * 0.03;

    if (!this.speaking) {
      this.pre.push(frame); this.preLen += frame.length;
      while (this.pre.length > 1 && this.ms(this.preLen - this.pre[0].length) >= this.o.preRollMs) { this.preLen -= this.pre[0].length; this.pre.shift(); }
      if (!voiced) return;
      this.speaking = true;
      this.phrase = [...this.pre]; this.phraseLen = this.preLen;
      this.pre = []; this.preLen = 0;
      this.speechLen = 0; this.silentLen = 0; this.sinceDraft = 0;
      return;
    }
    this.phrase.push(frame); this.phraseLen += frame.length;
    this.sinceDraft += frame.length;
    if (voiced) { this.speechLen += frame.length; this.silentLen = 0; } else this.silentLen += frame.length;

    if (this.ms(this.silentLen) >= this.o.silenceMs || this.ms(this.phraseLen) >= this.o.maxPhraseMs) return this.end();
    if (this.ms(this.sinceDraft) >= this.o.draftEveryMs && this.ms(this.speechLen) >= this.o.minSpeechMs) {
      this.sinceDraft = 0;
      this.onDraft(this.join(this.phrase, this.phraseLen));
    }
  }

  /** Ends the current phrase now (the worker pressed pause or stop). */
  end() {
    if (this.speaking && this.ms(this.speechLen) >= this.o.minSpeechMs) this.onPhrase(this.join(this.phrase, this.phraseLen));
    this.speaking = false;
    this.phrase = []; this.phraseLen = 0; this.speechLen = 0; this.silentLen = 0; this.sinceDraft = 0;
  }
}
