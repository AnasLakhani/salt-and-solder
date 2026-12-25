// A long automatic playthrough at several times speed, on the real page. env SPEED, SECS (real seconds), TAG
import fs from 'node:fs';
export default async ({ evaluate, shot, wait, log }) => {
  const speed = +(process.env.SPEED || 6), secs = +(process.env.SECS || 100), tag = process.env.TAG || 'soak'; await evaluate(fs.readFileSync('tools/pilot.js', 'utf8')); await evaluate(`document.querySelector('#play').click()`); await wait(2600);
  await evaluate(`(() => { const s = SS.game.sim, u = s.update; s.update = (dt, m) => { for (let i = 0; i < ${speed}; i++) u(dt, m); }; pilot.auto = true; pilot.close = setInterval(() => { const b = [...document.querySelectorAll('[role=dialog] .btn')].filter(b => b.offsetParent)[0]; if (b) b.click(); }, 900); })()`);
  let last = null, stuck = 0; for (let t = 0; t < secs; t += 10) { await wait(10000); const r = await evaluate(`({ ...pilot.sum(), geos: SS.game.view.renderer.info.memory.geometries, tex: SS.game.view.renderer.info.memory.textures, heap: Math.round(performance.memory.usedJSHeapSize / 1e6), objs: SS.game.view.scene.children.length })`); log(tag, `game ${(r.t / 60).toFixed(1)} min`, JSON.stringify({ built: r.built, money: r.money, served: r.served, rep: r.rep, birds: r.birds, calls: r.calls, tris: r.tris, geos: r.geos, tex: r.tex, heap: r.heap, objs: r.objs, goal: r.goal })); if (last && r.served === last.served && r.money === last.money) stuck++; last = r; }
  log(tag, stuck ? 'STALLED ' + stuck + ' times' : 'never stalled'); await shot(`dev/soak-${tag}.png`);
};
