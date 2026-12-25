// Starting over five times must not leak graphics memory or leave old things behind.
import fs from 'node:fs';
export default async ({ evaluate, shot, wait, log }) => {
  await evaluate(`document.querySelector('#play').click()`); await wait(1500);
  const info = () => evaluate(`({ stations: Object.keys(SS.game.sim.state.stations).length, money: SS.game.sim.state.money, geos: SS.game.view.renderer.info.memory.geometries, tex: SS.game.view.renderer.info.memory.textures })`), a = await info(); log('before', JSON.stringify(a));
  for (let i = 0; i < 5; i++) { await evaluate(`SS.game.hooks.reset()`); await wait(700); } const b = await info(); log('after five restarts', JSON.stringify(b)); await shot('dev/restart.png');
  const grow = (b.geos || 0) - (a.geos || 0), tex = (b.tex || 0) - (a.tex || 0); log(grow < 40 && tex < 6 && b.stations === a.stations ? 'PASS' : 'FAIL', 'geometries grew by', grow, 'textures by', tex);
};
