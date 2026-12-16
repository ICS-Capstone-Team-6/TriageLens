// Design checks for the redesign (Tailwind). Same bars as src/ui/design.test.ts: text 4.5:1,
// icons and control edges 3:1 (WCAG 1.4.3, 1.4.11), every control at least 48px (NFR-USAB-02),
// and the zone words in their own dark ink (TRD 7.3, H8).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = import.meta.dirname;
const css = readFileSync(join(DIR, 'redesign.css'), 'utf8');
const root = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map((m) => m[1]).join('\n');
const tok: Record<string, string> = {};
for (const m of root.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) tok[m[1]] = m[2].toLowerCase();

const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const lum = ([r, g, b]: [number, number, number]) => {
  const ch = (x: number) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};
const contrast = (a: string, b: string) => { const [hi, lo] = [lum(rgb(a)), lum(rgb(b))].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const over = (fg: string, bg: string, alpha: number) => '#' + rgb(fg).map((c, i) => Math.round(c * alpha + rgb(bg)[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('');

describe('redesign tokens', () => {
  it('reads the tokens', () => { expect(tok.background).toBe('#f1f0f6'); expect(tok['zone-refer-ink']).toBeDefined(); });

  const text: [string, string, string][] = [
    ['body on page', 'foreground', 'background'],
    ['body on card', 'card-foreground', 'card'],
    ['muted text on page', 'muted-foreground', 'background'],
    ['muted text on card', 'muted-foreground', 'card'],
    ['muted text on muted', 'muted-foreground', 'muted'],
    ['white on primary', 'primary-foreground', 'primary'],
    ['brand ink on brand', 'brand-ink', 'brand'],
    ['lime ink on lime', 'lime-ink', 'lime'],
    ['accent text on accent', 'accent-foreground', 'accent'],
    ['soft blue ink on soft blue', 'brand-soft-ink', 'brand-soft'],
    ['refer now words on their field', 'zone-refer-ink', 'zone-refer'],
    ['not sure words on their field', 'zone-unsure-ink', 'zone-unsure'],
    ['low risk words on their field', 'zone-low-ink', 'zone-low'],
    ['refer now words on a card', 'zone-refer-ink', 'card'],
    ['not sure words on a card', 'zone-unsure-ink', 'card'],
    ['low risk words on a card', 'zone-low-ink', 'card'],
  ];
  it.each(text)('%s is at least 4.5:1', (_, fg, bg) => { expect(contrast(tok[fg], tok[bg])).toBeGreaterThanOrEqual(4.5); });

  it('zone words are at least 7:1 on their field (TRD 7.3)', () => {
    for (const z of ['refer', 'unsure', 'low']) expect(contrast(tok[`zone-${z}-ink`], tok[`zone-${z}`])).toBeGreaterThanOrEqual(7);
  });
  it('white at 80% on royal blue is at least 4.5:1 (card captions)', () => {
    expect(contrast(over('#ffffff', tok.brand, 0.8), tok.brand)).toBeGreaterThanOrEqual(4.5);
  });
  it('inactive nav words (white at 75%) are at least 4.5:1 on the dark bar', () => {
    expect(contrast(over('#ffffff', tok.primary, 0.75), tok.primary)).toBeGreaterThanOrEqual(4.5);
  });
  const graphics: [string, string, string][] = [
    ['control edge on card', 'input', 'card'],
    ['control edge on page', 'input', 'background'],
    ['focus ring on page', 'ring', 'background'],
    ['refer now icon on its field', 'zone-refer-icon', 'zone-refer'],
    ['not sure icon on its field', 'zone-unsure-icon', 'zone-unsure'],
    ['low risk icon on its field', 'zone-low-icon', 'zone-low'],
    ['refer now icon on a card', 'zone-refer-icon', 'card'],
    ['not sure icon on a card', 'zone-unsure-icon', 'card'],
    ['low risk icon on a card', 'zone-low-icon', 'card'],
  ];
  it.each(graphics)('%s is at least 3:1', (_, fg, bg) => { expect(contrast(tok[fg], tok[bg])).toBeGreaterThanOrEqual(3); });
  it('lime is not used for a clinical zone (too close to Low risk green)', () => {
    expect(tok.lime).not.toBe(tok['zone-low']);
    expect(readdirSync(DIR).filter((f) => /^Result/.test(f) && /\blime\b/.test(readFileSync(join(DIR, f), 'utf8')))).toEqual([]);
  });
});

describe('redesign touch targets are at least 48px (NFR-USAB-02)', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.tsx'));
  const big = /\b(min-h-(1[2-9]|[2-9]\d)|h-(1[2-9]|[2-9]\d)|size-(1[2-9]|[2-9]\d))\b/;
  const tags = files.flatMap((f) => [...readFileSync(join(DIR, f), 'utf8').matchAll(/<(button|a|Button|ToggleGroupItem|Input)\b([^>]*)>/g)].map((m) => ({ f, tag: m[1], attrs: m[2] })));
  const withClass = tags.filter((t) => /className=/.test(t.attrs));
  it('finds controls', () => { expect(withClass.length).toBeGreaterThan(8); });
  it.each(withClass.map((t) => [`${t.f} <${t.tag}>`, t.attrs] as const))('%s is at least 48px tall', (_, attrs) => {
    expect(attrs).toMatch(big);
  });
});
