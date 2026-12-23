// 日織夜織: which look is on. Runs in <head>, so the right colours are there from the first paint.
// The clock decides (day from 6:00 to 18:00). The header button overrides it until the next change.
window.LOOK = (function () {
  const KEY = 'knitflix_look';
  const DAWN = 6, DUSK = 18;
  const BAR = { day: '#FAF5EA', night: '#2B1B16' };

  const byClock = () => { const h = new Date().getHours(); return h >= DAWN && h < DUSK ? 'day' : 'night'; };
  function nextChange() {
    const t = new Date(), h = t.getHours();
    t.setHours(h < DAWN ? DAWN : h < DUSK ? DUSK : 24 + DAWN, 0, 0, 0);
    return t.getTime();
  }
  function chosen() {
    try {
      const c = JSON.parse(localStorage.getItem(KEY));
      return c && c.until > Date.now() && BAR[c.look] ? c.look : null;
    } catch (e) { return null; }
  }
  function apply(look) {
    document.documentElement.dataset.look = look;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[look]);
  }
  apply(chosen() || byClock());

  return {
    get: () => document.documentElement.dataset.look,
    set(look) {
      try {
        if (look === byClock()) localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, JSON.stringify({ look, until: nextChange() }));
      } catch (e) {}
      apply(look);
    },
    // Follows the clock; true if the look changed.
    tick() {
      const look = chosen() || byClock();
      if (look === document.documentElement.dataset.look) return false;
      apply(look);
      return true;
    },
  };
})();
