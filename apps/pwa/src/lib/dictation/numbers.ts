// Spoken numbers to digits, so the vitals patterns read "one eighteen over seventy six"
// the same as "118 over 76". Moonshine already writes most numbers as digits; Web Speech
// sometimes does not. Character positions are kept by mapping each output range back to
// the input, so evidence quotes still point at what was said.
const UNITS: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const WORD = /^(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety|hundred|point|and)$/i;

/** Value of one run of number words, or null. Handles "one hundred and eighteen", "one eighteen" (= 118), "thirty eight point one". */
export function wordsToNumber(words: string[]): number | null {
  const w = words.map((x) => x.toLowerCase());
  const point = w.indexOf('point');
  if (point >= 0) {
    const whole = wordsToNumber(w.slice(0, point));
    const digits = w.slice(point + 1).map((d) => UNITS[d]);
    if (whole === null || digits.length === 0 || digits.some((d) => d === undefined || d > 9)) return null;
    return Number(`${whole}.${digits.join('')}`);
  }
  // Pieces: each is a value below 100, or a "hundred" multiplier.
  const parts: number[] = [];
  let i = 0;
  let current = 0, sawHundred = false;
  while (i < w.length) {
    const x = w[i];
    if (x === 'and') { i++; continue; }
    if (x === 'hundred') {
      const mult = !sawHundred && parts.length === 1 && parts[0] < 10 ? parts.pop()! : current || 1;
      if (parts.length) return null;
      current = mult * 100; sawHundred = true; i++; continue;
    }
    if (x in TENS) {
      let v = TENS[x];
      if (i + 1 < w.length && w[i + 1] in UNITS && UNITS[w[i + 1]] < 10) { v += UNITS[w[i + 1]]; i++; }
      if (sawHundred) current += v; else parts.push(v);
      i++; continue;
    }
    if (x in UNITS) {
      if (sawHundred) current += UNITS[x]; else parts.push(UNITS[x]);
      i++; continue;
    }
    return null;
  }
  if (sawHundred) return parts.length ? null : current;
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  // "one eighteen" = 118, "one forty" = 140: a single digit then a two-digit piece.
  if (parts.length === 2 && parts[0] < 10 && parts[1] >= 10) return parts[0] * 100 + parts[1];
  return null;
}

export interface Normalised {
  text: string;
  /** For each character of `text`, its index in the original string. */
  map: number[];
}

/** Replaces runs of number words with digits; also "percent" -> "%" stays as words for the patterns. */
export function normaliseNumbers(input: string): Normalised {
  const out: string[] = [];
  const map: number[] = [];
  const re = /[A-Za-z]+|[^A-Za-z]+/g;
  const tokens: { s: string; at: number }[] = [];
  for (let m = re.exec(input); m; m = re.exec(input)) tokens.push({ s: m[0], at: m.index });
  let i = 0;
  const emit = (s: string, at: number, len: number) => {
    // Spread the new characters over the original span, so the first and last map to its ends.
    for (let k = 0; k < s.length; k++) { out.push(s[k]); map.push(at + (s.length === len ? k : Math.round((k * (len - 1)) / Math.max(1, s.length - 1)))); }
  };
  while (i < tokens.length) {
    const t = tokens[i];
    if (WORD.test(t.s) && !/^(?:and|point|oh)$/i.test(t.s)) {
      // Collect number words separated only by spaces or hyphens.
      let j = i; const words: string[] = [];
      let end = i;
      while (j < tokens.length) {
        const tj = tokens[j];
        if (/[A-Za-z]/.test(tj.s)) {
          if (!WORD.test(tj.s)) break;
          words.push(tj.s); end = j; j++;
        } else if (/^[\s-]+$/.test(tj.s)) j++;
        else break;
      }
      // Trailing "and" or "point" is not part of the number.
      while (words.length && /^(?:and|point)$/i.test(words[words.length - 1])) { words.pop(); end -= 2; }
      const v = words.length ? wordsToNumber(words) : null;
      if (v !== null) {
        const from = t.at;
        const last = tokens[end];
        emit(String(v), from, last.at + last.s.length - from);
        i = end + 1;
        continue;
      }
    }
    emit(t.s, t.at, t.s.length);
    i++;
  }
  return { text: out.join(''), map };
}
