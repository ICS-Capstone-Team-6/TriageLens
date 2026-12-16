import { expect, it } from 'vitest';
import { isMadeUp } from './madeUp';

it('marks test and fake facilities, and no others', () => {
  expect(isMadeUp('TEST 37 Military Hospital')).toBe(true);
  expect(isMadeUp('FAKE Clinic Wa')).toBe(true);
  expect(isMadeUp('37 Military Hospital')).toBe(false);
  expect(isMadeUp('Testimony Clinic')).toBe(false);
});
