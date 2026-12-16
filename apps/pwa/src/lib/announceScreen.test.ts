// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { announceScreens } from './announceScreen';

const tick = () => new Promise((done) => setTimeout(done, 0));
let stop = () => {};
afterEach(() => { stop(); document.body.innerHTML = ''; });

describe('announceScreens', () => {
  it('names the page and leaves focus alone on first load', () => {
    document.body.innerHTML = '<h1>Today</h1>';
    stop = announceScreens();
    expect(document.title).toBe('Today · TriageLens');
    expect(document.activeElement).toBe(document.body);
  });

  it('moves focus to the heading when the screen changes', async () => {
    document.body.innerHTML = '<h1>Today</h1>';
    stop = announceScreens();
    document.body.innerHTML = '<h1>Saved cases</h1>';
    await tick();
    expect(document.title).toBe('Saved cases · TriageLens');
    expect(document.activeElement?.textContent).toBe('Saved cases');
  });

  it('never pulls focus out of a field someone is typing in', async () => {
    document.body.innerHTML = '<h1>Map</h1><input />';
    stop = announceScreens();
    document.querySelector('input')!.focus();
    document.querySelector('h1')!.textContent = 'FAKE clinic';
    await tick();
    expect(document.activeElement?.tagName).toBe('INPUT');
  });
});
