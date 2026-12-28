/* Salt & Solder: headless players for balance and soak testing. Plain Node, no packages.
   node tools/bot.js                    everything: 5 human runs (details for the first), 2 lazy runs, 5 fuzz runs, speed
   node tools/bot.js human --seed=3 --mins=40 [--quiet]
   node tools/bot.js lazy | fuzz | perf | save     [--seeds=1,2,3,4,5]                                                       */
'use strict';
require('../web/js/data.js');
require('../web/js/sim.js');
const SS = globalThis.SS, D = SS.data;

const args = process.argv.slice(2), mode = args.find(a => !a.startsWith('--')) || 'all';
const opt = (k, d) => { const a = args.find(a => a.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : args.includes('--' + k) ? true : d; };
const seeds = String(opt('seed', opt('seeds', '1,2,3,4,5'))).split(',').map(Number);
const DT = 1 / 30;
const clock = t => { t = Math.round(t); return String(Math.floor(t / 60)).padStart(2) + ':' + String(t % 60).padStart(2, '0'); };
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const hyp = Math.hypot;
let failed = 0;
const fail = msg => { failed++; console.log('  FAIL ' + msg); };

const BENCH = {}, SHELF = {};
for (const id in D.STATIONS) { const s = D.STATIONS[id]; if (s.type === 'bench') BENCH[s.item] = id; if (s.type === 'display') SHELF[s.item] = id; }

/* ------------------------------------------------------------------ a person playing
   Sees the screen, walks with the stick, opens the ledger. Pauses to think, sometimes dawdles. */
class Player {
  constructor(sim, seed, o) {
    this.sim = sim; this.rnd = SS.rng(seed * 7919 + 13); this.o = Object.assign({ slow: 0, skipUpgrades: false }, o);
    this.path = []; this.task = null; this.pause = 5.5;   // reads the first goal, finds the stick
     this.busy = 0; this.total = 0; this.nap = 0; this.napT = 20; this.move = { x: 0, z: 0 }; this.log = {}; this.ledger = 6; this.spent = 0;
    sim.on('built', () => { this.spent = 0; });
  }
  noise(a) { return (this.rnd() - .5) * 2 * a; }
  go(name, x, z, done, max) {
    const P = this.sim.state.player;
    this.task = { name, x, z, done, max: max || 12, t: 0, at: false };
    this.path = this.sim.debug.route(P.x, P.z, x, z); this.log[name] = (this.log[name] || 0) + 1;
  }
  tick(dt) {
    const m = this.move, S = this.sim.state, P = S.player; m.x = m.z = 0; this.total += dt;
    if (this.o.slow) {                                                   // the lazy one wanders off half the time
      this.napT -= dt; if (this.napT <= 0) { this.nap = this.nap ? 0 : 1; this.napT = 12 + this.rnd() * 16; this.task = null; }
      if (this.nap) return m;
    }
    if (this.pause > 0) { this.pause -= dt; return m; }
    this.busy += dt;
    if ((this.ledger -= dt) <= 0) { this.ledger = 5 + this.rnd() * 4; if (this.shopForUpgrades()) { this.pause = 1.1 + this.rnd(); return m; } }
    if (!this.task) { this.choose(); if (!this.task) { this.pause = .4; return m; } }
    const k = this.task; k.t += dt;
    if (!k.at) {
      let p = this.path[0];
      while (p && hyp(p.x - P.x, p.z - P.z) < (this.path.length > 1 ? .45 : .28)) { this.path.shift(); p = this.path[0]; }
      if (!p) k.at = true;
      else { const d = hyp(p.x - P.x, p.z - P.z), v = this.path.length > 1 ? 1 : Math.min(1, d * 1.6 + .15); m.x = (p.x - P.x) / d * v; m.z = (p.z - P.z) / d * v; }
      if (k.t > 25) { this.task = null; this.pause = .3; }
    }
    if ((k.at && (k.held = (k.held || 0) + dt) > .12 && k.done(k)) || (k.at && k.held > k.max) || (k.early && k.early(k))) {
      this.task = null; m.x = m.z = 0;
      this.pause = .07 + this.rnd() * .22 + (this.rnd() < .1 ? .5 + this.rnd() * 1.2 : 0);
    }
    return m;
  }
  shopForUpgrades() {
    if (this.o.skipUpgrades) return false;
    const sim = this.sim, S = sim.state;
    const next = Math.min(Infinity, ...S.pads.filter(p => p.kind !== 'recall').map(p => p.cost - p.paid));
    const love = { pack: 1.25, polish: 1.35, boots: 1, paint: .9, lemonade: .95, solder: .95, shelf: .9, tide: .85, crewPack: 1.1, crewBoots: 1, quickTill: .8, crewShift: .9 };
    let best = null, bv = 0;
    for (const id in D.UPGRADES) {
      const u = sim.upgradeInfo(id); if (!u.open || u.level >= u.max || !u.affordable) continue;
      if (S.served < 5) continue;
      if (this.spent + u.cost > next * .5 && u.cost > next * .08) continue; // had a few already: save for the building now
      const v = love[id] * next / u.cost * (1 + this.noise(.2));         // cheap next to the next building: go for it
      if (v > 2.1 && v > bv) { bv = v; best = id; }
    }
    const o = D.OUTFITS.map(o => sim.outfitInfo(o.id)).find(o => o.open && !o.owned); // outfits are bought in order; some players cannot wait
    if (o && o.affordable && S.served >= 5 && (this.o.vain || !o.cost || (S.goal && S.goal.id === 'ms_outfit') || (1.2 * next / o.cost > 2.1 && this.spent + o.cost <= next * .5 && !best))) { this.spent += o.cost; return sim.buyOutfit(o.id); }
    if (best) this.spent += sim.upgradeInfo(best).cost;
    return best ? sim.buyUpgrade(best) : false;
  }
  choose() {
    const sim = this.sim, S = sim.state, P = S.player, st = S.stations, C = P.carry;
    const has = k => C.includes(k), count = k => C.reduce((n, c) => n + (c === k), 0), room = P.cap - C.length;
    const wait = {}; for (const c of S.customers) if (c.want) wait[c.want] = (wait[c.want] || 0) + 1;
    const near = (x, z) => hyp(P.x - x, P.z - z);
    let best = null; const offer = (v, x, z, fn) => { v = v * (1 + this.noise(.1)) - near(x, z) * .07; if (!best || v > best.v) best = { v, fn }; };
    const pads = S.pads.filter(p => p.affordable).sort((a, b) => (a.cost - a.paid) - (b.cost - b.paid));
    if (pads[0]) { const p = pads[0]; offer(9, p.x, p.z, () => this.go('build', p.x, p.z, () => S.built[p.id] || S.money < 1, 4)); }
    if (S.bottle && near(S.bottle.x, S.bottle.z) < 13) { const b = S.bottle; offer(4.6, b.x, b.z, () => this.go('bottle', b.x, b.z, () => true, .3)); }
    const next = S.pads.length ? Math.min(...S.pads.map(p => p.cost - p.paid)) : 1e9;
    for (const c of S.cash) if (c.amount > 0) {
      const v = c.amount + S.money >= next ? 7 : 1 + Math.min(4, c.amount / Math.max(5, next * .12));
      offer(v, c.x, c.z, () => this.go('cash', c.x, c.z - .3, () => c.amount === 0, 1));
    }
    for (const id of ['tillA', 'tillB']) {
      const t = st[id]; if (!t || !t.queue.length || S.staff.some(h => h.id === (id === 'tillA' ? 'tillerA' : 'tillerB'))) continue;
      const s = D.STATIONS[id].serve;
      offer(3 + t.queue.length * .9, s.x, s.z, () => this.go('serve', s.x, s.z, k => { if (t.queue.length) k.idle = 0; else k.idle = (k.idle || 0) + DT; return k.idle > .5; }, 14));
    }
    for (const k of D.PRODUCTS) {
      const b = st[BENCH[k]], d = st[SHELF[k]], w = wait[k] || 0; if (!b) continue;
      const by = b.z + b.d / 2 + .5;
      if (d && has(k) && d.stock < d.cap) offer(4.6 + Math.min(2, w) + count(k) * .2, d.x, d.z - 1.2, () => this.go('stock', d.x + this.noise(.4), d.z - d.d / 2 - .5, () => !P.carry.includes(k) || d.stock >= d.cap, 4));
      if (has('salvage') && b.in < b.capIn) offer(3.4 + (1 - b.in / b.capIn) * 1.4 + (d ? (1 - d.stock / d.cap) : 0) + Math.min(2, w) * .5, b.x, by, () => this.go('feed', b.x + this.noise(.7), by, () => !P.carry.includes('salvage') || b.in >= b.capIn, 3));
      if (d && room > 0 && b.out > 0) {
        const n = Math.min(room, b.out, d.cap - d.stock - count(k));
        if (n > 0) offer(1.1 + Math.min(n, 5) * .45 + (1 - d.stock / d.cap) * 1.6 + Math.min(3, w) * .7, b.x, by, () => this.go('collect', b.x + this.noise(.7), by, q => P.carry.length >= P.cap || (b.out < 1 && (!b.busy || P.carry.length >= 3 || q.held > 4)), 7));
      }
      if (b.busy && d && d.stock < d.cap) offer(.9 + (1 - d.stock / d.cap) + Math.min(2, w) * .5, b.x, by, () => this.go('mend', b.x + this.noise(.7), by, () => P.carry.length >= Math.min(P.cap, 4) || !b.busy, 5));
    }
    if (room > 0) for (const id of ['dockA', 'dockC']) {
      const o = st[id]; if (!o || o.stock < 2) continue;
      let need = 0; for (const s of Object.values(st)) if (s.type === 'bench') need = Math.max(need, (1 - s.in / s.capIn) * (s.out >= s.capOut ? .3 : 1));
      const x = id === 'dockA' ? o.x + 1.2 : o.x - 1.2;
      offer(.7 + need * 2.6 + Math.min(room, o.stock) * .12, x, o.z, () => this.go('gather', x, o.z + this.noise(1), () => P.carry.length >= P.cap || o.stock < 1, 3));
    }
    if (!best || best.v < .2) {
      const g = S.goal;                                                   // nothing obvious: follow the arrow
      if (g && near(g.x, g.z) > 1) this.go('goal', g.x, g.z, () => true, 1); else if (C.length && !best) this.go('bin', -8.2, 3.2, () => !P.carry.length, 6);
    } else best.fn();
  }
}

/* ------------------------------------------------------------------ one watched run */
function play(seed, mins, o) {
  const sim = SS.createSim({ seed }), S = sim.state, bot = new Player(sim, seed, o);
  const r = { seed, sim, bot, built: {}, buys: [], minutes: [], q: 0, qMax: 0, fill: 0, fillN: 0, n: 0, birds: 0, birdsMax: 0, empty: 0, ferries: [], levels: [], goals: [], tookAll: 0, still: 0, calls: 0, wages: 0, off: 0, offN: 0, fuss: 0, basket: [0, 0, 0, 0], score: 0, low: 100, tips: 0 };
  sim.on('built', p => { r.built[p.id] = S.time; r.buys.push({ t: S.time, what: p.id }); });
  sim.on('upgrade', p => r.buys.push({ t: S.time, what: '+' + p.id + p.level })); sim.on('outfit', p => r.buys.push({ t: S.time, what: '*' + p.id }));
  sim.on('hire', p => { if (p.back) { r.calls++; r.wages += sim.shiftInfo(p.id).cost; } }); sim.on('hurry', () => r.fuss++); sim.on('sale', p => { r.basket[p.items]++; r.tips += p.tip; });
  sim.on('ferry', p => { if (p.phase === 'leaving') r.ferries.push(p.served + '/' + p.total); });
  sim.on('level', p => r.levels.push({ t: S.time, level: p.level, coins: p.coins }));
  sim.on('goal', p => r.goals.push({ t: S.time, id: p.id, coins: p.coins }));
  let m = { q: 0, fill: 0, fillN: 0, n: 0, birds: 0, earned: 0, glad: 0, fine: 0, sad: 0 };
  const steps = Math.round(mins * 60 / DT);
  for (let i = 1; i <= steps; i++) {
    sim.update(DT, bot.tick(DT));
    if (i % 15 === 0) {
      const tills = Object.values(S.stations).filter(s => s.type === 'till'), shelves = Object.values(S.stations).filter(s => s.type === 'display');
      const q = tills.reduce((a, t) => a + t.queue.length, 0) / tills.length;
      r.q += q; r.qMax = Math.max(r.qMax, ...tills.map(t => t.queue.length)); r.n++; m.q += q; m.n++; r.birds += S.customers.length; r.birdsMax = Math.max(r.birdsMax, S.customers.length); m.birds += S.customers.length; r.score += S.joy.score; if (S.joy.n > 5) r.low = Math.min(r.low, S.joy.score);
      for (const id in D.CREW) if (S.built[id]) { r.offN++; if (!S.staff.some(h => h.id === id && !h.off)) r.off++; }
      for (const s of shelves) { r.fill += s.stock / s.cap; r.fillN++; m.fill += s.stock / s.cap; m.fillN++; if (!s.stock) r.empty++; }
    }
    if (i % 1800 === 0) {
      const x = S.joy;
      r.minutes.push({ min: i / 1800, earned: S.earned - m.earned, money: S.money, q: m.q / m.n, fill: m.fill / Math.max(1, m.fillN), birds: m.birds / m.n, glad: x.glad - m.glad, fine: x.fine - m.fine, sad: x.fed + x.cross - m.sad, score: x.score, level: S.rep.level, night: sim.debug.dark() });
      m = { q: 0, fill: 0, fillN: 0, n: 0, birds: 0, earned: S.earned, glad: x.glad, fine: x.fine, sad: x.fed + x.cross };
    }
    if (o && o.stop && S.lit) break;
    if (!r.litAt && S.lit) r.litAt = S.time;
  }
  let gap10 = 0, gapLate = 0, prev = 0, at10 = '', atLate = '';
  const end = r.litAt || S.time;
  for (const b of r.buys) { if (b.t > end + .01) break; const g = b.t - prev; if (prev < 600) { if (g > gap10) { gap10 = g; at10 = b.what; } } else if (g > gapLate) { gapLate = g; atLate = b.what; } prev = b.t; }
  Object.assign(r, { gap10, gapLate, at10, atLate }); r.score /= r.n;
  r.share = (S.joy.glad + S.joy.fine) / Math.max(1, S.joy.n);
  return r;
}

function describe(r) {
  const S = r.sim.state;
  console.log('\nTimeline, seed ' + r.seed);
  let prev = 0; for (const u of D.UNLOCKS) if (r.built[u.id] !== undefined) console.log('  ' + clock(r.built[u.id]) + '  ' + pad(u.name, 26) + lpad(u.cost, 7));
  console.log('Purchases (pads, +upgrades and *outfits):');
  let line = ''; for (const b of r.buys) { const s = clock(b.t).trim() + ' ' + b.what + (b.t - prev > 60 ? ' (gap ' + Math.round(b.t - prev) + 's)' : ''); prev = b.t; line += (line ? ', ' : '') + s; if (line.length > 130) { console.log('  ' + line); line = ''; } } if (line) console.log('  ' + line);
  console.log('Minute  earned   money  lvl  queue  fill  birds  glad  fine  sad  score');
  for (const m of r.minutes) console.log(lpad(m.min, 6) + lpad(m.earned, 8) + lpad(m.money, 8) + lpad(m.level, 5) + lpad(m.q.toFixed(1), 7) + lpad(Math.round(m.fill * 100) + '%', 6) + lpad(m.birds.toFixed(0), 7) + lpad(m.glad, 6) + lpad(m.fine, 6) + lpad(m.sad, 5) + lpad(m.score.toFixed(0), 7) + (m.night > .5 ? '  night' : ''));
  console.log('Levels: ' + r.levels.map(l => l.level + '@' + clock(l.t).trim() + ' +' + l.coins).join(', '));
  console.log('Ferries served: ' + r.ferries.join(' '));
  console.log('Goals with coins: ' + r.goals.filter(g => g.coins).map(g => g.id + '@' + clock(g.t).trim() + ' +' + g.coins).join(', '));
  console.log('Tasks: ' + JSON.stringify(r.bot.log) + ', busy ' + Math.round(r.bot.busy / r.bot.total * 100) + '%, lifts ' + (r.sim.debug.stats.lifts || 0) + ', binned ' + r.sim.debug.stats.binned);
}
const at = (r, id) => r.built[id] === undefined ? '  -  ' : clock(r.built[id]);
function row(r) {
  return '  seed ' + pad(r.seed, 4) + 'shelf ' + at(r, 'dispRadio') + '  Tilly ' + at(r, 'tillerA') + '  B ' + at(r, 'zoneB') + '  C ' + at(r, 'zoneC') + '  beacon ' + at(r, 'beacon') + '  gap<10m ' + lpad(r.gap10.toFixed(0), 3) + 's (' + r.at10 + ')  later ' + lpad(r.gapLate.toFixed(0), 3) + 's (' + r.atLate + ')' +
    '\n            baskets ' + r.basket.slice(1).map(n => Math.round(n / (r.basket[1] + r.basket[2] + r.basket[3]) * 100) + '%').join('/') + '  called back ' + r.calls + ' times for ' + r.wages + ' coins (' + (r.wages / Math.max(1, r.sim.state.earned) * 100).toFixed(1) + '% of takings), crew away ' + Math.round(r.off / Math.max(1, r.offN) * 100) + '% of the time, "please hurry" ' + (r.fuss / (r.sim.state.time / 60)).toFixed(1) + ' a minute' +
    '\n            queue ' + (r.q / r.n).toFixed(1) + ' (max ' + r.qMax + ')  shelf fill ' + Math.round(r.fill / r.fillN * 100) + '%  empty ' + Math.round(r.empty / r.fillN * 100) + '%  birds ' + (r.birds / r.n).toFixed(0) + ' (max ' + r.birdsMax + ')  content ' + (r.share * 100).toFixed(1) + '%  score ' + r.score.toFixed(0) + ' (lowest ' + r.low.toFixed(0) + ')  tips ' + (r.tips / Math.max(1, r.sim.state.earned) * 100).toFixed(0) + '%  served ' + r.sim.state.served + '  busy ' + Math.round(r.bot.busy / r.bot.total * 100) + '%';
}

const WINDOWS = [['tillerA', 45, 80], ['zoneB', 300, 360], ['zoneC', 720, 900], ['beacon', 1440, 1800]];   // seconds
function human() {
  const mins = +opt('mins', 32);
  console.log('HUMAN BOT, ' + mins + ' minutes');
  const runs = seeds.map(s => play(s, mins));
  if (!opt('quiet', false)) describe(runs[0]);
  console.log('');
  const mid = id => { const l = runs.map(r => r.built[id] || 9999).sort((a, b) => a - b); return clock(l[l.length >> 1]) + ' (' + clock(l[0]).trim() + '-' + clock(l[l.length - 1]).trim() + ')'; };
  console.log('Middle run (range): Tilly ' + mid('tillerA') + '  B ' + mid('zoneB') + '  C ' + mid('zoneC') + '  beacon ' + mid('beacon') + '\n');
  for (const r of runs) {
    console.log(row(r));
    const need = (ok, m) => ok || fail('seed ' + r.seed + ': ' + m);
    // hard limits for every run: what a player would actually feel
    need(r.built.dispRadio <= 14, 'radio shelf late'); need(r.gap10 <= 75, 'gap ' + r.gap10.toFixed(0) + 's early'); need(r.gapLate <= 150, 'gap ' + r.gapLate.toFixed(0) + 's late'); need(r.share > .85, 'content share ' + r.share.toFixed(2));
    for (const [id, lo, hi] of WINDOWS) need(r.built[id] >= lo * .85 && r.built[id] <= hi * 1.15, id + ' at ' + clock(r.built[id] || 0) + ', more than 15% outside its window');
  }
  // the middle run has to land inside the balance windows themselves
  for (const [id, lo, hi] of WINDOWS) { const l = runs.map(r => r.built[id] || 9999).sort((a, b) => a - b), m = l[l.length >> 1]; if (m < lo || m > hi) fail('middle run: ' + id + ' at ' + clock(m) + ', wanted ' + clock(lo).trim() + ' to ' + clock(hi).trim()); }
  return runs;
}

function lazy() {
  console.log('\nLAZY BOT (stands about half the time)');
  for (const s of seeds.slice(0, opt('seeds') || opt('seed') ? 99 : 2)) {
    const r = play(s, 90, { slow: 1, stop: true });
    console.log(row(r));
    if (!r.sim.state.lit) fail('seed ' + s + ': lazy bot never relit the lighthouse');
  }
  // and one that never buys an upgrade
  const v = play(seeds[0], 90, { vain: true, stop: true }); console.log('  every outfit the moment there is money for it: beacon ' + at(v, 'beacon') + ', wearing ' + v.sim.state.outfit + ', longest wait for a new thing ' + Math.max(v.gap10, v.gapLate).toFixed(0) + 's'); if (!v.sim.state.lit) fail('vain bot never finished');
  const r = play(seeds[0], 90, { skipUpgrades: true, stop: true }); console.log('  no upgrades at all: beacon ' + at(r, 'beacon')); if (!r.sim.state.lit) fail('no-upgrade bot never finished');
}

/* ------------------------------------------------------------------ fuzz */
function inside(sim, a, who) {
  const S = sim.state, X1 = S.zones.C ? 40 : S.zones.B ? 24 : 8, g = D.FERRY.gang;
  if (who === 'customer' && a.ferry && Math.abs(a.x - g.x) < .7 && a.z > 8.5 && a.z < g.z + 2.2) return true;
  if (a.x < (who === 'player' ? -14 : D.PROM.x0) || a.x > X1 || a.z < -7 || a.z > D.PROM.z1) return false;
  if (a.x < D.ZONES.A.x0 && a.z < D.PROM.z0) return false;
  return true;
}
function inStation(S, a) { for (const id in S.stations) { const s = S.stations[id]; if (Math.abs(a.x - s.x) < s.w / 2 - .02 && Math.abs(a.z - s.z) < s.d / 2 - .02) return s; } return null; }
function fuzz(seed, mins) {
  const rnd = SS.rng(seed * 104729 + 5); let sim = SS.createSim({ seed }), S = sim.state, landed = {}, saves = 0, buys = 0, lifts = 0, oldest = 0, steps = 0, maxBirds = 0;
  const born = new Map(), hands = new Map(); let move = { x: 0, z: 0 }, hold = 0, last = null, target = null, path = [], bad = 0;
  const listen = () => { sim.on('built', p => { landed[p.id] = S.time; }); };
  listen();
  const say = m => { if (bad++ < 8) fail('fuzz seed ' + seed + ' @' + clock(S.time) + ': ' + m); };
  const finite = (o, p, depth) => { for (const k in o) { const v = o[k]; if (typeof v === 'number') { if (!isFinite(v) && !(k === 'eta' && v === Infinity) && k[0] !== '_') say('not a number: ' + p + k); } else if (v && typeof v === 'object' && k[0] !== '_' && depth < 4) finite(v, p + k + '.', depth + 1); } };
  const total = mins * 60;
  for (let t = 0; t < total;) {
    const dt = rnd() < .02 ? rnd() * .4 : rnd() < .5 ? 1 / 60 : 1 / 30; t += dt; steps++;
    if ((hold -= dt) <= 0) {
      hold = .2 + rnd() * 2.2; const e = rnd(); target = null;
      if (e < .1) move = null; else if (e < .13) move = { x: NaN, z: 4 }; else if (e < .16) move = { x: 50, z: -90 };
      else if (e < .5) { const a = rnd() * 7; move = { x: Math.cos(a), z: Math.sin(a) }; }
      else {                                                             // wander to somewhere that matters, so the run really progresses
        const all = [...S.pads, ...S.pads, ...Object.values(S.stations).map(s => ({ x: s.x, z: s.type === 'bench' ? s.z + 1.2 : s.type === 'display' ? s.z - 1.3 : s.type === 'till' ? s.z - 1.3 : s.z })), ...S.cash];
        target = all[Math.floor(rnd() * all.length)]; path = sim.debug.route(S.player.x, S.player.z, target.x, target.z); hold = 2 + rnd() * 6; move = { x: 0, z: 0 };
      }
    }
    if (target) { while (path.length && hyp(path[0].x - S.player.x, path[0].z - S.player.z) < .4) path.shift(); if (path.length) { const d = hyp(path[0].x - S.player.x, path[0].z - S.player.z); move = { x: (path[0].x - S.player.x) / d, z: (path[0].z - S.player.z) / d }; } else move = { x: 0, z: 0 }; }
    sim.update(dt, move);
    if (rnd() < .0006) sim.pay(Math.floor(rnd() * 60 * (1 + S.time / 60)));
    if (rnd() < .001) sim.buyShift(Object.keys(D.CREW)[Math.floor(rnd() * 6)]);
    if (rnd() < .001) { const o = D.OUTFITS[Math.floor(rnd() * D.OUTFITS.length)].id; if (!sim.buyOutfit(o)) sim.wear(o); }
    if (rnd() < .002) { const ids = Object.keys(D.UPGRADES); if (sim.buyUpgrade(ids[Math.floor(rnd() * ids.length)])) buys++; }
    if (steps % 6 === 0) {
      const P = S.player;
      if (!Number.isInteger(S.money) || S.money < 0) say('money ' + S.money);
      if (!inside(sim, P, 'player')) say('Pim off the floor at ' + P.x.toFixed(2) + ',' + P.z.toFixed(2));
      if (P.carry.length > P.cap) say('stack over cap');
      let s = inStation(S, P); if (s && !(S.time - (landed[s.id] || -9) < 1.2)) say('Pim inside ' + s.id);
      if (S.customers.length > 26) say(S.customers.length + ' birds'); maxBirds = Math.max(maxBirds, S.customers.length);
      for (const id in S.stations) { const q = S.stations[id]; if (q.stock !== undefined && (q.stock < 0 || q.stock > q.cap || !Number.isInteger(q.stock))) say(id + ' stock ' + q.stock + '/' + q.cap); if (q.type === 'bench' && (q.in < 0 || q.in > q.capIn || q.out < 0 || q.out > q.capOut || q.progress < 0 || q.progress > 1)) say(id + ' bench counts'); if (q.queue && new Set(q.queue).size !== q.queue.length) say(id + ' queue repeats'); }
      for (const c of S.customers) {
        if (!inside(sim, c, 'customer')) say('customer off the floor at ' + c.x.toFixed(2) + ',' + c.z.toFixed(2) + ' ' + c.state);
        s = inStation(S, c); if (s && !(S.time - (landed[s.id] || -9) < 1.5)) say('customer inside ' + s.id);
        if (!born.has(c.id)) born.set(c.id, S.time); const age = S.time - born.get(c.id); oldest = Math.max(oldest, age); if (age > 240 && age < 241) say('customer ' + c.id + ' has been here ' + age.toFixed(0) + 's, ' + c.state);
        if (!['enter', 'browse', 'wait', 'queue', 'pay', 'leave'].includes(c.state) || !D.MOODS.some(m => m.id === c.mood) || !(c.joy >= 0 && c.joy <= 1) || c.speed < 0 || c.speed > 1) say('customer fields ' + c.state + ' ' + c.mood + ' ' + c.speed);
        if (c.species === 'puffin') say('puffin customer');
      }
      for (const h of S.staff) {
        if (!inside(sim, h, 'crew')) say(h.id + ' off the floor'); s = inStation(S, h); if (s && !(S.time - (landed[s.id] || -9) < 1.5)) say(h.id + ' inside ' + s.id);
        if (h.role === 'hand') {
          let w = hands.get(h.id); if (!w) hands.set(h.id, w = { t: S.time, sig: '' });
          const sig = h.carry.join() + (hyp(h.x - (w.x || 0), h.z - (w.z || 0)) > 1); if (sig !== w.sig || !h.carry.length) { w.sig = h.carry.join() + false; w.t = S.time; w.x = h.x; w.z = h.z; }
          if (S.time - w.t > 25) { say(h.id + ' stuck holding ' + h.carry.join() + ' at ' + h.x.toFixed(1) + ',' + h.z.toFixed(1)); w.t = S.time; }
        }
      }
      finite(S, '', 0);
    }
    if (rnd() < .0004) {                                                  // save, reload, sometimes with a damaged file
      const sv = JSON.parse(JSON.stringify(sim.serialize())), before = { m: S.money, b: Object.keys(S.built).length, l: S.rep.level }; saves++;
      lifts += sim.debug.stats.lifts || 0; sim = SS.createSim({ save: sv, seed: seed * 31 + saves }); S = sim.state; landed = {}; born.clear(); hands.clear(); target = null; listen();
      if (S.outfit !== sv.outfit || D.OUTFITS.filter(o => S.outfits[o.id]).map(o => o.id).join() !== sv.outfits.join()) say('restore changed the wardrobe');
      if ((S.money !== before.m && S.money !== before.m + 15) || Object.keys(S.built).length !== before.b || S.rep.level !== before.l) say('restore changed money/built/level: ' + JSON.stringify([before, S.money, Object.keys(S.built).length, S.rep.level, sv.cash]));
      const off = sim.applyOffline(rnd() * 9000); if (off && (!Number.isInteger(off.coins) || off.coins < 1 || off.seconds > 7200)) say('offline ' + JSON.stringify(off));
    }
  }
  lifts += sim.debug.stats.lifts || 0;
  console.log('  seed ' + pad(seed, 4) + clock(total) + ' simulated, ' + steps + ' updates, built ' + Object.keys(S.built).length + '/' + (D.UNLOCKS.length + D.START.built.length) + ', upgrades ' + buys + ', save+restore ' + saves + ', served ' + S.served + ', most birds ' + maxBirds + ', oldest ' + oldest.toFixed(0) + 's, lifts ' + lifts + (bad ? ', PROBLEMS ' + bad : ', clean'));
}
function badSaves() {
  const good = play(1, 8).sim.serialize(), text = JSON.stringify(good); let n = 0;
  const tryIt = (save, what) => { n++; try { const sim = SS.createSim({ save, seed: 3 }); for (let i = 0; i < 200; i++) sim.update(.05, { x: 1, z: 0 }); if (!Number.isInteger(sim.state.money) || sim.state.money < 0) fail('bad save ' + what + ': money ' + sim.state.money); JSON.stringify(sim.serialize()); } catch (e) { fail('bad save ' + what + ' threw ' + e.message); } };
  [undefined, null, 0, 1, '', 'x', '{', [], {}, { v: 99 }, { v: 99, money: 'lots', built: 7 }, true, () => 1, { built: ['dispGram', 'beacon', '__proto__', 5, null] }, { built: { zoneB: 1 } }, { v: 1, money: -5, rep: 'x', stations: [], up: null }, { up: { pack: 1e9, boots: -3, nope: 4, polish: NaN } }, text, Object.assign({}, good, { v: 2, extra: { a: 1 } })].forEach((s, i) => tryIt(s, '#' + i));
  for (const k in good) { for (const v of [undefined, null, 'zzz', -1, NaN, 1e308, [], {}, [[]], { a: { b: 1 } }]) tryIt(Object.assign({}, good, { [k]: v }), k + '=' + JSON.stringify(v)); }
  const rnd = SS.rng(9); for (let i = 0; i < 150; i++) { const a = Math.floor(rnd() * text.length), cut = text.slice(0, a) + (rnd() < .5 ? '' : String(Math.floor(rnd() * 99))) + text.slice(a + 1 + Math.floor(rnd() * 5)); let s = cut; try { s = JSON.parse(cut); } catch (e) { /* passes through as text */ } tryIt(s, 'cut' + i); }
  const S = SS.createSim({ save: good, seed: 2 }).state; if (S.money !== good.money || Object.keys(S.built).length !== good.built.length) fail('good save lost something');
  const again = SS.createSim({ save: good, seed: 2 }).serialize(); for (const k of ['money', 'served', 'earned', 'built', 'shifts', 'paid', 'up', 'stations', 'cash', 'rep', 'goals', 'outfit', 'outfits', 'joy']) if (JSON.stringify(again[k]) !== JSON.stringify(good[k])) fail('round trip differs in ' + k + ': ' + JSON.stringify(good[k]).slice(0, 90) + ' -> ' + JSON.stringify(again[k]).slice(0, 90));
  console.log('  ' + n + ' damaged saves tried');
}

function perf() {
  const sim = SS.createSim({ seed: 4 }), S = sim.state; sim.pay(5e6);
  const bot = new Player(sim, 4, {});
  while (S.time < 3000 && !(S.staff.length === 6 && S.lit)) sim.update(1 / 30, bot.tick(1 / 30));
  sim.debug.T.walkIns = 34; sim.debug.T.walkInsFerry = 34; for (let i = 1; i < sim.debug.T.visits.length; i++) sim.debug.T.visits[i] = 90;      // keep the pier packed
  for (let i = 0; i < 6000; i++) sim.update(1 / 60, bot.tick(1 / 60));
  let birds = 0, worst = 0, spent = 0; const n = 12000;
  for (let i = 0; i < n; i++) { const m = bot.tick(1 / 60), a = process.hrtime.bigint(); sim.update(1 / 60, m); const d = Number(process.hrtime.bigint() - a) / 1e6; spent += d; worst = Math.max(worst, d); birds += S.customers.length; }
  console.log('\nSPEED  update(1/60) averages ' + (spent / n).toFixed(4) + ' ms, worst ' + worst.toFixed(2) + ' ms, with ' + (birds / n).toFixed(1) + ' customers and ' + S.staff.length + ' crew');
  if (spent / n > .5) fail('too slow');
}

if (mode === 'human' || mode === 'all') human();
if (mode === 'lazy' || mode === 'all') lazy();
if (mode === 'fuzz' || mode === 'all') { console.log('\nFUZZ'); for (const s of seeds) fuzz(s, +opt('mins', 60)); }
if (mode === 'save' || mode === 'fuzz' || mode === 'all') { console.log('\nSAVES'); badSaves(); }
if (mode === 'perf' || mode === 'all') perf();
console.log(failed ? '\n' + failed + ' check(s) failed' : '\nAll checks passed');
process.exitCode = failed ? 1 : 0;
