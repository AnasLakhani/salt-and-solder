// Does the picture stay sharp when only the frame rate is capped, and step down when drawing really is too slow? env HEAVY = ms to draw a full-size frame
export default async ({ evaluate, wait, log }) => {
  const heavy = +(process.env.HEAVY || 0); await evaluate(`SS.save.write = () => {}; document.querySelector('#play').click()`); await wait(300);
  await evaluate(`(() => { const R = SS.game.view.renderer, real = R.render.bind(R), full = R.getPixelRatio(); let last = 0; window.P = { log: [], n: 0, t0: performance.now(), blank: 0 };
    R.render = (a, b) => { const r = R.getPixelRatio() / full, t = performance.now(), cost = ${heavy} * r * r; real(a, b); while (performance.now() - t < cost); P.n++; if (r !== last) { P.log.push([+((t - P.t0) / 1000).toFixed(1), +r.toFixed(2)]); last = r; } }; })()`);
  await wait(+(process.env.SECS || 13) * 1000); const r = await evaluate(`({ steps: P.log, fps: Math.round(P.n / (performance.now() - P.t0) * 1000), end: SS.game.view.renderer.getPixelRatio() })`); log(heavy ? 'too slow to draw' : 'only capped', JSON.stringify(r));
};
