// Frame cost in a busy late-game shop. env: STAGE=c. Use with --mobile --throttle=4
import fs from 'node:fs';
export default async ({ evaluate, wait, log }) => {
  const st = process.env.STAGE || 'seeded'; await evaluate(fs.readFileSync('tools/pilot.js', 'utf8')); await evaluate(`SS.save.write = () => {}; document.querySelector('#play').click()`); await wait(2300); // start it with --seed=tools/saves/end.json
  await evaluate(`document.querySelector('[role=dialog] .btn')?.click(); pilot.auto = true`); await wait(+(process.env.WARM || 4500));
  log(JSON.stringify(await evaluate(`await (async () => { const G = SS.game, R = G.view.renderer, js = { sim: 0, view: 0, ui: 0 }, wrap = (o, k, n) => { const f = o[k]; o[k] = function () { const a = performance.now(), r = f.apply(this, arguments); js[n] += performance.now() - a; return r; }; };
    wrap(G.sim, 'update', 'sim'); wrap(G.view, 'update', 'view'); wrap(G.ui, 'update', 'ui'); const d = []; let l = performance.now(); await new Promise(done => { const f = n => { d.push(n - l); l = n; d.length < 200 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); });
    d.shift(); d.sort((a, b) => a - b); const q = p => +d[Math.floor(d.length * p)].toFixed(1); return { stage: '${st}', birds: G.sim.state.customers.length + G.sim.state.staff.length + 1, frame_ms: { median: q(.5), p95: q(.95), worst: q(.999) }, js_ms: Object.fromEntries(Object.entries(js).map(([k, v]) => [k, +(v / 200).toFixed(2)])), calls: R.info.render.calls, tris: R.info.render.triangles, geos: R.info.memory.geometries, tex: R.info.memory.textures, dpr: R.getPixelRatio() }; })()`)));
};
