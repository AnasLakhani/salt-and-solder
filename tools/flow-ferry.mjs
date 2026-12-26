// Waits for the ferry to come in and photographs it docking, unloading and leaving. Seed a save with ferryIn = 3.
import fs from 'node:fs';
export default async ({ evaluate, shot, wait, log }) => {
  const out = process.env.OUT || 'dev/ferry'; fs.mkdirSync(out, { recursive: true }); await evaluate(`document.querySelector('#play').click()`); await wait(1900); await evaluate(`document.querySelector('[role=dialog] .btn')?.click()`);
  const [x, z] = (process.env.AT || '-2,8.4').split(',').map(Number); await evaluate(`Object.assign(SS.game.sim.state.player, { x: ${x}, z: ${z} }); 1`); let seen = {}, docked = 0, first = 0, last = 0;
  for (let i = 0; i < 70; i++) { const f = await evaluate(`(() => { const s = SS.game.sim.state, f = s.ferry; return { p: f.phase, t: +(f.t || 0).toFixed(2), left: f.left, n: s.customers.length, calls: SS.game.view.renderer.info.render.calls, tris: SS.game.view.renderer.info.render.triangles }; })()`);
    first = first || f.n; last = f.n; if (f.p === 'docked') docked++; const key = f.p === 'docked' ? (docked === 3 ? 'docked1' : docked === 12 ? 'docked2' : '') : f.p === 'arriving' && f.t > .6 ? 'arriving' : ''; if (key && !seen[key]) { seen[key] = 1; await shot(`${out}/${key}.png`); log(key, JSON.stringify(f)); } if (seen.docked2) break; await wait(260); }
  log(seen.arriving && seen.docked2 ? 'PASS' : 'FAIL', 'the ferry comes in and ties up'); log(last > first ? 'PASS' : 'FAIL', 'visitors come ashore', first, last);
};
