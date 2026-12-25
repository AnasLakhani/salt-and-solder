/* Salt & Solder: saving. The shop is kept on this device and nowhere else: no accounts, and nothing is sent anywhere.
   Inside the phone apps the app keeps a second copy (see android/ and ios/), because a phone may tidy away what a web page has stored. */
(function () {
  const SS = globalThis.SS = globalThis.SS || {}, KEY = 'salt-and-solder.save', SET = 'salt-and-solder.settings', app = globalThis.SSApp; // app: { load() -> string, save(string) }
  const read = f => { try { return JSON.parse(f()); } catch { return null; } }, get = k => read(() => localStorage.getItem(k));
  const put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; /* private browsing: play on without saving */ } };
  const game = s => s && s.sim ? s : null, age = s => s ? +s.at || 0 : -1, room = put(KEY + '.try', 1) && put(KEY + '.try', null);
  SS.save = {
    settings: () => Object.assign({ music: .6, sfx: .8, quality: 'high' }, get(SET)), putSettings: s => put(SET, { music: s.music, sfx: s.sfx, quality: s.quality }),
    get kept() { return room || !!app; },                          // false: this browser will not let the page keep anything
    load() { const a = game(get(KEY)), b = app ? game(read(() => app.load())) : null; return age(b) > age(a) ? b : a; },
    write(sim, played) { const s = { v: 1, at: Date.now(), played: Math.floor(played), sim }; put(KEY, s); if (app) app.save(JSON.stringify(s)); },
    clear() { put(KEY, null); if (app) app.save(''); },
  };
})();
