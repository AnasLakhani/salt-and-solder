// Injected into the page by the playtest flows. Steers Pim through the real input path, so the whole game is exercised.
(() => {
  const G = SS.game, D = SS.data, c = Math.cos(25 * Math.PI / 180), s = Math.sin(25 * Math.PI / 180), P = window.pilot = { to: null, auto: false, log: [], errs: 0 };
  const real = G.input.get.bind(G.input);
  // coarse waypoints: walk the clear lane between benches and shelves, or the front lane south of the shelves
  const blocked = (x0, z0, x1, z1) => { const st = G.sim.state.stations; for (let i = 0; i <= 24; i++) { const x = x0 + (x1 - x0) * i / 24, z = z0 + (z1 - z0) * i / 24; for (const id in st) { const q = st[id]; if (Math.abs(x - q.x) < q.w / 2 + .42 && Math.abs(z - q.z) < q.d / 2 + .42) return true; } } return false; };
  P.steer = () => {
    const p = G.sim.state.player, t = P.to; if (!t) return { x: 0, y: 0 }; let gx = t.x, gz = t.z;
    if (Math.hypot(gx - p.x, gz - p.z) > 1.2 && blocked(p.x, p.z, gx, gz)) { let best = null, bd = 1e9; for (const z of [-3.3, 3.6, 7.5]) for (let dx = -8; dx <= 8; dx += 1) for (const base of [p.x, gx]) { const x = base + dx * .8; if (blocked(p.x, p.z, x, z)) continue; const d = Math.hypot(x - p.x, z - p.z) + Math.hypot(gx - x, gz - z) + (blocked(x, z, gx, gz) ? 14 : 0); if (d < bd) { bd = d; best = [x, z]; } } if (best) [gx, gz] = best; }
    const dx = gx - p.x, dz = gz - p.z, l = Math.hypot(dx, dz); if (Math.hypot(t.x - p.x, t.z - p.z) < (t.r || .3)) return { x: 0, y: 0 }; return { x: (c * dx - s * dz) / l, y: (s * dx + c * dz) / l };
  };
  G.input.get = () => P.on ? P.steer() : real(); P.on = true;
  const by = id => G.sim.state.stations[id], near = (id, side) => { const q = by(id); return { x: q.x, z: q.z + (side || 1) * (q.d / 2 + .55), r: .25 }; };
  // a simple human: haul, mend, stock, serve, collect, build, upgrade
  P.think = () => {
    const st = G.sim.state, p = st.player, has = k => p.carry.filter(x => x === k).length, pads = st.pads.filter(a => a.affordable || a.paid > 0 && st.money > 0);
    if (st.money > 0 && pads.length && !p.carry.length) { const a = pads.sort((m, n) => (m.cost - m.paid) - (n.cost - n.paid))[0]; return P.why = 'build ' + a.id, { x: a.x, z: a.z, r: .1 }; }
    for (const m of st.cash) if (m.amount > 5 && !p.carry.length) return P.why = 'cash', { x: m.x, z: m.z, r: .2 };
    for (const id in st.stations) { const t = st.stations[id]; if (t.type === 'till' && t.queue.length && !st.staff.some(a => a.role === 'tiller' && Math.hypot(a.x - D.STATIONS[id].serve.x, a.z - D.STATIONS[id].serve.z) < 1.5) && !p.carry.length) return P.why = 'serve', { ...D.STATIONS[id].serve, r: .15 }; }
    for (const id in st.stations) { const t = st.stations[id]; if (t.type === 'display' && has(t.item) && t.stock < t.cap) return P.why = 'stock ' + id, near(id, p.z < t.z ? -1 : 1); }
    if (has('salvage')) { const b = Object.values(st.stations).filter(t => t.type === 'bench' && t.in < t.capIn && Object.values(st.stations).some(q => q.type === 'display' && q.item === t.item)).sort((a, b) => (a.in + a.out) - (b.in + b.out))[0]; if (b) return P.why = 'mend ' + b.id, near(b.id); }
    if (p.carry.length < p.cap) { const b = Object.values(st.stations).filter(t => t.type === 'bench' && t.out > 0 && Object.values(st.stations).some(q => q.type === 'display' && q.item === t.item && q.stock < q.cap)).sort((a, b) => b.out - a.out)[0]; if (b && !has('salvage')) return P.why = 'collect ' + b.id, near(b.id); }
    if (p.carry.length < p.cap && !p.carry.some(k => k !== 'salvage')) { const d = Object.values(st.stations).filter(t => t.type === 'dock').sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; return P.why = 'haul', { x: d.x + (d.x < 0 ? 1.25 : -1.25), z: d.z, r: .2 }; }
    if (p.carry.length) return P.why = 'bin', near('bin'); return P.why = 'idle', { x: 0, z: 3.6, r: .3 };
  };
  let hold = 0; setInterval(() => { if (!P.auto) return; const n = P.think(); if (P.last !== P.why) { P.last = P.why; hold = 3; } if (hold-- > 0 && P.to && P.why === 'haul') return; P.to = n;
    if (Math.random() < .04) for (const id of ['pack', 'polish', 'solder', 'boots', 'shelf', 'paint', 'tide', 'quickTill', 'lemonade', 'crewPack', 'crewBoots']) { const u = G.sim.upgradeInfo(id), pad = Math.min(1e9, ...G.sim.state.pads.map(a => a.cost - a.paid)); if (u && u.affordable && u.cost < Math.max(pad * .5, 45)) { G.sim.buyUpgrade(id); break; } }
    if (Math.random() < .02) for (const o of D.OUTFITS) { const u = G.sim.outfitInfo(o.id), pad = Math.min(1e9, ...G.sim.state.pads.map(a => a.cost - a.paid)); if (!u.owned && u.affordable && u.cost <= Math.max(pad * .6, 150)) { G.sim.buyOutfit(o.id); P.log.push([Math.round(G.sim.state.time), 'wears ' + o.id]); break; } } }, 120);
  G.sim.on('built', e => P.log.push([Math.round(G.sim.state.time), e.id]));
  addEventListener('error', () => P.errs++);
  P.sum = () => { const s = G.sim.state; return { t: Math.round(s.time), money: s.money, built: Object.keys(s.built || {}).length, served: s.served, rep: s.rep.level, joy: Math.round(s.joy.score), left: s.joy.n, wears: s.outfit, birds: s.customers.length, carry: s.player.carry.join(), goal: s.goal && s.goal.text, why: P.why, calls: G.view.renderer.info.render.calls, tris: G.view.renderer.info.render.triangles, at: [s.player.x.toFixed(1), s.player.z.toFixed(1)], log: P.log.map(a => a.join(' ')).join(', ') }; };
  return true;
})();
