// Pays for a new deck and photographs it arriving. env ZONE=B|C
import fs from 'node:fs';
export default async ({ evaluate, shot, wait, log }) => {
  const z = process.env.ZONE || 'B', out = 'dev/zone'; fs.mkdirSync(out, { recursive: true }); await evaluate(fs.readFileSync('tools/pilot.js', 'utf8')); await evaluate(`document.querySelector('#play').click()`); await wait(2300); await evaluate(`document.querySelector('.scrim .btn-red')?.click()`); await wait(400);
  const a = await evaluate(`(() => { const D = SS.data, u = D.UNLOCKS.find(u => u.zone === '${z}'), p = SS.game.sim.state.player; Object.assign(p, { x: u.at.x, z: u.at.z + 1.7 }); pilot.to = { x: u.at.x, z: u.at.z, r: .1 }; return [u.id, SS.game.sim.state.money, !!SS.game.sim.state.zones['${z}']]; })()`); log('before', JSON.stringify(a));
  let t = 0; for (let i = 0; i < 60 && !(await evaluate(`!!SS.game.sim.state.zones['${z}']`)); i++) await wait(100); for (const m of [.45, 1.1, 2, 3.4]) { await wait((m - t) * 1000); t = m; await shot(`${out}/${z}${m}.png`); } const b = await evaluate(`[!!SS.game.sim.state.zones['${z}'], SS.game.sim.state.money]`); log('after', JSON.stringify(b)); log(!a[2] && b[0] && b[1] < a[1] ? 'PASS' : 'FAIL', `deck ${z} opens once it is paid for`);
};
