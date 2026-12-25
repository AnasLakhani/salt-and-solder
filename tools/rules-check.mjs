// The rules of the shop, checked without a screen: baskets of one to three, crew on timed shifts, birds that grumble. node tools/rules-check.mjs
import { createRequire } from 'node:module'; const need = createRequire(import.meta.url);
need('../web/js/data.js'); need('../web/js/sim.js'); const SS = globalThis.SS, D = SS.data, DT = 1 / 30; let bad = 0;
const ok = (what, good, more = '') => { if (!good) bad++; console.log((good ? 'ok    ' : 'FAIL  ') + what + (more === '' ? '' : '  ' + (typeof more === 'string' ? more : JSON.stringify(more)))); };
const crew = Object.keys(D.CREW), run = (sim, secs, each) => { for (let t = 0; t < secs; t += DT) { sim.update(DT, { x: 0, z: 0 }); if (each && each(sim.state)) return t; } return Infinity; };
const all = D.UNLOCKS.map(u => u.id), full = (over = {}) => { const sim = SS.createSim({ seed: 5 }), sv = JSON.parse(JSON.stringify(sim.serialize())); return SS.createSim({ seed: 7, save: { ...sv, money: 50000, built: [...new Set([...sv.built, ...all.filter(i => i !== 'beacon')])], time: 900, shifts: undefined, ...over } }); };

{ // ---- baskets
  const count = [0, 0, 0, 0], first = [];
  for (let seed = 1; seed <= 60; seed++) { const sim = SS.createSim({ seed }), seen = new Set(), p = sim.state.pads[0]; let n = 0; sim.pay(100); sim.state.player.x = p.x; sim.state.player.z = p.z; run(sim, 60, S => { for (const c of S.customers) if (!seen.has(c.id)) { seen.add(c.id); if (n++ < 3) first.push(c._wants.length); } return n >= 3; }); }
  ok('the first three birds of a new game want one thing', first.length > 100 && first.every(n => n === 1), first.length + ' birds');
  for (const seed of [3, 4, 5, 6]) { const sim = full({ served: 200 }); sim.debug.T.visits.fill(3); const seen = new Set(); run(sim, 240, S => { for (const c of S.customers) if (!seen.has(c.id)) { seen.add(c.id); count[c._wants.length]++; } }); }
  const sum = count.reduce((a, b) => a + b, 0), share = count.map(n => Math.round(n / sum * 100)); ok('about half want one, a third two, the rest three', Math.abs(share[1] - 50) < 9 && Math.abs(share[2] - 32) < 9 && Math.abs(share[3] - 18) < 8, { birds: sum, one: share[1] + '%', two: share[2] + '%', three: share[3] + '%' });
  const sim = full(); let most = 0, items = [0, 0, 0, 0]; sim.on('sale', e => items[e.items]++); run(sim, 200, S => { for (const id in S.stations) if (S.stations[id].type === 'display') S.stations[id].stock = S.stations[id].cap; for (const c of S.customers) { most = Math.max(most, c.carry.length); if (c.state === 'wait' && !(c.count >= 1 && c.count <= 3)) bad++; } }); ok('and they pay for all of it together', most === 3 && items[2] > 0 && items[3] > 0 && !items[0], { sales: items.slice(1) });
}
{ // ---- shifts
  const sim = full(), S = sim.state, log = []; for (const e of ['shift', 'hire']) sim.on(e, p => log.push([+S.time.toFixed(1), e, p.phase || (p.more ? 'longer' : p.back ? 'back' : 'new'), p.id])); const t0 = S.time;
  ok('everybody hired is on shift for five minutes', S.staff.length === 6 && S.staff.every(h => h.left === 300 && !h.off)); run(sim, 268); ok('nobody has left after 4 min 28 s', !log.length && S.staff.every(h => !h.off)); run(sim, 6);
  ok('each one gives half a minute of notice', log.filter(l => l[2] === 'soon').length === 6, log.filter(l => l[2] === 'soon').map(l => +(l[0] - t0).toFixed(0)));
  run(sim, 60); const over = log.filter(l => l[2] === 'over'); ok('all six went home', over.length === 6, over.map(l => l[3] + '@' + (l[0] - t0).toFixed(0))); run(sim, 45); ok('and are gone from the pier', S.staff.length === 0, S.staff.map(h => h.id + ' ' + h.x.toFixed(0)));
  const pads = S.pads.filter(p => p.kind === 'recall'); ok('each has a pad to call them back', pads.length === 6, pads.map(p => p.name + ' ' + p.cost)); ok('the shop does not earn on its own meanwhile', sim.applyOffline(3600) === null);
  const m = S.money, i = sim.shiftInfo('tillerA'); ok('the ledger can call one back', !i.on && i.affordable && sim.buyShift('tillerA') && S.money === m - i.cost && S.staff.length === 1 && S.staff[0].id === 'tillerA' && S.staff[0].left === 300, { wage: i.cost }); ok('and the pad is gone', !S.pads.some(p => p.id === 'tillerA'));
  ok('another shift can be booked on top, once', sim.buyShift('tillerA') && S.staff[0].left > 599 && !sim.shiftInfo('tillerA').affordable && !sim.buyShift('tillerA'), { left: S.staff[0].left });
  // paying on the pad, by standing on it
  const p = S.pads.find(q => q.id === 'hand1'); S.player.x = p.x; S.player.z = p.z; const before = S.money, t = run(sim, 12, s => s.staff.some(h => h.id === 'hand1')); ok('standing on the pad pays and brings them back', t < 8 && before - S.money === p.cost, { secs: +t.toFixed(1), paid: before - S.money });
  // walking home can be stopped (Pim steps off the pad first, or he would pay for it at once)
  S.player.x = 0; S.player.z = 2; const h = S.staff.find(x => x.id === 'hand1'); h.left = .1; const s0 = run(sim, 30, () => h.off); ok('a hand finishes the job before leaving', h.off && !h.carry.length, { after: +s0.toFixed(1) }); run(sim, 2); sim.buyShift('hand1'); ok('called back on the way home, it is the same bird that turns round', S.staff.filter(x => x.id === 'hand1').length === 1 && S.staff.find(x => x.id === 'hand1') === h && !h.off && h.left === 300);
  ok('longer shifts reach those at work too', (() => { const l = h.left; S.money = 1e6; return sim.buyUpgrade('crewShift') && h.left === l + 60 && sim.shiftInfo('hand1').len === 360; })());
}
{ // ---- saving
  const a = full(), S = a.state; run(a, 100); S.staff.find(h => h.id === 'hand2').left = 0; run(a, 40); const sv = JSON.parse(JSON.stringify(a.serialize())), b = SS.createSim({ seed: 9, save: sv }), left = o => Object.fromEntries(o.state.staff.filter(h => !h.off).map(h => [h.id, Math.round(h.left)]));
  ok('saving keeps every shift', JSON.stringify(left(a)) === JSON.stringify(left(b)) && !left(b).hand2, left(b)); ok('and whoever went home stays home', b.state.pads.some(p => p.id === 'hand2' && p.kind === 'recall') && b.state.built.hand2);
  delete sv.shifts; const old = SS.createSim({ seed: 9, save: sv }); ok('a shop saved before there were shifts starts with everybody fresh', old.state.staff.length === 6 && old.state.staff.every(h => h.left === 300));
}
{ // ---- grumbling
  const sim = full(), S = sim.state, said = []; S.staff.length = 0; sim.on('hurry', e => said.push([S.time, e.id, e.where, e.item])); run(sim, 90, () => { for (const id in S.stations) if (S.stations[id].type === 'display') S.stations[id].stock = 0; }); const gaps = said.slice(1).map((e, k) => e[0] - said[k][0]);
  ok('birds kept waiting at an empty shelf say so', said.length >= 5 && said.every(e => e[2] === 'shelf' && e[3]), said.length + ' times in 90 s'); ok('never two at once', Math.min(...gaps) >= 4.4, { shortest: +Math.min(...gaps).toFixed(1), longest: +Math.max(...gaps).toFixed(1) });
  const q = full(), Q = q.state, at = []; q.on('hurry', e => at.push(e.where)); Q.staff.length = 0; run(q, 100, () => { for (const id in Q.stations) if (Q.stations[id].type === 'display') Q.stations[id].stock = Q.stations[id].cap; }); ok('and so do birds stuck at the till', at.includes('till'), at.length + ' times'); 
  const happy = full(), H = happy.state; let n = 0; happy.on('hurry', () => n++); run(happy, 60, () => { for (const id in H.stations) if (H.stations[id].type === 'display') H.stations[id].stock = H.stations[id].cap; }); ok('a well-run shop hears none of it', n === 0, n + ' times');
}
console.log(bad ? bad + ' failed' : 'all rules hold'); process.exit(bad ? 1 : 0);
