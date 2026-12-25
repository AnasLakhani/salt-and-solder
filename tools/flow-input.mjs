// Real touch drags and real key presses must move Pim the way they point on screen.
export default async ({ evaluate, wait, touch, key, mouse, log }) => {
  const m = process.env.MODE, pos = () => evaluate(`(() => { const p = SS.game.sim.state.player, q = SS.game.view.project(p.x, 0, p.z, {}); return { x: p.x, z: p.z }; })()`), scr = (a, b) => evaluate(`(() => { const o = SS.game.view, q = o.project(${a.x}, 0, ${a.z}, {}), r = o.project(${b.x}, 0, ${b.z}, {}); return [Math.round(r.x - q.x), Math.round(r.y - q.y)]; })()`);
  await evaluate(`document.querySelector('#play').click()`); await wait(2700); let bad = 0;
  const dirs = { right: [1, 0], up: [0, -1], left: [-1, 0], down: [0, 1] }, keys = { right: 'ArrowRight', up: 'w', left: 'a', down: 'ArrowDown' };
  for (const d in dirs) {
    await evaluate(`Object.assign(SS.game.sim.state.player, { x: 1, z: 3.4 })`); await wait(500); const a = await pos(), [dx, dy] = dirs[d];
    if (m === 'touch') { await touch('start', [[195, 620]]); for (let i = 1; i <= 6; i++) { await touch('move', [[195 + dx * i * 12, 620 + dy * i * 12]]); await wait(16); } await wait(420); await touch('end'); }
    else if (m === 'mouse') { await mouse('down', 600, 560); for (let i = 1; i <= 6; i++) { await evaluate(`document.getElementById('game').dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, isPrimary: true, clientX: ${600 + dx * i * 12}, clientY: ${560 + dy * i * 12}, bubbles: true }))`); await wait(16); } await wait(420); await mouse('up', 600 + dx * 72, 560 + dy * 72); }
    else await key(keys[d], 480);
    const b = await pos(), [sx, sy] = await scr(a, b), good = Math.abs(dx ? sx : sy) > 25 && Math.sign(dx ? sx : sy) === (dx || dy) && Math.abs(dx ? sy : sx) < Math.abs(dx ? sx : sy) * .45; if (!good) bad++; log(good ? 'PASS' : 'FAIL', m, d, 'moved on screen', sx, sy);
    await wait(250); const c = await pos(); await wait(300); const e = await pos(); if (Math.hypot(c.x - e.x, c.z - e.z) > .05) { bad++; log('FAIL', m, 'keeps walking after release'); }
  }
  log(m, bad ? bad + ' problems' : 'all good');
};
