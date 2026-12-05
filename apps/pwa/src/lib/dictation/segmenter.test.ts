// Phrase cutting for the offline speech model (E8-11).
import { describe, expect, it } from 'vitest';
import { Segmenter } from './segmenter';
import { decodeIds, vocabFrom } from './tokenizer';

const SR = 16_000, FRAME = 1024;
const tone = (ms: number, amp: number) => {
  const n = Math.round((ms / 1000) * SR), out: Float32Array[] = [];
  for (let i = 0; i < n; i += FRAME) out.push(Float32Array.from({ length: Math.min(FRAME, n - i) }, (_, k) => amp * Math.sin((i + k) / 5)));
  return out;
};

function run(parts: [number, number][]) {
  const drafts: number[] = [], phrases: number[] = [];
  const s = new Segmenter((a) => drafts.push(a.length), (a) => phrases.push(a.length));
  for (const [ms, amp] of parts) for (const f of tone(ms, amp)) s.push(f);
  return { s, drafts, phrases };
}

describe('Segmenter', () => {
  it('sends one phrase after a pause, with drafts while talking', () => {
    const r = run([[500, 0.001], [3000, 0.2], [900, 0.001]]);
    expect(r.phrases).toHaveLength(1);
    expect(r.drafts.length).toBeGreaterThanOrEqual(1);
    expect(r.phrases[0] / SR).toBeGreaterThan(3); // includes the pre-roll and the pause
  });
  it('splits two phrases on a pause', () => {
    expect(run([[1000, 0.2], [800, 0.001], [1000, 0.2], [800, 0.001]]).phrases).toHaveLength(2);
  });
  it('drops a short burst like a cough or a door', () => {
    expect(run([[150, 0.3], [900, 0.001]]).phrases).toHaveLength(0);
  });
  it('cuts a long phrase with no pause', () => {
    expect(run([[30_000, 0.2]]).phrases.length).toBeGreaterThanOrEqual(2);
  });
  it('sends the open phrase when stopped', () => {
    const r = run([[1200, 0.2]]);
    expect(r.phrases).toHaveLength(0);
    r.s.end();
    expect(r.phrases).toHaveLength(1);
  });
  it('treats steady background noise as silence', () => {
    expect(run([[5000, 0.008]]).phrases).toHaveLength(0);
  });
});

describe('Moonshine token decoding', () => {
  const v = vocabFrom({
    model: { vocab: { '<unk>': 0, '<s>': 1, '</s>': 2, '<0xC2>': 3, '<0xB0>': 4, '▁Pulse': 5, '▁': 6, '96': 7, ',': 8, '▁temp': 9, 'C': 10, ...Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`x${i}`, 100 + i])) } },
    added_tokens: [{ id: 0, content: '<unk>' }, { id: 1, content: '<s>' }, { id: 2, content: '</s>' }],
  });
  it('joins pieces, spaces and UTF-8 byte tokens, and drops the leading space and specials', () => {
    expect(decodeIds([1, 5, 6, 7, 8, 9, 6, 3, 4, 10, 2], v)).toBe('Pulse 96, temp °C');
  });
});
