// The app changes screens without loading a page, so a screen reader is not told. When a new main
// heading appears, name the page after it and move focus there (WCAG 2.4.2, 2.4.3).
export function announceScreens(root: HTMLElement = document.body): () => void {
  let last: string | null = null;
  const check = () => {
    const h = root.querySelector('h1');
    const name = h?.textContent?.trim();
    if (!h || !name || name === last) return;
    const first = last === null;
    last = name;
    document.title = `${name} · TriageLens`;
    // Leave focus alone on first load, and while the person is typing or inside a dialog.
    if (first || document.activeElement?.closest('input, textarea, select, [role="dialog"], [role="alertdialog"]')) return;
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  };
  const watch = new MutationObserver(check);
  watch.observe(root, { childList: true, subtree: true, characterData: true });
  check();
  return () => watch.disconnect();
}
