// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { clearDraft, DRAFT_TTL_MS, keepDraft, readDraft } from './draft';

const d = { text: 'Cough for three weeks.', phase: 'review' as const, typed: false, usedEngine: 'web-speech' as const, edits: {}, removed: [] };
afterEach(clearDraft);

describe('consult draft', () => {
  it('keeps the notes until cleared', () => {
    keepDraft(d, 1000);
    expect(readDraft(2000)?.text).toBe(d.text);
    clearDraft();
    expect(readDraft(2000)).toBeNull();
  });
  it('drops notes no one touched for 2 hours, so the next person never sees them', () => {
    keepDraft(d, 0);
    expect(readDraft(DRAFT_TTL_MS + 1)).toBeNull();
  });
  it('keeps nothing for an empty consult', () => {
    keepDraft({ ...d, text: '  ' });
    expect(readDraft()).toBeNull();
  });
  it('never writes to the phone storage', () => {
    keepDraft(d);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
