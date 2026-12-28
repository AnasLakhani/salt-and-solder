// Sound inside the real game. PART=levels|volumes|pause picks an independent part, so the three can run side by side.
import fs from 'node:fs';
export default async ({ evaluate, reload, wait, mouse, log }) => {
  const part = process.env.PART || 'all', on = p => part === 'all' || part === p, save = JSON.parse(fs.readFileSync(`tools/saves/${process.env.STAGE || 'b'}.json`, 'utf8')); save.at = Date.now();
  await reload(`SS.save.write = () => {}; localStorage.setItem('salt-and-solder.save', ${JSON.stringify(JSON.stringify(save))})`); await wait(500);
  let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; log(v ? 'PASS' : 'FAIL', n, x); };
  ok('silent before the first tap', await evaluate(`SS.game.audio.stats().state`) === 'locked');
  await evaluate(`(() => { const a = SS.game.audio, o = a.sfx; window.heard = {}; a.sfx = (n, p) => { heard[n] = (heard[n] || 0) + 1; return o(n, p); }; })()`); await evaluate(fs.readFileSync('tools/pilot.js', 'utf8'));
  const b = await evaluate(`(() => { const r = document.querySelector('#play').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await mouse('down', ...b); await wait(60); await mouse('up', ...b); await wait(1200);
  ok('a click starts the sound', await evaluate(`SS.game.audio.stats().state`) === 'running');
  await evaluate(`(() => { const N = SS.game.audio._dev.graph(), c = N.trim.context, an = c.createAnalyser(); an.fftSize = 32768; N.trim.connect(an); const d = new Float32Array(an.fftSize); window.level = async (secs) => { let pk = 0, s = 0, n = 0; const end = performance.now() + secs * 1000; while (performance.now() < end) { await new Promise(r => setTimeout(r, 300)); an.getFloatTimeDomainData(d); for (const v of d) { pk = Math.max(pk, Math.abs(v)); s += v * v; n++; } } return { rms: +(9.5 + 10 * Math.log10(s / n + 1e-12)).toFixed(1), peak: +(9.5 + 20 * Math.log10(pk + 1e-9)).toFixed(1) } /* read before the soft lid, which adds 9.5 dB */; }; pilot.auto = true; })()`);
  if (on('levels')) { const full = await evaluate(`await level(6)`); ok('music and effects are audible', full.rms > -30 && full.peak < -1, JSON.stringify(full)); }
  if (on('volumes')) {
    const only = {}; await evaluate(`SS.game.audio.set({ music: 0, sfx: 1 })`); await wait(700); only.sfx = await evaluate(`await level(3)`); await evaluate(`SS.game.audio.set({ music: 1, sfx: 0 })`); await wait(700); only.music = await evaluate(`await level(3)`); ok('each volume works alone', only.music.rms > -30 && only.sfx.rms > -45, JSON.stringify(only));
    await evaluate(`SS.game.audio.set({ music: 0, sfx: 0 })`); await wait(1500); const mute = await evaluate(`await level(1)`); ok('both at zero is silent', mute.rms < -60, JSON.stringify(mute));
  }
  if (on('pause')) {
    const gains = () => evaluate(`(() => { const N = SS.game.audio._dev.graph(); return [N.music.gain.value, N.shade.frequency.value]; })()`), before = await gains(); await evaluate(`SS.game.ui.pause()`); await wait(1200); const during = await gains(), heard = await evaluate(`await level(2)`); await evaluate(`SS.game.ui.close()`); await wait(1200); const after = await gains();
    ok('a paused game plays its music softly', during[0] < before[0] * .5 && during[1] < before[1] * .2 && heard.rms > -60, JSON.stringify([before, during, heard.rms])); ok('and resuming brings it back', Math.abs(after[0] / before[0] - 1) < .1 && after[1] > before[1] * .7, JSON.stringify(after));
    await evaluate(`SS.game.audio.suspend(true)`); await wait(500); ok('hiding the page stops it', await evaluate(`SS.game.audio.stats().state`) === 'suspended'); await evaluate(`SS.game.audio.suspend(false)`); await wait(800); const back = await evaluate(`await level(1.5)`); ok('coming back resumes it', await evaluate(`SS.game.audio.stats().state`) === 'running' && back.rms > -40, JSON.stringify(back)); }
  const st = await evaluate(`SS.game.audio.stats()`); ok('no late notes', st.late < 6, JSON.stringify(st).slice(0, 220)); log('heard', JSON.stringify(await evaluate('heard'))); log(bad ? bad + ' problems' : 'all good');
};
