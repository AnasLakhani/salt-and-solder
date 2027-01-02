// Pays for the lighthouse and watches the ending through to the last postcard. env OUT
import fs from 'node:fs';
export default async ({ evaluate, reload, shot, wait, log }) => {
  const out = process.env.OUT || 'dev/finale'; fs.mkdirSync(out, { recursive: true }); const save = JSON.parse(fs.readFileSync('tools/saves/end.json', 'utf8')); save.at = Date.now(); if (process.env.TIME) save.sim.time = +process.env.TIME;
  await reload(`SS.save.write = () => {}; localStorage.setItem('salt-and-solder.save', ${JSON.stringify(JSON.stringify(save))})`); await wait(500);
  if (process.env.TIME) await evaluate(`SS.localDay = () => ${save.sim.time / 420 % 1}; 1`);
  await evaluate(fs.readFileSync('tools/pilot.js', 'utf8')); await evaluate(`document.querySelector('#play').click()`); await wait(2500);
  await evaluate(`Object.assign(SS.game.sim.state.player, {x: 36.4, z: -2.6}); pilot.to = {x: 36.4, z: -4.4, r: .1}; 1`); let t = 0, end = {};
  for (const m of (process.env.AT || '2.4,3.6,4.6,6,8,13.5').split(',').map(Number)) { await wait((m - t) * 1000); t = m; await shot(`${out}/f${String(m).replace('.', '_')}.png`); end = await evaluate(`({lit: SS.game.sim.state.lit, money: SS.game.sim.state.money, card: (document.querySelector('.finale, .postcard, [role=dialog]') || {}).innerText?.slice(0, 90)})`); log(m, JSON.stringify(end)); }
  log(end.lit && end.money < save.sim.money ? 'PASS' : 'FAIL', 'paying for the lighthouse lights it'); log(/light is on/i.test(end.card) ? 'PASS' : 'FAIL', 'the ending says so');
  await evaluate(`[...document.querySelectorAll('[role=dialog] .btn')].filter(b => b.offsetParent)[0]?.click()`); await wait(1800); await shot(`${out}/f_post.png`); const post = await evaluate(`(document.querySelector('[role=dialog]') || {}).innerText?.slice(0, 120)`); log('after card', JSON.stringify(post)); log(post && post.slice(0, 90) !== end.card ? 'PASS' : 'FAIL', 'the last postcard follows');
  await evaluate(`[...document.querySelectorAll('[role=dialog] .btn')].filter(b => b.offsetParent)[0]?.click()`); await wait(1200); await shot(`${out}/f_end.png`); const open = await evaluate(`document.querySelectorAll('[role=dialog]').length`); log(open === 0 ? 'PASS' : 'FAIL', 'and the shop is back'); log('open dialogs', open, JSON.stringify(await evaluate('pilot.sum()')).slice(0, 260));
};
