/* Salt & Solder: starts the game and runs the loop. */
(function () {
  const SS = globalThis.SS, $ = id => document.getElementById(id);
  function boot() {
    const canvas = $('game'), store = SS.save, settings = store.settings(), first = store.load(); settings.hasSave = !!first; settings.kept = store.kept;

    // A stable handle around the simulation, so starting over swaps it without rewiring anything.
    let core = SS.createSim({ save: first && first.sim, seed: Date.now() & 0xffff }); const subs = [];
    const sim = { get state() { return core.state; }, on(t, f) { subs.push([t, f]); core.on(t, f); }, update: (dt, m) => core.update(dt, m), upgradeInfo: id => core.upgradeInfo(id), buyUpgrade: id => core.buyUpgrade(id), shiftInfo: id => core.shiftInfo(id), buyShift: id => core.buyShift(id), outfitInfo: id => core.outfitInfo(id), buyOutfit: id => core.buyOutfit(id), wear: id => core.wear(id), serialize: () => core.serialize(), applyOffline: s => core.applyOffline(s), pay: n => core.pay(n),
      replace(save) { core = SS.createSim({ save, seed: Date.now() & 0xffff }); for (const [t, f] of subs) core.on(t, f); } };

    const audio = SS.createAudio(); audio.set(settings);
    let ui = null, staged = false, playing = false, begun = false, paused = false, hiddenAt = 0, saveT = 4, moodT = 0, startedAt = first ? first.at : 0;
    const view = SS.createView({ canvas, sim, audio, settings, ui: () => ui }), input = SS.createInput(canvas), still = { x: 0, y: 0 }, move = { x: 0, z: 0 };
    const keep = force => { if (begun && (playing || force)) store.write(sim.serialize(), sim.state.time); };
    const away = secs => { const r = secs < 90 ? null : sim.applyOffline(secs); if (!r || !(r.coins > 0)) return false; ui.offline(r); return true; };

    const hooks = {
      start() { audio.unlock(); audio.music(true); playing = begun = true; view.begin(); if (startedAt) { away((Date.now() - startedAt) / 1000); startedAt = 0; } keep(true); },
      settings(s) { Object.assign(settings, s); store.putSettings(settings); audio.set(settings); if (s.quality) view.setQuality(settings.quality); },
      reset() { store.clear(); sim.replace(null); view.rebuild(); settings.hasSave = false; startedAt = 0; paused = false; audio.hush(false); if (playing) keep(true); },
      pause(on) { paused = !!on; audio.hush(on); if (on) keep(true); },
    };
    ui = SS.createUI({ sim, audio, settings, hooks, project: (x, y, z) => view.project(x, y, z), portrait: (canvas, look, o) => view.portrait(canvas, look, o) });
    let last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame); const dt = Math.min((now - last) / 1000, .1); last = now; if (dt <= 0) return;
      const run = playing && !paused; input.enabled = run && !view.cinematic;
      if (run) sim.update(dt, view.toWorld(input.enabled ? input.get() : still, move));
      view.update(dt, run); ui.update(dt); if (view.staged !== staged) $('ui').classList.toggle('staged', staged = view.staged); // clear the screen for the ending
      if ((moodT -= dt) < 0) { moodT = .5; const s = sim.state; audio.mood({ night: view.world.night || 0, rush: s.ferry.phase === 'docked', lit: s.lit }); }
      if (run && (saveT -= dt) < 0) { saveT = 5; keep(); }
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); keep(true); audio.suspend(true); } else { audio.suspend(false); last = performance.now(); if (playing && hiddenAt && !away((Date.now() - hiddenAt) / 1000)) ui.pause(); hiddenAt = 0; } }); // back from another app: the shop waits for you to press Resume
    addEventListener('pagehide', () => keep(true));
    SS.back = () => ui.back();                                       // the Android app asks this when the back button is pressed; false means nothing was open
    SS.game = { sim, view, ui, audio, input, settings, hooks };
    requestAnimationFrame(n => { last = n; frame(n); requestAnimationFrame(() => requestAnimationFrame(() => ui.ready())); }); // the first picture can take a few seconds on a phone: say Loading until it is up
  }
  try { boot(); } catch (e) { console.error(e); const f = globalThis.SS && SS.fail; f ? f(e) : document.body.append('This game needs WebGL, which this browser has switched off.'); }
})();
