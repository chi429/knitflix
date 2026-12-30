// Going between the three pages: the front page (/), the toolkit (/app/) and the game (/play/).
// Runs in <head>, because the browser asks how to show a page before it first draws it. The look of it is in pages.css.
(function () {
  const root = document.documentElement;
  const pathOf = (url) => { try { const u = new URL(url); return u.origin === location.origin ? u.pathname : null; } catch (e) { return null; } };
  const nav = window.navigation;

  // Switches it on. Here and not in pages.css, because the browser wants to know before <body>, and the style sheet
  // may come later than that: then the page would just open. Not for people who asked for less motion.
  const rule = document.createElement('style');
  rule.textContent = '@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }';
  document.head.append(rule);

  // Which way: 'on' to a page you open, 'back' to one you came from.
  function goingBack() {
    const a = nav && nav.activation;
    if (a && a.from && a.navigationType === 'traverse') {
      const at = (entry) => nav.entries().findIndex((e) => e.key === entry.key);
      return at(a.entry) < at(a.from);
    }
    return location.pathname === '/';
  }
  addEventListener('pagereveal', (e) => {
    if (!e.viewTransition) return;
    const back = goingBack();
    root.dataset.turn = back ? 'back' : 'on';
    e.viewTransition.ready.then(() => SOUND.turn(back), () => {});
    e.viewTransition.finished.finally(() => { delete root.dataset.turn; });
  });
  addEventListener('pageswap', (e) => { // the logo on the front page opens the front page again: nothing to show
    if (e.viewTransition && e.activation && pathOf(e.activation.entry.url) === location.pathname) e.viewTransition.skipTransition();
  });

  // A link with data-back is a way back. If its page is the one you came from, go back to it, so it is
  // where you left it and the browser's own Back does not lead here again. If not, it is a plain link.
  function pageBefore() {
    if (nav && nav.currentEntry) return pathOf(nav.entries()[nav.currentEntry.index - 1]?.url);
    return history.length > 1 && !location.hash ? pathOf(document.referrer) : null; // with a hash, the step before may be a tab of the app
  }
  addEventListener('click', (e) => {
    const link = e.target.closest && e.target.closest('a[data-back]');
    if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (pageBefore() !== link.pathname) return;
    e.preventDefault();
    history.back();
  });
})();
