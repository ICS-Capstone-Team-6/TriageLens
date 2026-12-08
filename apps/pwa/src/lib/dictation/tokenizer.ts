// Turns Moonshine token ids back into text, following the decoder in its tokenizer.json:
// "▁" becomes a space, <0xNN> byte tokens are joined as UTF-8, one leading space is dropped,
// and special tokens are skipped. Only decoding is needed; the model never reads text.
export interface Vocab { pieces: string[]; special: Set<number> }

export function vocabFrom(tokenizerJson: unknown): Vocab {
  const t = tokenizerJson as { model?: { vocab?: Record<string, number> }; added_tokens?: { id: number; content: string; special?: boolean }[] };
  const pieces: string[] = [];
  for (const [piece, id] of Object.entries(t.model?.vocab ?? {})) pieces[id] = piece;
  const special = new Set<number>();
  for (const a of t.added_tokens ?? []) { pieces[a.id] = a.content; special.add(a.id); }
  if (pieces.length < 100) throw new Error('tokenizer has no vocabulary');
  return { pieces, special };
}

const BYTE = /^<0x([0-9A-Fa-f]{2})>$/;

export function decodeIds(ids: number[], v: Vocab): string {
  const bytes: number[] = [];
  const enc = new TextEncoder();
  for (const id of ids) {
    if (v.special.has(id)) continue;
    const p = v.pieces[id];
    if (p === undefined) continue;
    const b = BYTE.exec(p);
    if (b) bytes.push(parseInt(b[1], 16));
    else bytes.push(...enc.encode(p.replaceAll('▁', ' ')));
  }
  const s = new TextDecoder().decode(new Uint8Array(bytes));
  return s.startsWith(' ') ? s.slice(1) : s;
}
