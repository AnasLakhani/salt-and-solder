/* Salt & Solder: each phone app stores a second copy in case the system clears the web view.
   On iOS players can also back up a shop to Files or opt into automatic backups to iCloud. */
(function () {
  const SS = globalThis.SS = globalThis.SS || {}, KEY = 'salt-and-solder.save', SET = 'salt-and-solder.settings', app = globalThis.SSApp; // app: { load() -> string, save(string) }
  const read = f => { try { return JSON.parse(f()); } catch { return null; } }, get = k => read(() => localStorage.getItem(k));
  const put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; /* private browsing: play on without saving */ } };
  const game = s => s && s.sim ? s : null, age = s => s ? +s.at || 0 : -1, room = put(KEY + '.try', 1) && put(KEY + '.try', null);
  // Test the backup's contents in a separate shop before showing the restore prompt.
  // Keep this stricter than ordinary load(), which still accepts older saves with missing fields.
  const damaged = 'Choose a complete Salt & Solder backup. Your current shop is safe.';
  function check(s) {
    const v = s?.sim, count = n => Number.isSafeInteger(n) && n >= 0;
    if (s?.v !== 1 || v?.v !== 1 || !count(s.at) || !Number.isFinite(new Date(s.at).getTime()) || !count(s.played) ||
        !count(v.money) || !count(v.earned) || !count(v.served) || !Number.isFinite(v.time) || v.time < 0 ||
        !Array.isArray(v.built) || !SS.data.START.built.every(id => v.built.includes(id)) ||
        !Number.isFinite(v.player?.x) || !Number.isFinite(v.player?.z) || !Array.isArray(v.player?.carry) ||
        !v.stations?.dockA || !v.stations.benchRadio || !v.rep || !v.up) throw new Error(damaged);
    const clean = SS.createSim({ save: v, seed: 1 }).serialize();
    if (clean.served !== v.served || !v.built.every(id => clean.built.includes(id))) throw new Error(damaged);
    return { v: 1, at: s.at, played: s.played, sim: clean };
  }
  const backup = typeof app?.backup !== 'function' ? null : {
    canUndo: app.canUndo,
    cloud: () => app.backup('status'),
    setAuto: (on, expected = null) => app.backup(on ? 'enable' : 'disable', expected === null ? '' : String(expected)),
    async export() { return (await app.backup('export', JSON.stringify(check(SS.save.load())))) === true; },
    async open(source = false) {
      const text = await app.backup(source === 'cloud' ? 'cloud' : source === true ? 'previous' : 'open');
      if (text === null) return null; // Files was cancelled
      return check(read(() => text));
    },
    async restore(file) {
      // The UI has confirmed. Store the old shop first, even if WebKit has no room for a local copy.
      const next = check(file);
      await app.backup('checkpoint', JSON.stringify(check(SS.save.load())));
      backup.canUndo = true;
      SS.save.write(next.sim, next.played); // use today's timestamp so an older backup wins over the current save
    },
  };
  SS.save = {
    backup,
    settings: () => Object.assign({ music: .6, sfx: .8, quality: 'high' }, get(SET)), putSettings: s => put(SET, { music: s.music, sfx: s.sfx, quality: s.quality }),
    get kept() { return room || !!app; },                          // false: this browser will not let the page keep anything
    load() { const a = game(get(KEY)), b = app ? game(read(() => app.load())) : null; return age(b) > age(a) ? b : a; },
    write(sim, played) { const s = { v: 1, at: Date.now(), played: Math.floor(played), sim }; put(KEY, s); if (app) app.save(JSON.stringify(s)); },
    clear() { put(KEY, null); if (app) app.save(''); if (backup) backup.canUndo = false; },
  };
})();
