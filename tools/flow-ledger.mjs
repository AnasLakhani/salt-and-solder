// Opens every page of the ledger, then buys the first upgrade it can afford: the coins must go and the upgrade must arrive.
import fs from 'node:fs';
export default async ({ evaluate, reload, shot, wait, log }) => {
  const out = 'dev/ledger', tag = process.env.TAG || 'm'; fs.mkdirSync(out, { recursive: true }); const save = JSON.parse(fs.readFileSync('tools/saves/a.json', 'utf8')); save.at = Date.now(); if (process.env.LOW) save.sim.rep = { level: 1, xp: 0 };
  await reload(`SS.save.write = () => {}; localStorage.setItem('salt-and-solder.save', ${JSON.stringify(JSON.stringify(save))})`); await wait(500); await evaluate(`document.querySelector('#play').click()`); await wait(2500);
  await evaluate(`document.querySelector('[data-act=ledger]').click()`); await wait(600);
  const tabs = await evaluate(`[...document.querySelectorAll('[role=tab]')].map(t => t.textContent.trim())`); log('tabs', JSON.stringify(tabs));
  for (let i = 0; i < tabs.length; i++) { await evaluate(`document.querySelectorAll('[role=tab]')[${i}].click()`); await wait(350); await shot(`${out}/${tag}-${i}.png`); }
  await evaluate(`document.querySelectorAll('[role=tab]')[0].click()`); await wait(200); const before = await evaluate(`({m: SS.game.sim.state.money, up: {...SS.game.sim.state.up}, cap: SS.game.sim.state.player.cap})`);
  const r = await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.offsetParent && b.closest('[role=tabpanel], .ledger, .sheet') && /\\d/.test(b.textContent) && !b.disabled && b.getAttribute('role') !== 'tab'); if (!b) return null; const q = b.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2, w: Math.round(q.width), h: Math.round(q.height), t: b.textContent.trim() }; })()`); log('price button', JSON.stringify(r));
  if (r) { await evaluate(`(() => { const e = document.elementFromPoint(${r.x}, ${r.y}), o = { bubbles: true, pointerId: 5, isPrimary: true, button: 0, clientX: ${r.x}, clientY: ${r.y} }; e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new PointerEvent('pointerup', o)); e.click(); })()`); await wait(500); }
  const after = await evaluate(`({m: SS.game.sim.state.money, up: {...SS.game.sim.state.up}, cap: SS.game.sim.state.player.cap})`), sum = o => Object.values(o.up).reduce((a, b) => a + b, 0); log('before', JSON.stringify(before), 'after', JSON.stringify(after));
  log(tabs.length === 4 ? 'PASS' : 'FAIL', 'the ledger has four pages'); log(r && before.m - after.m === +r.t.replace(/\D/g, '') && sum(after) === sum(before) + 1 ? 'PASS' : 'FAIL', 'a price button takes that many coins and gives one upgrade'); await shot(`${out}/${tag}-bought.png`);
};
