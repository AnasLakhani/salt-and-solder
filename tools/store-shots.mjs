// Stages the real game for the store pictures. env: SCENE=name (or a list), OUT=dir, TAG=prefix. Used by tools/make-store.mjs.
import fs from 'node:fs';
const day = f => 420 * 6 + 420 * f; // a time on the game's clock: f is how far into the day, 0 to 1
const full = `for (const q of Object.values(S.stations)) { if (q.type === 'display') q.stock = q.cap; if (q.type === 'bench') { q.in = 4; q.out = 5; } if (q.type === 'dock') q.n = q.cap; } for (const h of S.staff) h.left = 200 + Math.abs(h.x * 7) % 90;`;
export const scenes = {
  // the shop front in the morning: Pim with an armful, customers at the shelves
  shop: { seed: 'b', time: .3, at: [-2.5, 3.5], face: .1, warm: 7, js: `S.player.carry = ['radio', 'lamp', 'radio'];`, cam: { tall: [[-10.5, 9.2, 21.5], [-1.2, 2.9, -2.6], 38], wide: [[-12.5, 9, 21], [0, 2, -2.4], 40] } },
  // orders of one, two and three over the customers' heads
  shelves: { seed: 'c', time: .36, money: 640, at: [-2.6, 2.5], face: .3, warm: 6, orders: 3, js: `S.player.carry = ['lamp', 'lamp', 'radio'];`, hold: `for (const id of ['dispRadio', 'dispLamp']) S.stations[id].stock = 0; for (const h of S.staff) h.carry.length = 0; for (const c of S.customers) if (c.state === 'wait') c.count = [1, 2, 3][c.id % 3];` },
  // every mood there is, over the heads at a bare shelf
  joy: { seed: 'b', time: .4, at: [-7.6, 2.7], face: .35, warm: 6, fill: ['radio', 5], js: `S.player.carry = ['radio', 'radio', 'radio'];`, hold: `S.stations.dispRadio.stock = 0; for (const h of S.staff) h.carry.length = 0; S.customers.filter(c => c.state === 'wait' && c.want === 'radio').sort((a, b) => a.id - b.id).forEach((c, i) => { c.joy = [.12, .95, .32, .6][i % 4]; c.count = 1; c._wait = 20; });`, cam: { tall: [[-11.4, 7.2, 14.6], [-4.9, 1.5, .5], 36], wide: [[-12, 6.4, 13.4], [-2.6, 1.6, 0], 34] } },
  // the crew page of the ledger
  crew: { seed: 'end', time: .4, money: 940, at: [13.5, 3.6], warm: 3, keep: true, js: `S.staff.forEach((h, i) => { h.left = [212, 47, 264, 158, 239, 96][i] || 180; });`, after: `SS.game.ui.openLedger(); [...document.querySelectorAll('.tabs button')].find(b => /Crew/.test(b.textContent)).click();` },
  // all three decks at once
  decks: { seed: 'end', time: .34, at: [27.5, 3.4], face: .4, warm: 10, js: `S.player.carry = ['robot', 'robot', 'telly'];`, cam: { tall: [[4, 21, 30], [25.5, 1.2, -4.2], 40], wide: [[1, 19, 29], [24, .4, -3], 42] } },
  // the ferry is in and everybody shops
  ferry: { seed: 'bFerry', time: .38, at: [-3.4, 3.6], face: .2, ferry: true, js: `S.player.carry = ['lamp', 'radio', 'lamp'];`, cam: { tall: [[-15, 11, 27], [-1, 2.2, 2.6], 38], wide: [[-15, 10, 26], [1, 1.6, 2], 40] } },
  // lanterns and lit signs
  night: { seed: 'c', time: .87, at: [-2.6, 3.4], face: .1, warm: 8, js: `S.player.carry = ['lamp', 'lamp', 'lamp'];`, cam: { tall: [[-9, 8.4, 20], [1.2, 3.2, -4], 40], wide: [[-10, 8, 19], [3, 2.4, -3], 42] } },
  // the title sign beside the shop: Google's banner (1024 by 500) and the picture links show (1200 by 630)
  banner: { seed: 'end', time: .31, at: [-2.2, 3.7], face: -.2, warm: 9, js: `S.player.carry = ['radio', 'lamp', 'radio'];`, sign: true, cam: { wide: [[-15.2, 7.4, 19], [-7.6, 2.9, -2.6], 38] } },
  // the ending: the beams sweep round, so wait until they cross the picture
  light: { seed: 'end', time: .905, lit: true, at: [36.4, 1.2], warm: 4, beam: [-.75, -.35], cam: { tall: [[17.5, 6.8, 23], [33, 8.2, -11], 50], wide: [[15, 6.2, 21], [33, 6.6, -11], 46] } },
};
// customers between the camera and Pim take a step aside
const aside = cam => `{ const c = ${JSON.stringify(cam)}[innerWidth / innerHeight < .9 ? 'tall' : 'wide'][0], P = S.player, L = Math.hypot(c[0] - P.x, c[2] - P.z), u = (c[0] - P.x) / L, v = (c[2] - P.z) / L; for (const b of S.customers) { const x = b.x - P.x, z = b.z - P.z, t = x * u + z * v, s = z * u - x * v, k = (s < 0 ? -1 : 1) * 1.15 - s; if (t > 0 && t < 4 && Math.abs(s) < 1.15) { b.x -= v * k; b.z += u * k; } } }`;
export default async ({ evaluate, shot, wait, log }) => {
  const out = process.env.OUT || 'dev/store', name = process.env.SCENE, o = scenes[name], save = JSON.parse(fs.readFileSync(`tools/saves/${o.seed}.json`, 'utf8')); save.at = Date.now(); if (o.lit) { save.sim.lit = true; save.sim.built.push('beacon'); }
  save.sim.time = day(o.time); save.sim.bottleIn = 900; if (!o.ferry) save.sim.ferryIn = 900; if (o.money) save.sim.money = o.money; await evaluate(`SS.save.write = () => {}; localStorage.setItem('salt-and-solder.save', ${JSON.stringify(JSON.stringify(save))}); location.reload()`); await wait(2200);
  await evaluate(`SS.save.write = () => {}; document.querySelector('#play').click()`); await wait(1700); await evaluate(`document.querySelector('.scrim .btn-red')?.click()`); await wait(300);
  await evaluate(`(() => { const S = SS.game.sim.state, still = { x: 0, z: 0 }; S.player.x = ${o.at[0]}; S.player.z = ${o.at[1]}; ${full} for (let i = 0; i < ${(o.warm || 0) * 30}; i++) SS.game.sim.update(1 / 30, still); ${o.ferry ? `for (let i = 0; i < 4000 && S.ferry.phase !== 'docked'; i++) SS.game.sim.update(1 / 30, still); for (let i = 0; i < 240; i++) SS.game.sim.update(1 / 30, still);` : ''}
    ${full} S.time = ${day(o.time)}; S.player.x = ${o.at[0]}; S.player.z = ${o.at[1]}; ${o.js || ''} S.player.heading = ${o.face || 0}; const hold = () => { ${o.hold || ''} }; ${o.fill ? `for (let i = 0; i < 9000 && S.customers.filter(c => c.state === 'wait' && c.want === '${o.fill[0]}').length < ${o.fill[1]}; i++) { hold(); SS.game.sim.update(1 / 30, still); S.player.x = ${o.at[0]}; S.player.z = ${o.at[1]}; } S.time = ${day(o.time)};` : ''} window.held = setInterval(() => { hold(); ${o.keep ? '' : 'for (const h of S.staff) if (h.left < 100) h.left = 260;'} ${o.cam ? aside(o.cam) : ''} }, 60); })()`);
  if (o.cam) await evaluate(`(() => { const c = ${JSON.stringify(o.cam)}[innerWidth / innerHeight < .9 ? 'tall' : 'wide']; SS.game.view.stage(...c, { w: 1 }); document.querySelector('#ui').style.visibility = 'hidden'; ${o.sign ? `const t = document.querySelector('#title'), g = t.querySelector('.sign'), k = innerHeight / 500; document.body.append(g); g.style.cssText = 'position:fixed;z-index:9;width:' + 400 * k + 'px;left:' + 44 * k + 'px;top:' + 92 * k + 'px;margin:0;transform:none;animation:none;opacity:1;visibility:visible'; g.querySelector('.tag').remove(); for (const r of g.querySelectorAll('.rope')) Object.assign(r.style, { height: '60vh', bottom: '72%', visibility: 'visible' });` : ''} })()`);
  await wait(2300);
  if (o.say) { await evaluate(`window.said = 0; { const ui = SS.game.ui, say = ui.say; ui.say = (words, ...at) => { const p = SS.game.view.project(...at); if (p.x > 90 && p.x < innerWidth - 90 && p.y > (innerWidth > innerHeight ? 110 : 215) && p.y < innerHeight * .8) { window.said++; say('Please hurry!', ...at); } }; }`); const t = Date.now(); while (Date.now() - t < 26000 && !(await evaluate('window.said'))) await wait(120); await wait(380); }
  if (o.orders) for (let i = 0; i < 150 && await evaluate(`SS.game.sim.state.customers.filter(c => c.state === 'wait' && c.count > 1).length`) < o.orders; i++) await wait(100);
  if (o.beam) { await evaluate(`window.beams = null; SS.game.view.scene.traverse(m => { if (m.material && m.material.uniforms && m.material.uniforms.uAmt) window.beams = m; })`); for (let i = 0; i < 100; i++) { const r = await evaluate(`(() => { let r = window.beams.rotation.y % Math.PI; return r > 0 ? r - Math.PI : r; })()`); if (r > o.beam[0] && r < o.beam[1]) break; await wait(110); } }
  if (o.after) { await evaluate(o.after); await wait(700); }
  await shot(`${out}/${process.env.TAG || ''}${name}.${process.env.EXT || 'png'}`); log(name, JSON.stringify(await evaluate(`({ birds: SS.game.sim.state.customers.length, waiting: SS.game.sim.state.customers.filter(c => c.state === 'wait').map(c => c.count + ' ' + c.want), said: window.said, night: +(SS.game.view.world.night || 0).toFixed(2) })`)));
};
