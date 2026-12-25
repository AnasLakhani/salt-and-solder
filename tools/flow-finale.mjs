// Pays for the lighthouse and watches the ending through to the last postcard. env OUT
import fs from 'node:fs';
export default async ({ evaluate, shot, wait, log }) => {
  const out = process.env.OUT || 'dev/finale'; fs.mkdirSync(out, { recursive: true }); const save = JSON.parse(fs.readFileSync('tools/saves/end.json', 'utf8')); save.at = Date.now(); if (process.env.TIME) save.sim.time = +process.env.TIME;
  await evaluate(`SS.save.write = () => {}; localStorage.setItem('salt-and-solder.save', ${JSON.stringify(JSON.stringify(save))}); location.reload()`); await wait(2600);
  await evaluate(fs.readFileSync('tools/pilot.js', 'utf8')); await evaluate(`document.querySelector('#play').click()`); await wait(2500);
  await evaluate(`Object.assign(SS.game.sim.state.player, {x: 36.4, z: -2.6}); pilot.to = {x: 36.4, z: -4.4, r: .1}; 1`); let t = 0;
  for (const m of (process.env.AT || '2.4,3.6,4.6,6,8,13.5').split(',').map(Number)) { await wait((m - t) * 1000); t = m; await shot(`${out}/f${String(m).replace('.', '_')}.png`); log(m, JSON.stringify(await evaluate(`({lit: SS.game.sim.state.lit, money: SS.game.sim.state.money, card: (document.querySelector('.finale, .postcard, [role=dialog]') || {}).innerText?.slice(0, 90)})`))); }
  await evaluate(`[...document.querySelectorAll('[role=dialog] .btn')].filter(b => b.offsetParent)[0]?.click()`); await wait(1800); await shot(`${out}/f_post.png`); log('after card', JSON.stringify(await evaluate(`(document.querySelector('[role=dialog]') || {}).innerText?.slice(0, 120)`)));
  await evaluate(`[...document.querySelectorAll('[role=dialog] .btn')].filter(b => b.offsetParent)[0]?.click()`); await wait(1200); await shot(`${out}/f_end.png`); log('open dialogs', await evaluate(`document.querySelectorAll('[role=dialog]').length`), JSON.stringify(await evaluate('pilot.sum()')).slice(0, 260));
};
