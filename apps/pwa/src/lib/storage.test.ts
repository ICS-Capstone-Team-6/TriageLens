import { describe, expect, it } from 'vitest';
import { LOW_FREE_BYTES, readStorage, storageWarning } from './storage';

describe('storageWarning', () => {
  it('is quiet when there is room and the browser keeps the data', () => {
    expect(storageWarning({ persisted: true, freeBytes: LOW_FREE_BYTES * 5 })).toBeNull();
  });
  it('is quiet when the browser cannot say', () => {
    expect(storageWarning({ persisted: null, freeBytes: null })).toBeNull();
  });
  it('warns when space is low, even if the data is kept', () => {
    expect(storageWarning({ persisted: true, freeBytes: LOW_FREE_BYTES - 1 })).toBe('low');
  });
  it('warns when the browser did not agree to keep the data', () => {
    expect(storageWarning({ persisted: false, freeBytes: LOW_FREE_BYTES * 5 })).toBe('not_kept');
  });
  it('shows low space first when both apply', () => {
    expect(storageWarning({ persisted: false, freeBytes: 0 })).toBe('low');
  });
});

describe('readStorage', () => {
  it('reports free space as quota minus usage', async () => {
    const s = await readStorage({ storage: { persisted: async () => true, estimate: async () => ({ usage: 30, quota: 100 }) } });
    expect(s).toEqual({ persisted: true, freeBytes: 70 });
  });
  it('returns unknowns when the browser has no storage API', async () => {
    expect(await readStorage({})).toEqual({ persisted: null, freeBytes: null });
  });
  it('returns unknowns when the calls fail', async () => {
    const s = await readStorage({ storage: { persisted: () => Promise.reject(new Error('x')), estimate: () => Promise.reject(new Error('x')) } });
    expect(s).toEqual({ persisted: null, freeBytes: null });
  });
});
