// Save, reload, carry on, pause, start over, and offline earnings, all through the real buttons.
import fs from 'node:fs';
export default async ({ evaluate, shot, wait, log, key }) => {
  const st = () => evaluate(`(() => { const s = SS.game.sim.state; return { time: +s.time.toFixed(1), money: s.money, built: Object.keys(s.built).length, started: SS.game.ui.started }; })()`), click = sel => evaluate(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return 'missing'; b.click(); return b.textContent.trim().slice(0, 30); })()`), out = 'dev/save'; fs.mkdirSync(out, { recursive: true });
  const ok = (n, c, x) => log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + JSON.stringify(x) : ''));
  await evaluate('localStorage.clear(); location.reload()'); await wait(1800); ok('fresh title says Play', await evaluate(`document.querySelector('#play').textContent`) === 'Play');
  await click('#play'); await wait(2600); await evaluate(fs.readFileSync('tools/pilot.js', 'utf8')); await evaluate('pilot.auto = true'); await wait(9000); const a = await st(); ok('played and built', a.built >= 5 && a.time > 5, a);
  await evaluate(`dispatchEvent(new Event('pagehide')); location.reload()`); await wait(1800); const label = await evaluate(`document.querySelector('#play').textContent`); ok('title offers Carry on', label === 'Carry on', label); const b = await st(); ok('progress restored', b.built === a.built && Math.abs(b.time - a.time) < 2, b);
  await click('#play'); await wait(2500); await key('Escape'); await wait(500); await shot(out + '/paused.png'); const t1 = (await st()).time; await wait(900); const t2 = (await st()).time; ok('pause freezes the shop', t1 === t2, [t1, t2]);
  const btn = await evaluate(`[...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => (b.dataset.act || b.id || '') + ':' + b.textContent.trim()).join(' | ')`); log('buttons', btn);
  await evaluate(`[...document.querySelectorAll('[data-act=ask]')].filter(b => b.offsetParent)[0]?.click()`); await wait(300); await evaluate(`[...document.querySelectorAll('[data-act=wipe]')].filter(b => b.offsetParent)[0]?.click()`); await wait(900); const c = await st(); ok('start over resets', c.built === 4 && c.money === await evaluate('SS.data.START.money'), c); await shot(out + '/reset.png');
  await wait(1200); ok('time runs again after start over', (await st()).time > c.time, await st());
  // away for an hour with a crew
  const s = JSON.parse(fs.readFileSync('tools/saves/b.json', 'utf8')); s.at = Date.now() - 3600e3; await evaluate(`SS.save.write = () => {}; localStorage.setItem('salt-and-solder.save', ${JSON.stringify(JSON.stringify(s))}); location.reload()`); await wait(1800); await click('#play'); await wait(2600); await shot(out + '/offline.png'); const d = await st(); ok('away earnings paid once', d.money > s.sim.money, d);
};
