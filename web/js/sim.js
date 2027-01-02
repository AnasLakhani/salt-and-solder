/* Salt & Solder: the simulation. Pure logic: no THREE, no DOM, runs in a browser and in Node.
   The API and the shape of `state` are described in docs/HOW-IT-WORKS.md. Fields starting with "_" are private to this file. */
(function () {
  'use strict';
  const SS = globalThis.SS = globalThis.SS || {};

  const SAVE_V = 1, MAX_STEP = 1 / 30, BIRD_CAP = 26;

  // Feel and pacing. Prices, costs and caps live in data.js.
  const T = {
    pim: { speed: 4.7, r: .35, cap: 4, reach: .95, every: 1 / 9, dwell: .1, west: -14, serve: 1.1, cash: 1.3, bottle: .95, help: 2.2, binWait: .6 },
    guest: { speed: 2.5, r: .28, patience: 30, one: .5, two: .32 },                        // half the birds want one thing, a third want two, the rest three
    // Joy runs from 1 to 0. It lasts `shelf` seconds of standing at a bare shelf, or `line` seconds in line once `free` seconds have gone by; giving something up costs `gone`, getting it at last gives `treat`.
    // Some birds have all day and some have a boat to catch (`rush`); the first `gentle` ones in a new shop are easy-going (`ease`). `tip` is a glad bird's share on top; `keep` is how much one opinion moves the shop's score.
    joy: { shelf: 24, line: 36, free: 5, gone: .2, treat: .06, gentle: 5, ease: .4, rush: [.7, 1.5], tip: .2, keep: 1 / 14, start: 80 },
    fuss: { shelf: [9, 13], queue: [15, 21], again: [10, 15], gap: [5, 9] },               // seconds of waiting before a bird speaks up; `gap` keeps them from all talking at once
    crew: { speed: 3.5, r: .28, cap: 2, every: 1 / 7, reach: 1.1, giveUp: 12 },
    shift: { secs: 300, soon: 30, wage: .2, most: 2, nag: 75 },                             // a hire works this long and then goes home; the wage to call them back is a share of the hiring fee
    till: { base: .8, each: .5 },
    visits: [0, 6, 8.5, 11, 14, 17, 21],     // walk-in birds a minute, by number of shelves
    night: .35,                                // share of them that still comes after dark: time to catch up
    walkIns: 17, walkInsFerry: 11,             // most walk-ins at once, normally and around a ferry
    gust: 1.3,                                 // tail wind
    ferry: { move: 7, stay: 70, extra: 14, first: 25, gapMin: 170, gapMax: 200, share: .75, load: 4, most: 10, land: [1.5, 2.5] },
    bottle: { first: 80, min: 65, max: 95, ttl: 40, worth: 45 },
    offline: { cap: 7200, share: .07, least: 30 },
  };

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hyp = (x, z) => Math.sqrt(x * x + z * z);
  const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;
  const whole = (v, a, b, d) => Math.floor(clamp(num(v, d), a, b));
  const obj = v => (v && typeof v === 'object') ? v : {};
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const nice = n => { const s = n < 100 ? 5 : n < 1000 ? 10 : n < 10000 ? 50 : n < 100000 ? 500 : 5000; return Math.max(s, Math.round(n / s) * s); };

  // The painted sky begins at sunrise. Spread its daylight and twilight keys across
  // the device's local hours, without using location or changing elapsed play time.
  SS.localDay = function (date = new Date()) {
    const h = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
    if (h >= 6 && h < 18) return (h - 6) * .70 / 12;
    if (h >= 18 && h < 19) return .70 + (h - 18) * .05;
    if (h >= 5 && h < 6) return .92 + (h - 5) * .08;
    return .75 + (h < 5 ? h + 5 : h - 19) * .17 / 10;
  };

  SS.createSim = function (opts) {
    opts = opts || {};
    const D = SS.data, ST = D.STATIONS, UN = D.UNLOCKS, ITEMS = D.ITEMS;
    const seed = num(opts.seed, (Date.now() & 0x7fffffff)) | 0;
    const rnd = SS.rng(seed || 1);
    const rr = (a, b) => a + (b - a) * rnd();
    const pick = l => l[Math.min(l.length - 1, rnd() * l.length | 0)];

    const BENCH = {}, SHELF = {}, UNLOCK = {};
    for (const id in ST) { if (ST[id].type === 'bench') BENCH[ST[id].item] = id; if (ST[id].type === 'display') SHELF[ST[id].item] = id; }
    for (const u of UN) UNLOCK[u.id] = u;
    const LOOKS = D.SPECIES.filter(s => s !== D.PLAYER.species);

    /* ------------------------------------------------------------ events */
    const subs = Object.create(null);
    function on(type, fn) {
      (subs[type] || (subs[type] = [])).push(fn);
      return () => { const l = subs[type], i = l ? l.indexOf(fn) : -1; if (i >= 0) l.splice(i, 1); };
    }
    function emit(type, data) {
      const l = subs[type]; if (!l) return;
      for (let i = 0; i < l.length; i++) {
        try { l[i](data); } catch (e) { if (typeof console !== 'undefined') console.error('sim event "' + type + '"', e); }
      }
    }

    /* ------------------------------------------------------------ state */
    let S, list, docks, benches, shelves, tills, bin, guests, mob, waiting, pv, stats, perks, G, timers, income, paidBy, unlockDirty, padWork, playerWork, nextId, lastLook;

    function fresh() {
      const ps = D.START.player;
      S = {
        time: 0, money: Math.max(0, Math.floor(D.START.money)), lit: false,
        // Headless simulations can still run a whole day in a short deterministic test.
        get dayPhase() { return opts.dayPhase ? opts.dayPhase() : this.time / D.DAY % 1; },
        zones: { A: true, B: false, C: false }, built: {}, served: 0, earned: 0,
        player: { x: ps.x, z: ps.z, heading: 0, speed: 0, carry: [], cap: T.pim.cap },
        stations: {}, pads: [], customers: [], staff: [], cash: [], bottle: null,
        boosts: { pay: 0, feet: 0, bench: 0 },
        ferry: { phase: 'away', t: 0, eta: Infinity, left: 0, total: 0, served: 0 },
        rep: { level: 1, xp: 0, need: D.REP.need(1) }, goal: null, up: {},
        outfit: 'mender', outfits: { mender: true },                                       // what Pim wears, and what hangs in the wardrobe
        joy: { score: T.joy.start, n: 0, glad: 0, fine: 0, fed: 0, cross: 0, last: [] },     // the shop's score out of 100, how many birds had their say, how they felt, and the latest few, newest first
      };
      countPerks();
      for (const id in D.UPGRADES) S.up[id] = 0;
      list = []; docks = []; benches = []; shelves = []; tills = []; bin = null; guests = new Map(); mob = []; waiting = {};
      for (const k of D.PRODUCTS) waiting[k] = 0;
      pv = { x: 0, z: 0 };
      stats = { picked: 0, benched: 0, stocked: 0, cashed: 0, upgrades: 0, outfits: 0, ferries: 0, sold: 0, tips: 0, binned: 0 };
      G = { i: 0, ms: null, n: 0, pads: 0, rest: 0, think: 0, spot: { x: ps.x, z: ps.z, key: '', hold: 0 } };
      timers = { spawn: 1, opened: 0, bottle: T.bottle.first, ferryIn: -1, ferryClock: 0, land: 0, toLand: 0, spent: 0, over: 0, full: 0, fuss: 0 };
      income = { slots: new Float64Array(12), i: 0, t: 0, age: 0, crew: 0 };
      paidBy = {}; unlockDirty = true;
      padWork = { id: null, on: 0, acc: 0, amount: 0, t: 0 };
      playerWork = { t: 0 };
      nextId = 1; lastLook = '';
      for (const id of D.START.built) { S.built[id] = true; if (ST[id]) addStation(id, true); }
      for (const s of docks) s.stock = Math.min(s.cap, 6);
    }

    const lvl = id => S.up[id] || 0;
    const boon = id => lvl(id) * D.UPGRADES[id].step;
    function countPerks() { perks = {}; for (const o of D.OUTFITS) if (o.perk && S.outfits[o.id]) perks[o.perk.id] = (perks[o.perk.id] || 0) + o.perk.by; }
    const perk = id => perks[id] || 0;                                      // what all of Pim's outfits together are good for
    const pimCap = () => T.pim.cap + boon('pack') + perk('carry');
    const crewCap = () => T.crew.cap + boon('crewPack');
    const priceOf = k => Math.max(1, Math.round(ITEMS[k].price * (1 + boon('polish'))));
    const gust = () => S.boosts.feet > 0 ? T.gust : 1;

    function addStation(id, quiet) {
      const d = ST[id];
      const s = { id, type: d.type, x: d.x, z: d.z, w: d.w, d: d.d, item: d.item || null, _x0: d.x - d.w / 2, _x1: d.x + d.w / 2, _z0: d.z - d.d / 2, _z1: d.z + d.d / 2, _dwell: 0, _rin: 0, _rout: 0, _soft: quiet ? 0 : .7 };
      if (d.type === 'dock') { s.stock = 0; s.cap = d.cap; s._acc = 0; docks.push(s); }
      if (d.type === 'bench') { s.in = 0; s.capIn = d.capIn; s.out = 0; s.capOut = d.capOut; s.progress = 0; s.busy = false; s._help = false; benches.push(s); }
      if (d.type === 'display') { s.stock = 0; s.cap = d.cap + boon('shelf'); s._spots = browseSpots(s); shelves.push(s); }
      if (d.type === 'till') {
        s.manned = false; s.queue = []; s.serving = 0; s.tube = false; s._def = d; tills.push(s);
        s._pile = { id, x: d.cash.x, z: d.cash.z, amount: 0 };          // listed in state.cash only while there is something in it
      }
      if (d.type === 'bin') bin = s;
      S.stations[id] = s; list.push(s);
      return s;
    }

    // Where birds stand to look at a shelf: a front row, two places behind (the middle stays free for stocking), then a second row.
    function browseSpots(s) {
      const f = s._z1 + .56, b = s._z0 - .56, f2 = f + .85;
      return [[-1, f, 0], [0, f, 0], [1, f, 0], [-1.08, b, 0], [1.08, b, 0], [-1.35, f2, 1], [-.45, f2, 1], [.45, f2, 1], [1.35, f2, 1]]
        .map(p => ({ x: s.x + p[0], z: p[1], row: p[2], by: 0 }));
    }

    function addMoney(n) { S.money += n; }
    function pileUp(s, n) { if (n > 0) { if (!s._pile.amount) S.cash.push(s._pile); s._pile.amount += n; } }
    function sweep(c) { const n = c.amount; c.amount = 0; S.cash.splice(S.cash.indexOf(c), 1); addMoney(n); emit('cash', { amount: n, x: c.x, z: c.z, till: c.id }); }
    function earn(n) { S.earned += n; income.slots[income.i] += n; }

    /* ------------------------------------------------------------ the floor: obstacles, grid, paths */
    const CELL = .5, GX = D.PROM.x0, GZ = D.ZONES.A.z0, ZS = D.PROM.z1;
    let farX = -1e9; for (const z in D.ZONES) farX = Math.max(farX, D.ZONES[z].x1);
    const NX = Math.ceil((farX - GX) / CELL), NZ = Math.ceil((ZS - GZ) / CELL), NN = NX * NZ;
    const open = new Uint8Array(NN), gCost = new Float32Array(NN), came = new Int32Array(NN), seen = new Uint32Array(NN), shut = new Uint32Array(NN);
    const heapN = new Int32Array(NN * 8), heapF = new Float32Array(NN * 8);
    let stamp = 0, X1 = D.ZONES.A.x1, obs = [];
    const cellX = i => GX + (i + .5) * CELL, cellZ = j => GZ + (j + .5) * CELL;

    function rebuildFloor() {
      X1 = D.ZONES.A.x1;
      for (const z in D.ZONES) if (S.zones[z]) X1 = Math.max(X1, D.ZONES[z].x1);
      obs = [{ x0: GX - 20, x1: D.ZONES.A.x0, z0: GZ - 20, z1: D.PROM.z0, st: null }];           // open water west of the boathouse
      for (const r of D.RAILS) if (r.x1 <= X1 + .01) obs.push({ x0: r.x0, x1: r.x1, z0: r.z - .08, z1: r.z + .08, st: null });
      for (const s of list) {
        const o = { x0: s._x0, x1: s._x1, z0: s._z0, z1: s._z1, st: s };                             // close gaps nobody fits through
        if (o.z0 - GZ < .8) o.z0 = GZ - 2;
        if (o.x0 - D.ZONES.A.x0 < .8) o.x0 = D.ZONES.A.x0 - 2;
        if (farX - o.x1 < .8) o.x1 = farX + 2;
        obs.push(o);
      }
      const free = new Uint8Array(NN);
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (roomy(cellX(i), cellZ(j), .36)) free[j * NX + i] = 1;
      open.fill(0);                                                                                  // keep only what connects to the promenade
      const start = Math.floor((8 - GZ) / CELL) * NX + Math.floor((-12 - GX) / CELL), stack = [start]; open[start] = 1;
      while (stack.length) {
        const n = stack.pop(), i = n % NX, j = n / NX | 0;
        if (i > 0 && free[n - 1] && !open[n - 1]) { open[n - 1] = 1; stack.push(n - 1); }
        if (i < NX - 1 && free[n + 1] && !open[n + 1]) { open[n + 1] = 1; stack.push(n + 1); }
        if (j > 0 && free[n - NX] && !open[n - NX]) { open[n - NX] = 1; stack.push(n - NX); }
        if (j < NZ - 1 && free[n + NX] && !open[n + NX]) { open[n + NX] = 1; stack.push(n + NX); }
      }
    }

    // Is a circle of radius r at (x, z) on the floor and clear of everything?
    function roomy(x, z, r, west) {
      if (x < (west === undefined ? GX : west) + r || x > X1 - r || z < GZ + r || z > ZS - r) return false;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i], dx = x - clamp(x, o.x0, o.x1), dz = z - clamp(z, o.z0, o.z1);
        if (dx * dx + dz * dz < r * r) return false;
      }
      return true;
    }

    // Straight line free of obstacles grown by r?
    function sight(ax, az, bx, bz, r) {
      const dx = bx - ax, dz = bz - az;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i], x0 = o.x0 - r, x1 = o.x1 + r, z0 = o.z0 - r, z1 = o.z1 + r;
        let t0 = 0, t1 = 1;
        if (dx > -1e-9 && dx < 1e-9) { if (ax <= x0 || ax >= x1) continue; }
        else { let a = (x0 - ax) / dx, b = (x1 - ax) / dx; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 >= t1) continue; }
        if (dz > -1e-9 && dz < 1e-9) { if (az <= z0 || az >= z1) continue; }
        else { let a = (z0 - az) / dz, b = (z1 - az) / dz; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 >= t1) continue; }
        return false;
      }
      return true;
    }

    function nearestCell(x, z) {
      const ci = clamp(Math.floor((x - GX) / CELL), 0, NX - 1), cj = clamp(Math.floor((z - GZ) / CELL), 0, NZ - 1);
      if (open[cj * NX + ci]) return cj * NX + ci;
      let best = -1, bd = 1e9;
      for (let r = 1; r < NX; r++) {
        for (let j = cj - r; j <= cj + r; j++) {
          if (j < 0 || j >= NZ) continue;
          const edge = j === cj - r || j === cj + r;
          for (let i = ci - r; i <= ci + r; i += edge ? 1 : 2 * r) {
            if (i < 0 || i >= NX || !open[j * NX + i]) continue;
            const d = (cellX(i) - x) * (cellX(i) - x) + (cellZ(j) - z) * (cellZ(j) - z);
            if (d < bd) { bd = d; best = j * NX + i; }
          }
        }
        if (best >= 0 && r * CELL > Math.sqrt(bd)) break;
      }
      return best;
    }

    let hn = 0;
    function heapPush(n, f) {
      let i = hn++;
      while (i > 0) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapF[i] = heapF[p]; heapN[i] = heapN[p]; i = p; }
      heapF[i] = f; heapN[i] = n;
    }
    function heapPop() {
      const top = heapN[0], f = heapF[--hn], n = heapN[hn];
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapF[i] = heapF[c]; heapN[i] = heapN[c]; i = c; }
      heapF[i] = f; heapN[i] = n;
      return top;
    }
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    const chain = [];

    // Append a walkable, smoothed route from a to b onto `path` (flat x,z pairs, `n` points used). Returns the new point count.
    function route(ax, az, bx, bz, path, n) {
      if (sight(ax, az, bx, bz, .26)) { path[n * 2] = bx; path[n * 2 + 1] = bz; return n + 1; }
      const from = nearestCell(ax, az), to = nearestCell(bx, bz);
      if (from < 0 || to < 0) { path[n * 2] = bx; path[n * 2 + 1] = bz; return n + 1; }
      stamp++; hn = 0;
      const ti = to % NX, tj = to / NX | 0;
      seen[from] = stamp; gCost[from] = 0; came[from] = -1; heapPush(from, 0);
      let found = false;
      while (hn > 0) {
        const c = heapPop();
        if (shut[c] === stamp) continue;
        shut[c] = stamp;
        if (c === to) { found = true; break; }
        const ci = c % NX, cj = c / NX | 0;
        for (let k = 0; k < 8; k++) {
          const e = NB[k], i = ci + e[0], j = cj + e[1];
          if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
          const m = j * NX + i;
          if (!open[m] || shut[m] === stamp) continue;
          if (k > 3 && (!open[cj * NX + i] || !open[j * NX + ci])) continue;
          const g = gCost[c] + e[2];
          if (seen[m] === stamp && gCost[m] <= g) continue;
          seen[m] = stamp; gCost[m] = g; came[m] = c;
          const dx = Math.abs(i - ti), dz = Math.abs(j - tj);
          heapPush(m, g + (dx > dz ? dx + .4142 * dz : dz + .4142 * dx) * 1.001);
        }
      }
      if (!found) { path[n * 2] = bx; path[n * 2 + 1] = bz; return n + 1; }
      let m = 0;
      for (let c = to; c >= 0; c = came[c]) chain[m++] = c;
      // pull the string tight
      let px = ax, pz = az, i = m - 1;
      while (i >= 0) {
        if (sight(px, pz, bx, bz, .26)) break;
        let k = i;
        while (k > 0 && sight(px, pz, cellX(chain[k - 1] % NX), cellZ(chain[k - 1] / NX | 0), .26)) k--;
        px = cellX(chain[k] % NX); pz = cellZ(chain[k] / NX | 0);
        path[n * 2] = px; path[n * 2 + 1] = pz; n++;
        i = k - 1;
      }
      path[n * 2] = bx; path[n * 2 + 1] = bz;
      return n + 1;
    }

    // Keep a circle out of obstacles and on the floor. A station that has just landed eases birds out instead of snapping them.
    function block(p, r, west, dt) {
      for (let pass = 0; pass < 3; pass++) {
        let hit = false;
        for (let i = 0; i < obs.length; i++) {
          const o = obs[i];
          if (p.x <= o.x0 - r || p.x >= o.x1 + r || p.z <= o.z0 - r || p.z >= o.z1 + r) continue;
          const dx = p.x - clamp(p.x, o.x0, o.x1), dz = p.z - clamp(p.z, o.z0, o.z1), d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          const soft = o.st && o.st._soft > 0;
          if (d2 > 1e-9) {
            if (soft && pass) continue;
            const d = Math.sqrt(d2), m = soft ? Math.min(r - d, 6.5 * dt) : r - d;
            p.x += dx / d * m; p.z += dz / d * m;
          } else {
            if (pass) continue;
            const l = p.x - o.x0, e = o.x1 - p.x, n = p.z - o.z0, s = o.z1 - p.z, near = Math.min(l, e, n, s), m = Math.min(near + r, 6.5 * dt);
            if (near === s) p.z += m; else if (near === n) p.z -= m; else if (near === l) p.x -= m; else p.x += m;
          }
          hit = true;
        }
        p.x = clamp(p.x, west + r, X1 - r); p.z = clamp(p.z, GZ + r, ZS - r);
        if (!hit) break;
      }
    }

    /* ------------------------------------------------------------ walking (customers and crew) */
    function mover(a) {
      a._vx = 0; a._vz = 0; a._path = []; a._pn = 0; a._pi = 0; a._gx = a.x; a._gz = a.z; a._top = 3;
      a._mx = a.x; a._mz = a.z; a._mt = 0; a._stall = 0; a._strikes = 0; a._ghost = 0; a._near = 0; a._trip = 0; a._due = 1e9; a._ox = 0; a._oz = 0; a._still = true; a._plank = false;
      return a;
    }
    function setOff(a, x, z) {
      a._gx = x; a._gz = z; a._pi = 0; a._near = 0; a._stall = 0; a._strikes = 0; a._trip = 0;
      let l = 0, px = a.x, pz = a.z;
      for (let i = 0; i < a._pn; i++) { l += hyp(a._path[i * 2] - px, a._path[i * 2 + 1] - pz); px = a._path[i * 2]; pz = a._path[i * 2 + 1]; }
      a._due = l / 2.5 * 2.2 + 12;
    }
    function goTo(a, x, z) {
      if (a._pn && a._gx === x && a._gz === z) return;
      a._pn = route(a.x, a.z, x, z, a._path, 0); setOff(a, x, z);
    }
    // Walk by way of several points: goVia(bird, x,z, x,z, ...), the last pair being the destination.
    function goVia(a, ...at) {
      let n = 0, px = a.x, pz = a.z;
      for (let i = 0; i < at.length; i += 2) { n = route(px, pz, at[i], at[i + 1], a._path, n); px = at[i]; pz = at[i + 1]; }
      a._pn = n; setOff(a, px, pz);
    }
    function turn(a, h, dt, k) {
      let d = (h - a.heading) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      a.heading += d * (1 - Math.exp(-k * dt));
      if (a.heading > Math.PI) a.heading -= Math.PI * 2; else if (a.heading < -Math.PI) a.heading += Math.PI * 2;
    }
    const face = (a, x, z, dt) => turn(a, Math.atan2(x - a.x, z - a.z), dt, 9);

    function steer(a, dt, top) {
      a._top = top; a._trip += dt;
      let tx, tz, d, last;
      for (;;) {
        last = a._pi >= a._pn - 1;
        tx = last ? a._gx : a._path[a._pi * 2]; tz = last ? a._gz : a._path[a._pi * 2 + 1];
        d = hyp(tx - a.x, tz - a.z);
        if (last || d > .38) break;
        a._pi++;
      }
      const want = last ? (d < .05 ? 0 : Math.min(top, d * 5)) : top, k = 1 - Math.exp(-10 * dt);
      a._vx += ((d > 1e-6 ? (tx - a.x) / d : 0) * want - a._vx) * k; a._vz += ((d > 1e-6 ? (tz - a.z) / d : 0) * want - a._vz) * k;
      a.x += a._vx * dt; a.z += a._vz * dt;
      const v = hyp(a._vx, a._vz);
      a.speed = v < .12 ? 0 : Math.min(1, v / top);
      a._still = last && d < .3;
      a._near = last && d < 1 ? a._near + dt : 0;
      if (v > .5) turn(a, Math.atan2(a._vx, a._vz), dt, 10);
      watch(a, dt);
      return d;
    }
    // Close enough, or as close as the crowd allows.
    const there = (a, eps) => a._pi >= a._pn - 1 && a._near > 0 && (a._near > 1.3 || hyp(a._gx - a.x, a._gz - a.z) < (eps || .3));

    // Anyone who stops making headway gets a new route and slips through the crowd; failing that, a nudge; failing that, a lift.
    function watch(a, dt) {
      if (a._ghost > 0) a._ghost -= dt;
      if ((a._mt += dt) < .5) return;
      a._mt = 0;
      const moved = hyp(a.x - a._mx, a.z - a._mz), far = hyp(a._gx - a.x, a._gz - a.z) > .95;
      a._mx = a.x; a._mz = a.z;
      if (!far) { a._stall = 0; a._trip = 0; return; }
      if (a._trip > a._due) { lift(a, a._gx, a._gz); return; }
      if (moved > .3) { a._stall = 0; if (moved > .8) a._strikes = 0; return; }
      a._stall += .5;
      if (a._stall < 2.5) return;
      a._stall = 0; a._strikes++; a._ghost = 1.8;
      if (a._strikes >= 3) { lift(a, a.x, a.z); return; }
      a._pn = route(a.x, a.z, a._gx, a._gz, a._path, 0); a._pi = 0;
    }
    function lift(a, x, z) {
      const c = nearestCell(x, z);
      if (c >= 0) { a.x = cellX(c % NX); a.z = cellZ(c / NX | 0); }
      a._vx = a._vz = 0; a._ghost = 1; const s = a._strikes;
      a._pn = route(a.x, a.z, a._gx, a._gz, a._path, 0); setOff(a, a._gx, a._gz); a._strikes = s > 4 ? 0 : s;
      stats.lifts = (stats.lifts || 0) + 1;
    }

    // Birds make room for each other, but gently enough that nobody can be walled in. Pim always has right of way.
    function separate(dt) {
      const R = .64, n = mob.length, k = 1 - Math.exp(-14 * dt), P = S.player;
      for (let i = 0; i < n; i++) {
        const a = mob[i]; if (a._plank || a._ghost > 0) continue;
        for (let j = i + 1; j < n; j++) {
          const b = mob[j];
          let dx = b.x - a.x; if (dx > R || dx < -R) continue;
          let dz = b.z - a.z; if (dz > R || dz < -R) continue;
          let d2 = dx * dx + dz * dz; if (d2 >= R * R || b._plank || b._ghost > 0) continue;
          if (d2 < 1e-6) { dx = (i & 1) ? .01 : -.01; dz = .008; d2 = dx * dx + dz * dz; }
          const d = Math.sqrt(d2), ux = dx / d, uz = dz / d, m = (R - d) * k, wa = a._still ? .2 : 1, wb = b._still ? .2 : 1;
          a._ox -= ux * m * wa / (wa + wb); a._oz -= uz * m * wa / (wa + wb);
          b._ox += ux * m * wb / (wa + wb); b._oz += uz * m * wb / (wa + wb);
          if (!a._still) sidestep(a, ux, uz, m);
          if (!b._still) sidestep(b, -ux, -uz, m);
        }
      }
      for (let i = 0; i < n; i++) {
        const a = mob[i];
        if (a._plank) { a._ox = a._oz = 0; continue; }
        let l = hyp(a._ox, a._oz); const most = (a._still ? 1.1 : .55 * a._top) * dt;
        if (l > most) { a._ox *= most / l; a._oz *= most / l; }
        if (a._ghost <= 0) {
          const dx = a.x - P.x, dz = a.z - P.z, d2 = dx * dx + dz * dz;
          if (d2 < .49) {
            const d = Math.sqrt(d2) || .01, m = Math.min((.7 - d) * (1 - Math.exp(-16 * dt)), 4.5 * dt);
            a._ox += (d2 ? dx / d : 1) * m; a._oz += (d2 ? dz / d : 0) * m;
          }
        }
        a.x += a._ox; a.z += a._oz; a._ox = a._oz = 0;
        block(a, T.guest.r, GX, dt);
      }
    }
    function sidestep(a, ux, uz, m) {
      const f = a._vx * ux + a._vz * uz; if (f <= 0) return;         // only for what is ahead
      let tx = a._vx - f * ux, tz = a._vz - f * uz; const l = hyp(tx, tz);
      if (l < .15 * f) { tx = -uz; tz = ux; } else { tx /= l; tz /= l; } // no lean yet: everyone keeps right
      a._ox += tx * m * .9; a._oz += tz * m * .9;
    }

    /* ------------------------------------------------------------ Pim */
    const footDist = (p, s) => hyp(p.x - clamp(p.x, s._x0, s._x1), p.z - clamp(p.z, s._z0, s._z1));
    function topMost(carry, kind) { for (let i = carry.length - 1; i >= 0; i--) if (carry[i] === kind) return i; return -1; }

    function movePim(dt, mx, mz) {
      const P = S.player, top = T.pim.speed * (1 + boon('boots') + perk('speed')) * gust(), l = hyp(mx, mz), k = 1 - Math.exp(-dt * (l > .02 ? 12 : 16));
      pv.x += (mx * top - pv.x) * k; pv.z += (mz * top - pv.z) * k;
      const ox = P.x, oz = P.z;
      P.x += pv.x * dt; P.z += pv.z * dt;
      block(P, T.pim.r, T.pim.west, dt);
      const ax = (P.x - ox) / dt, az = (P.z - oz) / dt, av = hyp(ax, az);
      if (av < hyp(pv.x, pv.z)) { pv.x = ax; pv.z = az; }
      const sp = l > .02 || av > .4 ? Math.min(1, av / top) : 0;
      P.speed += (sp - P.speed) * (1 - Math.exp(-14 * dt)); if (P.speed < .01) P.speed = 0;
      if (l > .05) turn(P, Math.atan2(mx, mz), dt, 14);
    }

    // One action at the closest station that has something to do. Returns true when an item moved.
    function workAt(s) {
      const P = S.player, c = P.carry, roomLeft = c.length < P.cap;
      if (s.type === 'dock') {
        if (s.stock < 1) return false;
        if (!roomLeft) { playerWork.full = true; return false; }
        s.stock--; c.push('salvage'); stats.picked++;
        emit('pickup', { who: 'player', id: 'player', kind: 'salvage', station: s.id }); return true;
      }
      if (s.type === 'bench') {
        const i = s.in < s.capIn ? topMost(c, 'salvage') : -1;
        if (i >= 0) {
          c.splice(i, 1); s.in++; stats.benched++;
          emit('drop', { who: 'player', id: 'player', kind: 'salvage', station: s.id }); return true;
        }
        if (s.out < 1) return false;
        if (!roomLeft) { playerWork.full = true; return false; }
        s.out--; c.push(s.item);
        emit('pickup', { who: 'player', id: 'player', kind: s.item, station: s.id }); return true;
      }
      if (s.type === 'display') {
        const i = s.stock < s.cap ? topMost(c, s.item) : -1;
        if (i < 0) return false;
        c.splice(i, 1); s.stock++; stats.stocked++; stats.shelved = (stats.shelved || 0) + 1;
        emit('drop', { who: 'player', id: 'player', kind: s.item, station: s.id }); return true;
      }
      if (s.type === 'bin') {
        if (!c.length || s._dwell < T.pim.binWait) return false;
        const kind = c.pop(); stats.binned++;
        emit('drop', { who: 'player', id: 'player', kind, station: s.id }); return true;
      }
      return false;
    }

    function workPim(dt) {
      const P = S.player;
      P.cap = pimCap();
      let near = 0;
      for (let i = 0; i < list.length; i++) {
        const s = list[i], d = s.type === 'till' ? 9 : footDist(P, s);
        s._pd = d;
        if (d <= T.pim.reach) { s._dwell += dt; near++; } else s._dwell = 0;
        if (s.type === 'bench') s._help = d <= T.pim.reach;
      }
      playerWork.t -= dt; timers.full -= dt; playerWork.full = false;
      if (near && playerWork.t <= 0) {
        for (let tries = 0, floor = -1; tries < near; tries++) {        // nearest first
          let best = null;
          for (let i = 0; i < list.length; i++) { const s = list[i]; if (s._pd <= T.pim.reach && s._pd > floor && s._dwell >= T.pim.dwell && (!best || s._pd < best._pd)) best = s; }
          if (!best) break;
          if (workAt(best)) { playerWork.t = T.pim.every; playerWork.full = false; break; }
          floor = best._pd;
        }
        if (playerWork.full && timers.full <= 0) { timers.full = 2; emit('full', {}); }
      }
      for (let i = S.cash.length - 1; i >= 0; i--) {
        const c = S.cash[i];
        if (hyp(P.x - c.x, P.z - c.z) < T.pim.cash) { stats.cashed++; sweep(c); }
      }
      const b = S.bottle;
      if (b && hyp(P.x - b.x, P.z - b.z) < T.pim.bottle) openBottle(b);
      payPad(dt);
    }

    /* ------------------------------------------------------------ pads */
    const padAt = u => u.at || ST[u.id];
    function refreshPads() {
      unlockDirty = false;
      for (const u of UN) {
        const back = u.kind === 'hire' && S.built[u.id] && !onShift(u.id); if (S.built[u.id] && !back) continue;
        let i = 0; while (i < S.pads.length && S.pads[i].id !== u.id) i++;
        if (i < S.pads.length) continue;
        if (S.served < (u.minServed || 0) || !u.needs.every(n => S.built[n])) continue;
        const at = padAt(u);
        const cost = back ? wage(u) : u.cost; S.pads.push({ id: u.id, kind: back ? 'recall' : u.kind, name: back ? callBack(u) : u.name, x: at.x, z: at.z, cost, paid: Math.min(paidBy[u.id] || 0, cost), affordable: false, since: S.time });
      }
    }
    function payPad(dt) {
      const P = S.player, h = D.PAD / 2; let on = null;
      for (let i = 0; i < S.pads.length; i++) {
        const p = S.pads[i];
        p.affordable = S.money >= p.cost - p.paid;
        if (!on && Math.abs(P.x - p.x) <= h && Math.abs(P.z - p.z) <= h) on = p;
      }
      const W = padWork;
      if (!on || on.id !== W.id) { flushSpend(); W.id = on ? on.id : null; W.on = 0; W.acc = 0; W.t = 0; if (!on) return; }
      W.on += dt; W.t += dt;
      if (W.on < .15) return;                                             // walking across costs nothing
      const left = on.cost - on.paid;
      if (left > 0 && S.money > 0) {
        W.acc += Math.max(30, on.cost / 1.1) * dt;
        const n = Math.min(Math.floor(W.acc), left, S.money);
        if (n > 0) { W.acc -= n; S.money -= n; on.paid += n; paidBy[on.id] = on.paid; W.amount += n; }
        if (S.money <= 0) W.acc = 0;
      }
      if (W.t >= 1 / 12) flushSpend();
      if (on.paid >= on.cost) { flushSpend(); W.id = null; finishPad(on); }
    }
    function flushSpend() { const W = padWork; if (W.amount > 0) emit('spend', { pad: W.id, amount: W.amount }); W.amount = 0; W.t = 0; }

    function finishPad(p) {
      S.pads.splice(S.pads.indexOf(p), 1); delete paidBy[p.id];
      const u = UNLOCK[p.id];
      if (S.goal && S.goal.id === 'pad_' + p.id) emit('goal', { id: S.goal.id, text: S.goal.text, coins: 0 });
      G.think = 0; if (p.kind === 'recall') { startShift(u); return; }
      G.pads++;
      applyUnlock(u, false);
      emit('built', { id: u.id, kind: u.kind, x: p.x, z: p.z });
      if (u.kind === 'zone') emit('zone', { zone: u.zone });
      if (u.kind === 'hire') emit('hire', { id: u.id, role: u.role, name: D.CREW[u.id].name, secs: shiftLen(), back: false });
      if (u.kind === 'beacon') emit('finale', {});
      unlockDirty = true;
    }
    function applyUnlock(u, quiet) {
      S.built[u.id] = true;
      if (u.kind === 'station') {
        const s = addStation(u.id, quiet);
        if (s.type === 'dock' && !quiet) s.stock = 4;
        if (s.type === 'display' && shelves.length === 1) timers.spawn = Math.min(timers.spawn, .3);
        if (u.id === 'dispLamp' && timers.ferryIn < 0) timers.ferryIn = T.ferry.first - T.ferry.move;
      } else if (u.kind === 'zone') {
        S.zones[u.zone] = true;
        // A local salvage crane comes with the deck, including in older shops.
        const dock = D.ZONES[u.zone].dock;
        S.built[dock] = true;
        addStation(dock, quiet).stock = 6;
      } else if (u.kind === 'hire') addCrew(u, quiet);
      else if (u.kind === 'tube') {
        const t = S.stations[u.till];
        if (t) { t.tube = true; if (t._pile.amount > 0) sweep(t._pile); }
      } else if (u.kind === 'beacon') S.lit = true;
      if (!quiet) rebuildFloor();
    }

    /* ------------------------------------------------------------ docks and benches */
    function runStations(dt) {
      for (let i = 0; i < list.length; i++) if (list[i]._soft > 0) list[i]._soft -= dt;
      for (let i = 0; i < docks.length; i++) {
        const s = docks[i];
        if (s.stock >= s.cap) { s._acc = 0; continue; }
        s._acc += ST[s.id].rate * (1 + boon('tide') + perk('tide')) * dt;
        while (s._acc >= 1 && s.stock < s.cap) { s._acc--; s.stock++; }
      }
      const pace = (1 + boon('solder')) * (S.boosts.bench > 0 ? 2 : 1);
      for (let i = 0; i < benches.length; i++) {
        const s = benches[i];
        s.busy = s.in > 0 && s.out < s.capOut;
        if (!s.busy) { if (s.in < 1) s.progress = 0; continue; }
        s.progress += pace * (s._help ? T.pim.help * (1 + perk('help')) : 1) / ITEMS[s.item].mend * dt;
        if (s.progress >= 1) {
          s.progress = s.in > 1 ? s.progress - 1 : 0; s.in--; s.out++;
          emit('mend', { station: s.id, kind: s.item, mint: false });
        }
      }
    }

    /* ------------------------------------------------------------ tills */
    function slotAt(q, i, c) {
      if (i < q.n) { c._qx = q.x + q.dx * i; c._qz = q.z + q.dz * i; return; }
      const k = i - q.n;                                                  // spill-over: a loose line bending along the promenade
      if (k < 2) { c._qx = q.x + (k ? -.18 : .15); c._qz = q.z + q.dz * i; return; }
      c._qx = q.x - .95 * (k - 1); c._qz = 7 + (k % 2 ? .22 : -.2);
    }
    function runTills(dt) {
      const P = S.player;
      for (let t = 0; t < tills.length; t++) {
        const s = tills[t], def = s._def, q = s.queue;
        let manned = hyp(P.x - def.serve.x, P.z - def.serve.z) < T.pim.serve;
        for (let i = 0; !manned && i < S.staff.length; i++) { const h = S.staff[i]; manned = h.role === 'tiller' && !h.off && h._till === s.id && hyp(h.x - def.serve.x, h.z - def.serve.z) < .95; }
        s.manned = manned;
        for (let i = 0; i < q.length; i++) {
          const c = guests.get(q[i]);
          if (!c) { q.splice(i--, 1); continue; }
          slotAt(def.queue, i, c);
          c._inline = hyp(c.x - c._qx, c.z - c._qz) < 1.5;
        }
        for (let i = 1; i < q.length; i++) {                                // whoever is really standing there goes first
          const a = guests.get(q[i - 1]), b = guests.get(q[i]);
          if (i === 1 && s.serving > 0) continue;
          if (b._inline && !a._inline) { q[i - 1] = b.id; q[i] = a.id; }
        }
        for (let i = 0; i < q.length; i++) { const c = guests.get(q[i]); slotAt(def.queue, i, c); c._qi = i; }
        const c = q.length ? guests.get(q[0]) : null;
        if (!c) { s.serving = 0; continue; }
        const ready = hyp(c.x - c._qx, c.z - c._qz) < .5 || (c._qi === 0 && c._near > 1.3);
        if (manned && ready) {
          c.state = 'pay';
          s.serving += dt * (1 + boon('quickTill')) / (T.till.base + T.till.each * c.carry.length);
          if (s.serving >= 1) { s.serving = 0; q.shift(); sell(s, c); }
        } else if (c.state === 'pay') c.state = 'queue';
      }
    }
    function sell(s, c) {
      let amount = 0; const items = c.carry.length;
      for (let i = 0; i < items; i++) amount += priceOf(c.carry[i]);
      if (S.boosts.pay > 0) amount *= 2;
      const m = feeling(c.joy), tip = m.id === 'glad' ? Math.max(1, Math.round(amount * T.joy.tip * (1 + perk('tips')))) : 0; amount += tip;
      earn(amount); S.served++; stats.sold += items; stats.tips += tip; unlockDirty = true;
      c.carry.length = 0; c.carry.push('bag');
      emit('sale', { till: s.id, amount, tip, items, x: s.x, z: s.z, ferry: c.ferry });
      const cash = s._def.cash;
      if (s.tube) { addMoney(amount); emit('cash', { amount, x: cash.x, z: cash.z, till: s.id }); }
      else pileUp(s, amount);
      if (c._trip0 === timers.ferryClock && c.ferry) { S.ferry.served++; timers.spent += amount; }
      verdict(c, true, tip); gainRep(m.rep); leave(c, s);
    }

    /* ------------------------------------------------------------ joy: how customers feel, and what that does for the shop */
    const feeling = joy => { let i = 0; while (joy < D.MOODS[i].from) i++; return D.MOODS[i]; };
    function setMood(c) { const m = feeling(c.joy).id; if (c.mood === m) return; c.mood = m; emit('mood', { id: c.id, mood: m, x: c.x, z: c.z }); }
    // Waiting or going without spoils somebody's mood. `what` remembers the reason: shelf, line or gone.
    function sour(c, by, what) {
      by *= c._easy ? T.joy.ease : c._rush;
      c.joy = Math.max(0, c.joy - by); c._lost[what] += by; if (what !== 'line') c._item = c._shelf.item;
      setMood(c);
    }
    // What a bird thinks of the shop, said once on the way out.
    function verdict(c, sold, tip) {
      const J = S.joy, L = c._lost; c._said = true; if (!sold) c.joy = Math.min(c.joy, .1); setMood(c);
      J.n++; J[c.mood]++; J.score += (c.joy * 100 - J.score) * Math.max(T.joy.keep, 1 / (J.n + 4));
      const why = !sold ? (L.line > L.shelf + L.gone ? 'left' : 'none') : c.mood === 'glad' ? (L.shelf + L.line + L.gone < .05 ? 'quick' : 'all') : L.gone > 0 ? 'gone' : L.line > L.shelf ? 'line' : 'shelf';
      const say = { id: c.id, species: c.species, acc: c.acc, tint: c.tint, mood: c.mood, why, item: c._item, t: S.time };
      J.last.unshift(say); if (J.last.length > 5) J.last.length = 5;
      emit('rate', { id: c.id, mood: c.mood, why, item: c._item, sold, tip, score: J.score, x: c.x, z: c.z });
    }

    function gainRep(n) {
      const R = S.rep; if (R.level >= D.REP.max) { R.xp = R.need; return; }
      R.xp += n;
      if (R.xp < R.need) return;
      R.xp -= R.need; R.level++; R.need = D.REP.need(R.level); if (R.level >= D.REP.max) R.xp = R.need;
      const coins = nice(Math.max(10 * R.level, rate() * 20));
      addMoney(coins); S.earned += coins;
      emit('level', { level: R.level, coins });
    }

    /* ------------------------------------------------------------ customers */
    function wishList() {
      let total = 0;
      for (let i = 0; i < shelves.length; i++) { const s = shelves[i]; s._w = (1 + .22 * D.PRODUCTS.indexOf(s.item)) * (s.stock > 0 ? 1 : .7) / (1 + .25 * waiting[s.item]); total += s._w; }
      const r = rnd(), n = timers.opened < 3 || r < T.guest.one ? 1 : r < T.guest.one + T.guest.two ? 2 : 3;   // the very first birds keep it simple
      const out = [];
      while (out.length < n) { let r = rnd() * total, s = shelves[0]; for (let i = 0; i < shelves.length; i++) { s = shelves[i]; if ((r -= s._w) <= 0) break; } out.push(s.item); }
      return out;
    }
    function newGuest(ferry) {
      if (!shelves.length || S.customers.length >= BIRD_CAP) return null;
      let look; do look = pick(LOOKS); while (look === lastLook);
      lastLook = look;
      const g = D.FERRY.gang;
      const c = mover({
        id: nextId++, x: ferry ? g.x + rr(-.45, .45) : D.SHORE.x, z: ferry ? g.z + 1.9 : clamp(D.SHORE.z + rr(.1, 1.2), 6.5, 9.2), heading: ferry ? Math.PI : Math.PI / 2, speed: 0,
        species: look, acc: pick(D.ACCS), tint: rnd() * 5 | 0, carry: [], want: null, count: 0, state: 'enter', joy: 1, mood: 'glad', ferry: !!ferry,
        _easy: !ferry && timers.opened < T.joy.gentle, _lost: { shelf: 0, line: 0, gone: 0 }, _item: null, _said: false,
        _pace: rr(.93, 1.09), _rush: rr(...T.joy.rush), _t: 0, _wait: 0, _wi: 0, _wants: wishList(), _spot: null, _shelf: null, _at: false, _till: null, _qx: 0, _qz: 0, _qi: 0, _qt: 0, _inline: false, _lane: 0, _out: 0, _bored: 0, _fussAt: 0, _born: S.time, _trip0: ferry ? timers.ferryClock : -1,
      });
      c._lane = c.z;
      const near = c.x, order = id => Math.abs(S.stations[SHELF[id]].x - near);
      c._wants.sort((a, b) => order(a) - order(b));
      S.customers.push(c); guests.set(c.id, c);
      if (ferry) { c._plank = true; c._gx = c.x; c._gz = g.z - rr(0, .4); } else visitShelf(c);
      return c;
    }

    const freeSpot = c => { if (c._spot) { c._spot.by = 0; c._spot = null; } };
    function visitShelf(c) {
      const s = S.stations[SHELF[c._wants[c._wi]]];
      c._shelf = s; c._at = false; c.want = null;
      freeSpot(c); claimSpot(c, s);
      const x = c._spot ? c._spot.x : s.x + rr(-1.7, 1.7), z = c._spot ? c._spot.z : s._z1 + rr(2.3, 3);
      if (c.z > D.PROM.z0 + .3 && Math.abs(x - c.x) > 6) goVia(c, x - Math.sign(x - c.x) * rr(1.6, 3), c._lane, x, z);  // stroll along the promenade, then turn in
      else goTo(c, x, z);
    }
    function claimSpot(c, s) {
      let best = null, bc = 1e9;
      for (let i = 0; i < s._spots.length; i++) {
        const p = s._spots[i]; if (p.by) continue;
        const cost = hyp(p.x - c.x, p.z - c.z) * .2 + p.row * 4 + rnd() * 1.5;
        if (cost < bc) { bc = cost; best = p; }
      }
      if (best) { best.by = c.id; c._spot = best; }
      return best;
    }
    function takeOne(c) {
      const s = c._shelf;
      s.stock--; c.carry.push(s.item); c.want = null; if (c.joy < 1) { c.joy = Math.min(1, c.joy + T.joy.treat); setMood(c); }
      emit('pickup', { who: 'customer', id: c.id, kind: s.item, station: s.id });
      nextWish(c, .7);
    }
    function nextWish(c, pause) {
      c._wi++; c.want = null;
      if (c._wi >= c._wants.length) { freeSpot(c); c._shelf = null; if (c.carry.length) joinQueue(c); else leave(c, null); return; }
      c.state = 'browse';
      if (S.stations[SHELF[c._wants[c._wi]]] === c._shelf) c._t = pause; else visitShelf(c);
    }
    function joinQueue(c) {
      let best = tills[0], bc = 1e9;
      for (let i = 0; i < tills.length; i++) {
        const s = tills[i], cost = s.queue.length * 1.3 / (1 + boon('quickTill')) + hyp(c.x - s.x, c.z - s.z) / T.guest.speed + (s.manned ? 0 : 7);
        if (cost < bc) { bc = cost; best = s; }
      }
      c._till = best; c._qt = 0; c._qi = best.queue.length; best.queue.push(c.id); c.state = 'queue'; c._bored = 0; c._fussAt = rr(...T.fuss.queue);
      slotAt(best._def.queue, c._qi, c); goTo(c, c._qx, c._qz);
    }
    function dropOut(c) {
      const s = c._till, i = s ? s.queue.indexOf(c.id) : -1;
      if (i >= 0) { s.queue.splice(i, 1); if (i === 0) s.serving = 0; }
      for (let k = 0; k < c.carry.length; k++) { const d = S.stations[SHELF[c.carry[k]]]; if (d && d.stock < d.cap) d.stock++; }   // goods go back on the shelf
      c.carry.length = 0; leave(c, s);
    }
    function leave(c, fromTill) {
      if (!c._said) verdict(c, false, 0);
      freeSpot(c); c.state = 'leave'; c.want = null; c._till = null; c._shelf = null;
      const g = D.FERRY.gang, boat = c.ferry && c._trip0 === timers.ferryClock && S.ferry.phase === 'docked';
      c._out = boat ? 1 : 0;
      const tx = boat ? g.x + rr(-.4, .4) : D.SHORE.x - 1, tz = boat ? g.z - .05 : rr(6.6, 7.5);
      if (fromTill && c._qi <= 1) {                                          // step out of the line first, on the side they are heading for
        const side = tx < c.x ? -1 : 1, q = fromTill._def.queue;
        if (boat) goVia(c, q.x + side * 1.1, q.z + .25, q.x + side * 1.5, 5.2, tx, tz);
        else goVia(c, q.x + side * 1.1, q.z + .25, q.x + side * 1.5, 5.2, q.x - 2.5, tz, tx, tz);
      } else if (boat) goTo(c, tx, tz);
      else goVia(c, Math.max(tx, c.x - 2), tz, tx, tz);
    }
    function gone(c) { freeSpot(c); guests.delete(c.id); c._dead = true; }
    // A bird kept waiting says so, now and then. The view gives it a voice and a speech bubble.
    function grumble(c, dt, where) {
      if ((c._bored += dt) < c._fussAt) return;
      if (timers.fuss > 0) { c._fussAt = c._bored + rr(1, 3); return; }
      c._fussAt = c._bored + rr(...T.fuss.again); timers.fuss = rr(...T.fuss.gap); emit('hurry', { id: c.id, x: c.x, z: c.z, where, item: c.want });
    }

    function runGuests(dt) {
      const top = T.guest.speed * gust(), calm = 1 + boon('lemonade') + perk('patience');   // patience: every second of waiting feels this much shorter
      for (const k of D.PRODUCTS) waiting[k] = 0;
      let dead = 0;
      for (let i = 0; i < S.customers.length; i++) {
        const c = S.customers[i], sp = top * c._pace;
        if (c._plank) { plank(c, dt, sp); if (c._dead) dead++; continue; }
        if (c.state === 'enter' || c.state === 'browse' || c.state === 'wait') {
          steer(c, dt, sp);
          if (!c._at) { if (there(c)) { c._at = true; c._t = rr(.5, 1.1); c._wait = T.guest.patience / c._rush; if (c.state === 'enter') c.state = 'browse'; } continue; }
          const s = c._shelf;
          if (c.speed < .25) face(c, clamp(c.x, s._x0 + .4, s._x1 - .4), s.z, dt);
          if (!c._spot && claimSpot(c, s)) { c._at = false; goTo(c, c._spot.x, c._spot.z); continue; }
          if (c._t > 0) { c._t -= dt; continue; }
          if (s.stock > 0 && c._spot) { c._wait = T.guest.patience / c._rush; takeOne(c); continue; }
          if (c.state !== 'wait') { c.state = 'wait'; c._bored = 0; c._fussAt = rr(...T.fuss.shelf); }
          if (c.want !== s.item) { c.want = s.item; c.count = 1; for (let k = c._wi + 1; k < c._wants.length && c._wants[k] === s.item; k++) c.count++; }
          waiting[s.item]++; grumble(c, dt, 'shelf'); sour(c, dt / (T.joy.shelf * calm), 'shelf');
          if ((c._wait -= dt / calm * (c._easy ? T.joy.ease : 1)) <= 0) { sour(c, T.joy.gone, 'gone'); c._wait = T.guest.patience / c._rush; nextWish(c, .5); }
        } else if (c.state === 'queue' || c.state === 'pay') {
          goTo(c, c._qx, c._qz); steer(c, dt, sp);
          if (c.speed < .25) turn(c, Math.PI, dt, 8);
          if (c.state === 'queue' && (c._qt += dt) > T.joy.free) { sour(c, dt / (T.joy.line * calm), 'line'); if (c._lost.line >= .9) dropOut(c); else if (c._inline) grumble(c, dt, 'till'); }
        } else {
          steer(c, dt, sp * 1.08);
          if (c._out) { if (there(c, .3)) { if (S.ferry.phase === 'docked') { c._plank = true; c._gz = D.FERRY.gang.z + 1.9; c._gx = clamp(c.x, D.FERRY.gang.x - .4, D.FERRY.gang.x + .4); } else { c._out = 0; const z = rr(6.6, 7.5); goTo(c, D.SHORE.x - 1, z); } } }
          else if (c.x < D.SHORE.x + .3) { gone(c); dead++; }
        }
      }
      if (dead) { let n = 0; for (let i = 0; i < S.customers.length; i++) { const c = S.customers[i]; if (!c._dead) S.customers[n++] = c; } S.customers.length = n; }
    }
    // Along the ferry's gangway, one way or the other.
    function plank(c, dt, sp) {
      const d = c._gz - c.z, v = Math.min(sp * .85, Math.abs(d) * 6 + .3) * Math.sign(d);
      c.z += v * dt; c.x += (c._gx - c.x) * (1 - Math.exp(-9 * dt)); c._vx = 0; c._vz = v; c.speed = .8; turn(c, d < 0 ? Math.PI : 0, dt, 10);
      if (Math.abs(d) > .08) return;
      if (c.state === 'leave') { gone(c); return; }
      c._plank = false; c._lane = c.z; visitShelf(c);
    }

    /* ------------------------------------------------------------ who turns up */
    // 0 by day, 1 in the middle of the night
    const dark = () => { const p = S.dayPhase; return clamp(Math.min((p - .7) / .05, (.97 - p) / .05), 0, 1); };
    function visitRate() {
      if (!shelves.length) return 0;
      let q = 0, w = 0;
      for (let i = 0; i < tills.length; i++) q += tills[i].queue.length;
      for (let i = 0; i < shelves.length; i++) w += waiting[shelves[i].item];
      const base = T.visits[Math.min(shelves.length, T.visits.length - 1)] * (1 + .02 * (S.rep.level - 1)) * (1 + boon('paint')) * (S.lit ? 1.1 : 1) * (1 + (T.night - 1) * dark());
      const word = S.joy.n > 8 ? Math.min(1, .6 + S.joy.score / 125) : 1;       // below 50 out of 100, word gets around and fewer birds come
      return base * word / 60 / (1 + Math.max(0, q - 5 * tills.length) * .15 + Math.max(0, w - 3 - shelves.length) * .1);   // a swamped shop draws fewer birds
    }
    function runArrivals(dt) {
      const F = S.ferry, r = visitRate();
      if (r > 0) {
        timers.spawn -= dt * r;
        if (timers.spawn <= 0) {
          const near = F.phase === 'docked' || F.phase === 'arriving' || F.eta < 12;
          let walk = 0; for (let i = 0; i < S.customers.length; i++) if (S.customers[i]._trip0 !== timers.ferryClock) walk++;
          if (walk < (near ? T.walkInsFerry : T.walkIns) && S.customers.length < BIRD_CAP) {
            newGuest(false); timers.opened++;
            timers.spawn = timers.opened < 3 ? .6 : rr(.6, 1.4);
          } else timers.spawn = .1;
        }
      }
    }

    const boatload = () => Math.min(T.ferry.most, T.ferry.load + S.rep.level);
    function runFerry(dt) {
      const F = S.ferry, V = T.ferry;
      if (timers.ferryIn < 0 && F.phase === 'away') return;
      if (F.phase === 'away') {
        timers.ferryIn -= dt; F.eta = Math.max(0, timers.ferryIn) + V.move;
        if (timers.ferryIn > 0) return;
        F.phase = 'arriving'; F.t = 0; F.total = boatload(); F.served = 0; timers.spent = 0; timers.ferryClock++;
        emit('ferry', { phase: 'arriving', total: F.total });
      } else if (F.phase === 'arriving') {
        F.t = Math.min(1, F.t + dt / V.move); F.eta = (1 - F.t) * V.move;
        if (F.t < 1) return;
        F.phase = 'docked'; F.eta = 0; F.left = V.stay; timers.toLand = F.total; timers.land = .5; timers.over = 0;
        emit('ferry', { phase: 'docked', total: F.total });
      } else if (F.phase === 'docked') {
        F.left = Math.max(0, F.left - dt);
        if (timers.toLand > 0 && (timers.land -= dt) <= 0 && F.left > 8) {
          if (newGuest(true)) { timers.toLand--; timers.land = rr(...V.land); } else timers.land = .4;
        }
        let ashore = 0, busy = 0;
        for (let i = 0; i < S.customers.length; i++) { const c = S.customers[i]; if (c._trip0 !== timers.ferryClock) continue; ashore++; if (c.state === 'queue' || c.state === 'pay' || (c.state === 'leave' && c._out)) busy++; }
        if (!ashore && !timers.toLand && F.left > 2.5) F.left = 2.5;            // everybody is back on board
        if (F.left > 0) return;
        timers.over += dt;
        if (busy && timers.over < V.extra) return;                               // hold on for those already in line
        if (F.total > 0 && F.served >= F.total * V.share) {
          const coins = Math.max(20, Math.round(timers.spent / 3)); addMoney(coins); S.earned += coins; stats.ferries++;
          emit('ferry', { phase: 'bonus', coins, served: F.served, total: F.total });
        }
        F.phase = 'leaving'; F.t = 0; F.left = 0; timers.toLand = 0;
        for (let i = 0; i < S.customers.length; i++) { const c = S.customers[i]; if (c._plank) c._gz = c.state === 'leave' ? c._gz : D.FERRY.gang.z - .1; }
        emit('ferry', { phase: 'leaving', served: F.served, total: F.total });
      } else {
        F.t = Math.min(1, F.t + dt / V.move);
        if (F.t < 1) return;
        F.phase = 'away'; F.t = 0;
        timers.ferryIn = Math.max(20, rr(V.gapMin, V.gapMax) * (S.lit ? .85 : 1) - (V.stay + 3 * V.move)); F.eta = timers.ferryIn + V.move;
        emit('ferry', { phase: 'away', eta: F.eta });
      }
    }

    /* ------------------------------------------------------------ bottles and boosts */
    function runBottle(dt) {
      if (S.bottle && (S.bottle.ttl -= dt) <= 0) S.bottle = null;
      if ((timers.bottle -= dt) > 0) return;
      timers.bottle = rr(T.bottle.min, T.bottle.max);
      if (S.bottle || !shelves.length) return;
      const P = S.player;
      for (let i = 0; i < 24; i++) {
        let x, z; const e = rnd();
        if (e < .72) { x = clamp(P.x + rr(-9, 9), T.pim.west + 1, X1 - .8); z = rr(8.7, 9.15); }                   // along the promenade's sea edge
        else if (e < .86) { x = X1 - .6; z = rr(-3.5, 5); }                                                      // east edge
        else { x = clamp(P.x + rr(-8, 8), D.ZONES.A.x0 + .7, X1 - .7); z = GZ + .65; }                            // north edge, between benches
        if (hyp(x - P.x, z - P.z) < 2.2 || !roomy(x, z, .42, T.pim.west) || !open[nearestCell(x, z)] || hyp(cellX(nearestCell(x, z) % NX) - x, cellZ(nearestCell(x, z) / NX | 0) - z) > .5) continue;
        // drawn from a shuffled bag, so luck evens out: every kind turns up once in four bottles, never twice running
        if (!timers.bag || !timers.bag.length) { timers.bag = []; const all = ['pay', 'feet', 'bench', 'coins']; while (all.length) timers.bag.push(all.splice(rnd() * all.length | 0, 1)[0]); if (timers.bag[3] === timers.lastBottle) timers.bag.unshift(timers.bag.pop()); }
        timers.lastBottle = timers.bag.pop();
        S.bottle = { x, z, kind: timers.lastBottle, ttl: T.bottle.ttl };
        emit('bottle', { phase: 'spawn', kind: S.bottle.kind, coins: 0 });
        return;
      }
      timers.bottle = 3;
    }
    function openBottle(b) {
      S.bottle = null;
      let coins = 0;
      if (b.kind === 'coins') { coins = nice(Math.max(15, rate() * T.bottle.worth)); addMoney(coins); S.earned += coins; }
      emit('bottle', { phase: 'take', kind: b.kind, coins });
      if (b.kind !== 'coins') { S.boosts[b.kind] = D.BOOSTS[b.kind].secs + perk('boost'); emit('boost', { kind: b.kind, on: true }); }
    }
    function runBoosts(dt) {
      for (const k in S.boosts) if (S.boosts[k] > 0 && (S.boosts[k] -= dt) <= 0) { S.boosts[k] = 0; emit('boost', { kind: k, on: false }); }
    }

    /* ------------------------------------------------------------ crew */
    const HOMES = { hand1: { x: -2.6, z: -2.7 }, hand2: { x: 13.8, z: -2.7 }, hand3: { x: 29.9, z: -2.7 }, hand4: { x: 35, z: -2.2 } };
    const LEAN = [-.62, .62, -.2, .25];
    function addCrew(u, quiet) {
      const who = D.CREW[u.id], till = u.till ? ST[u.till] : null, hands = u.role === 'hand' ? UN.filter(v => v.role === 'hand').indexOf(u) : 0;
      const at = quiet ? (till ? till.serve : HOMES[u.id] || u.at) : u.at;
      const h = mover({ id: u.id, role: u.role, name: who.name, species: who.species, acc: who.acc, x: at.x, z: at.z, heading: 0, speed: 0, carry: [],
        left: shiftLen(), off: false,                                       // seconds of the shift still to go; off: on the way home
        _till: u.till || null, _home: HOMES[u.id] || u.at, _lean: LEAN[hands % LEAN.length], _mode: 'idle', _job: null, _t: .3, _idle: 0, _hold: 0, _dry: 0, _wx: 0, _wz: 0 });
      S.staff.push(h);
      return h;
    }
    const shiftLen = () => T.shift.secs + boon('crewShift'), wage = u => nice(u.cost * T.shift.wage), callBack = u => 'Call ' + D.CREW[u.id].name + ' back';
    const onShift = id => { for (let i = 0; i < S.staff.length; i++) if (S.staff[i].id === id && !S.staff[i].off) return S.staff[i]; return null; };
    const works = role => S.staff.some(h => h.role === role && !h.off);
    // One more shift: for somebody at work it is added on, somebody on the way home turns round, anybody else comes back to the pad.
    function startShift(u) {
      let h = S.staff.find(h => h.id === u.id); const on = !!h && !h.off;
      if (!h) h = addCrew(u, false); else if (on) h.left += shiftLen(); else { h.off = false; h.left = shiftLen(); h._mode = 'idle'; h._job = null; h._t = 0; }
      h._soon = false; unlockDirty = true;
      emit('hire', { id: u.id, role: u.role, name: h.name, secs: shiftLen(), back: true, more: on });
    }
    function shiftInfo(id) {
      const u = UNLOCK[id]; if (!u || u.kind !== 'hire' || !S.built[id]) return null;
      const h = onShift(id), len = shiftLen(), cost = Math.max(0, wage(u) - (h ? 0 : paidBy[id] || 0)), full = !!h && h.left > len * (T.shift.most - 1) + .5;
      return { id, name: D.CREW[id].name, role: u.role, on: !!h, left: h ? h.left : 0, len, most: len * T.shift.most, cost, full, affordable: !full && S.money >= cost };
    }
    function buyShift(id) {
      const i = shiftInfo(id); if (!i || !i.affordable) return false;
      S.money -= i.cost; delete paidBy[id]; const k = S.pads.findIndex(p => p.id === id); if (k >= 0) S.pads.splice(k, 1);
      startShift(UNLOCK[id]); return true;
    }
    // The shift is over: put down what you are holding, then home along the promenade.
    function knockOff(h) {
      if (h.role === 'tiller' ? S.stations[h._till].serving > 0 : h.carry.length > 0) return;
      h.off = true; h._job = null; h._mode = 'off'; unlockDirty = true;
      const z = rr(6.7, 7.5); goVia(h, Math.max(D.SHORE.x - 1, h.x - 2), z, D.SHORE.x - 1, z);
      emit('shift', { id: h.id, name: h.name, role: h.role, phase: 'over', x: h.x, z: h.z });
    }
    const roomIn = (s, kind) => s.type === 'bench' ? (kind === 'salvage' ? s.capIn - s.in : 0) : s.type === 'display' ? (kind === s.item ? s.cap - s.stock : 0) : s.type === 'bin' ? 99 : 0;
    const readyAt = s => s.type === 'dock' ? s.stock : s.type === 'bench' ? s.out : 0;

    function dockSide(s, gap) {
      const zone = D.ZONES[ST[s.id].zone];
      return s.x < (zone.x0 + zone.x1) / 2 ? s._x1 + gap : s._x0 - gap;
    }
    function workSpot(h, s) {
      if (s.type === 'dock' || s.type === 'bin') {
        h._wx = dockSide(s, .44); h._wz = s.z + h._lean * (s.type === 'dock' ? 1.7 : .6);
      } else if (s.type === 'bench') { h._wx = s.x + h._lean; h._wz = s._z1 + .44; }
      else { h._wx = s.x + h._lean * .55; h._wz = s._z0 - .46; }
    }
    function sendTo(h, s, mode) { h._mode = mode; h._at = s; h._t = 0; h._dry = 0; workSpot(h, s); goTo(h, h._wx, h._wz); }
    const onSite = (h, s) => footDist(h, s) <= T.crew.reach && hyp(h.x - h._wx, h.z - h._wz) < .8;

    // What the other hands have already promised to take or bring, and the goods Pim is carrying over.
    function tally() {
      for (let i = 0; i < list.length; i++) { list[i]._rin = 0; list[i]._rout = 0; }
      const pc = S.player.carry;
      for (let i = 0; i < pc.length; i++) if (pc[i] !== 'salvage') { const d = S.stations[SHELF[pc[i]]]; if (d) d._rin++; }
      for (let i = 0; i < S.staff.length; i++) {
        const h = S.staff[i], j = h._job; if (!j) continue;
        if (h._mode === 'fetch' || h._mode === 'load') { j.from._rout += Math.max(0, j.n - h.carry.length); j.to._rin += j.n; }
        else j.to._rin += h.carry.length;
      }
    }
    // Pick the errand that does the most good per second of walking and lifting.
    function planJob(h) {
      tally();
      const cap = crewCap(), pace = T.crew.speed * (1 + boon('crewBoots') + perk('crew')); let best = 0, job = null;
      for (let p = 0; p < D.PRODUCTS.length; p++) {
        const k = D.PRODUCTS[p], b = S.stations[BENCH[k]], d = S.stations[SHELF[k]]; if (!b) continue;
        const w = Math.min(4, waiting[k]), worth = 1 + p * .3;
        if (d) {
          const room = d.cap - d.stock - d._rin, n = Math.min(cap, room, b.out - b._rout), bare = 1 - (d.stock + d._rin) / d.cap;
          if (n >= 1 && (w > 0 || bare > .5 || n >= Math.min(cap, room, 3) || h._idle > 2.5)) {
            const v = n * worth * (.3 + bare * 1.3 + w * .45) / (1 + (hyp(h.x - b.x, h.z - b.z) + 5.5) / pace + n * .28);
            if (v > best) { best = v; job = job || {}; job.kind = k; job.from = b; job.to = d; job.n = n; }
          }
        }
        const need = b.capIn - b.in - b._rin; if (need < 1) continue;
        const behind = 1 - (b.out + (d ? d.stock : 0)) / (b.capOut + (d ? d.cap : 0)), dry = 1 - (b.in + b._rin) / b.capIn;
        for (let i = 0; i < docks.length; i++) {
          const o = docks[i], n = Math.min(cap, need, o.stock - o._rout); if (n < 1) continue;
          if (n < Math.min(3, need) && h._idle < 1.5) continue;                 // let the tide bring a decent armful first
          const v = n * worth * (.1 + dry * .75 + behind * .7 + w * .15) * (b.out >= b.capOut ? .25 : 1) / (1 + (hyp(h.x - o.x, h.z - o.z) + hyp(o.x - b.x, o.z - b.z)) / pace + n * .28);
          if (v > best) { best = v; job = job || {}; job.kind = 'salvage'; job.from = o; job.to = b; job.n = n; }
        }
      }
      if (!job) return false;
      h._job = job; h._idle = 0; sendTo(h, job.from, 'fetch');
      return true;
    }
    // Somewhere else that wants what this hand is holding.
    function rehome(h) {
      const kind = h.carry[h.carry.length - 1]; let best = null, bv = -1e9;
      tally();
      if (kind === 'salvage') {
        for (let i = 0; i < benches.length; i++) {
          const b = benches[i], own = h._job && h._job.to === b ? h.carry.length : 0, room = b.capIn - b.in - Math.max(0, b._rin - own); if (room < 1) continue;
          const v = Math.min(room, h.carry.length) * 1.2 + (1 - b.in / b.capIn) * 3 - hyp(h.x - b.x, h.z - b.z) * .15;
          if (v > bv) { bv = v; best = b; }
        }
      } else { const d = S.stations[SHELF[kind]]; if (d && d.stock < d.cap) best = d; }
      if (!best) return false;
      h._job = { kind, from: best, to: best, n: h.carry.length }; sendTo(h, best, 'deliver');
      return true;
    }

    function runHand(h, dt) {
      const top = T.crew.speed * (1 + boon('crewBoots') + perk('crew')) * gust(), j = h._job;
      steer(h, dt, top); h._t -= dt;
      switch (h._mode) {
        case 'idle':
          h._idle += dt;
          if (h._still) turn(h, 0, dt, 5);
          if (h._t > 0) break;
          h._t = rr(.22, .4);
          if (h.carry.length) { if (!rehome(h)) { h._mode = 'hold'; h._hold = 0; } break; }
          if (h.left <= 0) break;                                              // no new errands after hours
          if (planJob(h)) break;
          goTo(h, h._home.x, h._home.z);
          break;
        case 'fetch':
          if (onSite(h, j.from)) { h._mode = 'load'; h._t = .08; h._dry = 0; }
          else if (h._t <= 0) { h._t = .4; if (readyAt(j.from) < 1 && j.from.type !== 'dock') { h._job = null; h._mode = 'idle'; h._t = 0; } }
          break;
        case 'load': {
          if (h._still) face(h, j.from.x, clamp(h.z, j.from._z0, j.from._z1), dt);
          h._dry += dt;
          if (h.carry.length >= j.n || h._dry > (h.carry.length ? .9 : 2.6)) {
            if (h.carry.length) sendTo(h, j.to, 'deliver'); else { h._job = null; h._mode = 'idle'; h._t = 0; }
            break;
          }
          if (h._t > 0 || readyAt(j.from) < 1) break;
          h._t = T.crew.every; h._dry = 0;
          if (j.from.type === 'dock') j.from.stock--; else j.from.out--;
          h.carry.push(j.kind); emit('pickup', { who: 'crew', id: h.id, kind: j.kind, station: j.from.id });
          break;
        }
        case 'deliver':
          if (onSite(h, j.to)) { h._mode = 'unload'; h._t = .08; h._hold = 0; }
          break;
        case 'unload': case 'hold': {
          if (!h.carry.length) { h._job = null; h._mode = 'idle'; h._t = 0; h._idle = 0; break; }
          const kind = h.carry[h.carry.length - 1];
          if (h._mode === 'hold' && !j) { if (h._t <= 0) { h._t = .4; if (rehome(h)) break; } if ((h._hold += dt) > T.crew.giveUp) { h._job = { kind, from: bin, to: bin, n: h.carry.length }; sendTo(h, bin, 'deliver'); } break; }
          if (h._still) face(h, clamp(h.x, j.to._x0, j.to._x1), j.to.z, dt);
          if (h._t > 0) break;
          if (roomIn(j.to, kind) > 0) {
            h._t = T.crew.every; h._hold = 0; h._mode = 'unload'; h.carry.pop();
            if (j.to.type === 'bench') j.to.in++; else if (j.to.type === 'display') { j.to.stock++; stats.shelved = (stats.shelved || 0) + 1; } else stats.binned++;
            emit('drop', { who: 'crew', id: h.id, kind, station: j.to.id });
            break;
          }
          if (h._mode === 'unload' && kind === 'salvage' && rehome(h)) break;
          h._mode = 'hold'; h._t = .25; h._hold += .25;                        // nowhere to put it: wait here a little, then bin it
          if (h._hold > 3 && kind === 'salvage' && rehome(h)) break;
          if (h._hold > T.crew.giveUp && j.to !== bin) { h._job = { kind, from: bin, to: bin, n: h.carry.length }; sendTo(h, bin, 'deliver'); }
          break;
        }
      }
    }
    function runCrew(dt) {
      let home = 0;
      for (let i = 0; i < S.staff.length; i++) {
        const h = S.staff[i];
        if (h.off) { steer(h, dt, T.crew.speed * gust()); if (there(h, .4) || h.x < D.SHORE.x + .3) { h._dead = true; home++; } continue; }
        h.left = Math.max(0, h.left - dt);
        if (h.left <= T.shift.soon && !h._soon) { h._soon = true; if (h.left > 0) emit('shift', { id: h.id, name: h.name, role: h.role, phase: 'soon', left: h.left, x: h.x, z: h.z }); }
        if (h.left <= 0) { knockOff(h); if (h.off) continue; }
        if (h.role === 'hand') { runHand(h, dt); continue; }
        const p = ST[h._till].serve;
        goTo(h, p.x, p.z); steer(h, dt, T.crew.speed * gust());
        if (h._still) turn(h, 0, dt, 9);
      }
      if (home) S.staff = S.staff.filter(h => !h._dead);
    }

    /* ------------------------------------------------------------ goals */
    const lower = n => n.charAt(0).toLowerCase() + n.slice(1);
    function padText(u, ready) {
      if (u.kind === 'hire' && S.built[u.id]) return callBack(u);
      if (u.kind === 'hire') return ready ? u.name : 'Save up to ' + lower(u.name);
      if (u.kind === 'zone') { const n = u.name.replace(/^The /, 'the '); return ready ? 'Open ' + n : 'Save up to open ' + n; }
      if (u.kind === 'beacon') return ready ? u.name : 'Save up to ' + lower(u.name);
      return (ready ? (u.kind === 'tube' ? 'Fit the ' : 'Build the ') : 'Save up for the ') + lower(u.name);
    }
    // Where Pim would stand to use a station.
    const standAt = { x: 0, z: 0 };
    function standBy(s) {
      if (s.type === 'till') { standAt.x = s._def.serve.x; standAt.z = s._def.serve.z; }
      else if (s.type === 'dock' || s.type === 'bin') { standAt.x = dockSide(s, .5); standAt.z = s.z; }
      else if (s.type === 'bench') { standAt.x = s.x; standAt.z = s._z1 + .5; }
      else { standAt.x = s.x; standAt.z = s._z0 - .5; }
      return standAt;
    }
    // The most useful thing to do right now while saving up.
    function advise() {
      const P = S.player, A = G.spot; let bx = P.x, bz = P.z, bv = 0, key = '';
      const offer = (v, k, x, z) => { v -= hyp(P.x - x, P.z - z) * .06; if (k === A.key) v += 1.2; if (v > bv) { bv = v; key = k; bx = x; bz = z; } };
      for (const c of S.cash) offer(1.5 + Math.min(3.5, c.amount / Math.max(6, rate() * 6)), 'cash' + c.id, c.x, c.z);
      for (const t of tills) if (t.queue.length && !S.staff.some(h => h._till === t.id && !h.off)) offer(2.4 + Math.min(2.4, t.queue.length * .6), 'till' + t.id, t._def.serve.x, t._def.serve.z);
      const salvage = topMost(P.carry, 'salvage') >= 0;
      for (const s of shelves) if (s.stock < s.cap && topMost(P.carry, s.item) >= 0) { const p = standBy(s); offer(4 + (1 - s.stock / s.cap), s.id, p.x, p.z); }
      for (const b of benches) {
        const d = S.stations[SHELF[b.item]], p = standBy(b), bare = d ? 1 - d.stock / d.cap : 0;
        if (salvage && b.in < b.capIn) offer(3 + (1 - b.in / b.capIn), b.id, p.x, p.z);
        else if (d && b.out > 0 && P.carry.length < P.cap) offer(1.2 + Math.min(1, b.out / 3) + bare * 1.4, b.id, p.x, p.z);
        else if (b.busy) offer(.7, b.id, p.x, p.z);
      }
      if (P.carry.length < P.cap) for (const o of docks) if (o.stock > 1) { const p = standBy(o); let need = 0; for (const b of benches) need = Math.max(need, 1 - b.in / b.capIn); offer(.8 + need * 1.6, o.id, p.x, p.z); }
      A.x = bx; A.z = bz; A.key = key;
    }
    const milestones = ['serve', 'outfit', 'upgrade', 'glad', 'stock', 'ferry'], soon = () => S.money + rate() * 90 + 30;
    function startMilestone() {
      for (let t = 0; t < milestones.length; t++) {
        const kind = milestones[G.n % milestones.length], round = G.n / milestones.length | 0; G.n++;
        if (kind === 'upgrade' && !Object.keys(D.UPGRADES).some(id => { const u = upgradeInfo(id); return u.open && u.level < u.max && u.cost <= soon(); })) continue;
        if (kind === 'outfit' && !D.OUTFITS.some(o => { const i = outfitInfo(o.id); return i.open && !i.owned && i.cost <= soon(); })) continue;
        if (kind === 'ferry' && (!S.built.dispLamp || S.ferry.phase === 'docked')) continue;
        const target = kind === 'serve' ? Math.min(100, 15 + round * 10) : kind === 'stock' ? Math.min(150, 25 + round * 15) : kind === 'glad' ? Math.min(50, 10 + round * 5) : 1;
        G.ms = { kind, target, base: msCount(kind) }; return;
      }
    }
    const msCount = kind => kind === 'serve' ? S.served : kind === 'upgrade' ? stats.upgrades : kind === 'outfit' ? stats.outfits : kind === 'glad' ? S.joy.glad : kind === 'stock' ? (stats.shelved || 0) : stats.ferries;
    const msText = m => m.kind === 'serve' ? 'Serve ' + m.target + ' birds' : m.kind === 'stock' ? 'Put ' + m.target + ' goods on the shelves' : m.kind === 'upgrade' ? 'Buy an upgrade' : m.kind === 'outfit' ? 'Buy Pim a new outfit' : m.kind === 'glad' ? 'Send ' + m.target + ' birds home smiling' : 'Look after a whole ferry load';

    function setGoal(id, text, have, target, x, z) {
      let g = S.goal;
      if (!g || g.id !== id || g.text !== text) g = S.goal = { id, text, have, target, x, z };
      g.have = Math.min(have, target); g.target = target; g.x = x; g.z = z;
    }
    function scripted(g) {
      const done = g.type === 'build' ? (S.built[g.what] ? 1 : 0) : g.type === 'pickup' ? stats.picked : g.type === 'drop' ? stats.benched : g.type === 'stock' ? stats.stocked : g.type === 'serve' ? S.served : g.type === 'cash' ? stats.cashed : g.target;
      return done;
    }
    function runGoals(dt) {
      if ((G.think -= dt) > 0) return;
      G.think = .1; G.rest += .1;
      const L = D.GOALS;
      while (G.i < L.length && scripted(L[G.i]) >= L[G.i].target) {
        const g = L[G.i++];
        if (S.goal && S.goal.id === g.id) { emit('goal', { id: g.id, text: g.text, coins: 0 }); }
      }
      if (G.i < L.length) {
        const g = L[G.i], u = UNLOCK[g.at], s = S.stations[g.at];
        let x, z;
        if (g.type === 'cash') { const c = s._pile; x = c.x; z = c.z; }
        else if (s) { const p = standBy(s); x = p.x; z = p.z; } else { const p = padAt(u); x = p.x; z = p.z; }
        setGoal(g.id, g.text, scripted(g), g.target, x, z);
        G.rest = 0; return;
      }
      // `cheap` is the next thing to save up for; `call` is somebody who has just gone home and can be paid to come back
      let cheap = null, call = null;
      for (const p of S.pads) if (p.kind !== 'recall') { if (!cheap || p.cost - p.paid < cheap.cost - cheap.paid) cheap = p; } else if (S.time - p.since < T.shift.nag && S.money >= p.cost - p.paid && (!call || p.since < call.since)) call = p;
      if (G.ms) {
        const m = G.ms;
        if (msCount(m.kind) - m.base >= m.target || (m.kind === 'ferry' && S.ferry.phase === 'docked' && S.ferry.served >= Math.ceil(S.ferry.total * T.ferry.share))) {
          const coins = nice(Math.max(15, rate() * 18)); addMoney(coins); S.earned += coins;
          emit('goal', { id: 'ms_' + m.kind, text: msText(m), coins });
          G.ms = null; G.pads = 0; G.rest = 0;
        }
      } else if (G.pads >= 2 || G.rest > 75 || !cheap) startMilestone();
      if (call) { setGoal('pad_' + call.id, call.name, call.cost, call.cost, call.x, call.z); return; }
      if (cheap && S.money >= cheap.cost - cheap.paid) { setGoal('pad_' + cheap.id, padText(UNLOCK[cheap.id], true), cheap.cost, cheap.cost, cheap.x, cheap.z); return; }
      advise();
      const A = G.spot;
      if (G.ms) {
        const m = G.ms, F = S.ferry;
        if (m.kind === 'ferry') setGoal('ms_ferry', msText(m), F.phase === 'docked' ? F.served : 0, Math.ceil((F.phase === 'docked' || F.phase === 'arriving' ? F.total : boatload()) * T.ferry.share), A.x, A.z);
        else setGoal('ms_' + m.kind, msText(m), msCount(m.kind) - m.base, m.target, A.x, A.z);
      } else if (cheap) setGoal('pad_' + cheap.id, padText(UNLOCK[cheap.id], false), S.money + cheap.paid, cheap.cost, A.x, A.z);
      else S.goal = null;
    }

    /* ------------------------------------------------------------ income, upgrades, offline */
    function rate() { let t = 0; for (let i = 0; i < 12; i++) t += income.slots[i]; return t / clamp(income.age, 20, 60); }    // coins a second over the last minute
    function runIncome(dt) {
      income.age += dt; income.t += dt;
      if (income.t < 5) return;
      income.t -= 5; income.i = (income.i + 1) % 12; income.slots[income.i] = 0;
      if (works('hand') && works('tiller')) { const r = rate(); income.crew = income.crew ? income.crew + (r - income.crew) * .06 : r; }
    }
    const plus = v => '+' + Math.round(v * 100) + '%';
    function effect(id, l) {
      const v = D.UPGRADES[id].step * l;
      return id === 'pack' ? (T.pim.cap + v) + ' items' : id === 'crewPack' ? (T.crew.cap + v) + ' items' : id === 'shelf' ? (ST.dispRadio.cap + v) + ' a shelf' : id === 'crewShift' ? Math.round((T.shift.secs + v) / 60) + ' minutes' : plus(v);
    }
    function upgradeInfo(id) {
      const u = own(D.UPGRADES, id) ? D.UPGRADES[id] : null;
      if (!u) return { level: 0, max: 0, cost: 0, open: false, affordable: false, now: '', next: '' };
      const level = S.up[id], top = level >= u.max, cost = top ? 0 : nice(u.base * Math.pow(u.mult, level)), isOpen = !u.needs || !!S.built[u.needs];
      return { level, max: u.max, cost, open: isOpen, affordable: isOpen && !top && S.money >= cost, now: effect(id, level), next: top ? '' : effect(id, level + 1) };
    }
    function buyUpgrade(id) {
      const u = upgradeInfo(id); if (!u.affordable) return false;
      S.money -= u.cost; S.up[id]++; stats.upgrades++;
      if (id === 'shelf') for (const s of shelves) s.cap = ST[s.id].cap + boon('shelf');
      if (id === 'crewShift') for (const h of S.staff) if (!h.off) h.left += D.UPGRADES.crewShift.step;   // and those at work stay on too
      S.player.cap = pimCap();
      emit('upgrade', { id, level: S.up[id] });
      return true;
    }
    function outfitInfo(id) {
      const o = D.OUTFITS.find(o => o.id === id); if (!o) return null;
      const owned = own(S.outfits, id), isOpen = !o.needs || !!S.built[o.needs];
      return { id, name: o.name, cost: o.cost, owned, worn: S.outfit === id, open: isOpen, affordable: isOpen && !owned && S.money >= o.cost };
    }
    function buyOutfit(id) {
      const i = outfitInfo(id); if (!i || !i.affordable) return false;
      S.money -= i.cost; S.outfits[id] = true; stats.outfits++; countPerks(); S.player.cap = pimCap();
      return dress(i, true);
    }
    const wear = id => { const i = outfitInfo(id); return !!i && i.owned && !i.worn && dress(i, false); };
    function dress(i, bought) { S.outfit = i.id; emit('outfit', { id: i.id, name: i.name, bought }); return true; }
    function applyOffline(seconds) {
      const s = Math.min(num(+seconds, 0), T.offline.cap);
      if (s < T.offline.least || !works('hand') || !works('tiller')) return null;
      const coins = Math.floor(income.crew * T.offline.share * s); if (!(coins >= 1)) return null;
      addMoney(coins); S.earned += coins;
      return { coins, seconds: Math.round(s) };
    }

    /* ------------------------------------------------------------ save and restore */
    function serialize() {
      const st = {}, up = {}, cash = {}, paid = {};
      for (const s of list) {
        if (s.type === 'dock' || s.type === 'display') st[s.id] = { stock: s.stock };
        if (s.type === 'bench') st[s.id] = { in: s.in, out: s.out, progress: +s.progress.toFixed(3) };
      }
      // goods in customers' and crew's wings go back where there is room, so nothing is lost by saving
      const extra = {}; const give = k => { if (k !== 'bag') extra[k] = (extra[k] || 0) + 1; };
      for (const c of S.customers) if (c.state !== 'leave') c.carry.forEach(give);
      for (const h of S.staff) h.carry.forEach(give);
      for (const k in extra) {
        let n = extra[k]; const d = st[SHELF[k]], s = S.stations[SHELF[k]];
        if (d) while (n > 0 && d.stock < s.cap) { d.stock++; n--; }
        const b = st[BENCH[k]], bs = S.stations[BENCH[k]];
        if (b) while (n > 0 && b.out < bs.capOut) { b.out++; n--; }
      }
      for (const id in S.up) if (S.up[id]) up[id] = S.up[id];
      for (const c of S.cash) cash[c.id] = c.amount;
      for (const id in paidBy) if (paidBy[id] > 0) paid[id] = paidBy[id];
      const shifts = {}; for (const h of S.staff) if (!h.off) shifts[h.id] = Math.ceil(h.left);
      const P = S.player, F = S.ferry;
      return {
        v: SAVE_V, time: +S.time.toFixed(2), money: S.money, served: S.served, earned: S.earned, built: Object.keys(S.built), shifts, paid, up, stations: st, cash,
        player: { x: +P.x.toFixed(2), z: +P.z.toFixed(2), carry: P.carry.slice() },
        rep: { level: S.rep.level, xp: S.rep.xp }, boosts: { pay: S.boosts.pay, feet: S.boosts.feet, bench: S.boosts.bench },
        goals: { i: G.i, n: G.n, pads: G.pads, ms: G.ms ? { kind: G.ms.kind, target: G.ms.target, base: G.ms.base } : null }, stats: Object.assign({}, stats),
        ferryIn: timers.ferryIn < 0 && F.phase === 'away' ? -1 : F.phase === 'away' ? +timers.ferryIn.toFixed(1) : 25, bottleIn: +Math.max(5, timers.bottle).toFixed(1),
        income: +income.crew.toFixed(3), lit: S.lit, outfit: S.outfit, outfits: D.OUTFITS.filter(o => S.outfits[o.id]).map(o => o.id),
        joy: { score: +S.joy.score.toFixed(1), n: S.joy.n, glad: S.joy.glad, fine: S.joy.fine, fed: S.joy.fed, cross: S.joy.cross, last: S.joy.last.map(({ species, acc, tint, mood, why, item, t }) => ({ species, acc, tint, mood, why, item, t: Math.round(t) })) },
      };
    }
    function restore(sv) {
      if (typeof sv === 'string') { try { sv = JSON.parse(sv); } catch (e) { return; } }
      if (!sv || typeof sv !== 'object' || Array.isArray(sv)) return;
      try {
        const has = {}; const b = sv.built;
        if (Array.isArray(b)) for (const id of b) has[id] = true; else for (const id in obj(b)) if (b[id]) has[id] = true;
        const up = obj(sv.up), needs = {};
        // upgrades first: station sizes depend on them
        for (const id in D.UPGRADES) S.up[id] = own(up, id) ? whole(up[id], 0, D.UPGRADES[id].max, 0) : 0;
        const kept = Array.isArray(sv.outfits) ? sv.outfits : []; for (const o of D.OUTFITS) if (kept.includes(o.id) && (!o.needs || has[o.needs] === true)) S.outfits[o.id] = true;
        if (typeof sv.outfit === 'string' && own(S.outfits, sv.outfit)) S.outfit = sv.outfit; countPerks();
        const J = obj(sv.joy); S.joy.score = clamp(num(J.score, T.joy.start), 0, 100); for (const k of ['n', 'glad', 'fine', 'fed', 'cross']) S.joy[k] = whole(J[k], 0, 1e9, 0);
        S.joy.last = (Array.isArray(J.last) ? J.last : []).slice(0, 5).map(obj).filter(l => D.SPECIES.includes(l.species) && D.ACCS.includes(l.acc) && D.MOODS.some(m => m.id === l.mood) && typeof l.why === 'string' && own(D.SAYS, l.why) && (l.item === null || D.PRODUCTS.includes(l.item)))
          .map(l => ({ id: 0, species: l.species, acc: l.acc, tint: whole(l.tint, 0, 4, 0), mood: l.mood, why: l.why, item: l.item, t: whole(l.t, 0, 1e9, 0) }));
        for (const u of UN) if (has[u.id] === true && u.needs.every(n => S.built[n])) { applyUnlock(u, true); needs[u.id] = true; }
        for (const id in D.UPGRADES) { const n = D.UPGRADES[id].needs; if (n && !S.built[n]) S.up[id] = 0; }
        S.time = clamp(num(sv.time, 0), 0, 1e9); S.money = whole(sv.money, 0, 1e15, D.START.money);
        S.served = whole(sv.served, 0, 1e9, 0); S.earned = whole(sv.earned, 0, 1e15, 0);
        if (sv.shifts && typeof sv.shifts === 'object') {                        // older saves have none: then everybody starts a fresh shift
          const sh = sv.shifts; for (const h of S.staff) { h.left = own(sh, h.id) ? clamp(num(sh[h.id], 0), 0, shiftLen() * T.shift.most) : 0; h._soon = h.left <= T.shift.soon; }
          S.staff = S.staff.filter(h => h.left > 0);
        }
        // Some older pads took larger deposits. Keep the credit and refund the excess once.
        const paid = obj(sv.paid), formerHire = { hand2: 480, tillerB: 750, hand3: 3000, hand4: 7500 };
        for (const u of UN) if (own(paid, u.id) && !(S.built[u.id] && (u.kind !== 'hire' || onShift(u.id)))) {
          const cost = S.built[u.id] ? wage(u) : u.cost;
          const old = formerHire[u.id], limit = old ? (S.built[u.id] ? nice(old * T.shift.wage) : old) : cost;
          const n = whole(paid[u.id], 0, limit - 1, 0);
          if (n > 0) paidBy[u.id] = Math.min(n, cost);
          if (n > cost) addMoney(n - cost);
        }
        const st = obj(sv.stations);
        for (const s of list) {
          const o = own(st, s.id) ? obj(st[s.id]) : null; if (!o) continue;
          if (s.type === 'dock' || s.type === 'display') s.stock = whole(o.stock, 0, s.cap, s.stock);
          if (s.type === 'bench') { s.in = whole(o.in, 0, s.capIn, 0); s.out = whole(o.out, 0, s.capOut, 0); s.progress = s.in ? clamp(num(o.progress, 0), 0, .99) : 0; }
        }
        const cash = obj(sv.cash);
        for (const s of tills) if (own(cash, s.id)) { const n = whole(cash[s.id], 0, 1e15, 0); if (s.tube) addMoney(n); else pileUp(s, n); }
        const R = obj(sv.rep); S.rep.level = whole(R.level, 1, D.REP.max, 1); S.rep.need = D.REP.need(S.rep.level); S.rep.xp = whole(R.xp, 0, S.rep.level >= D.REP.max ? S.rep.need : S.rep.need - 1, 0);
        const B = obj(sv.boosts); for (const k in S.boosts) S.boosts[k] = clamp(num(B[k], 0), 0, D.BOOSTS[k].secs + perk('boost'));
        const X = obj(sv.stats); for (const k in X) if (/^[a-z]{2,12}$/.test(k)) stats[k] = whole(X[k], 0, 1e12, 0);
        const g = obj(sv.goals); G.i = whole(g.i, 0, D.GOALS.length, 0); G.n = whole(g.n, 0, 1e6, 0); G.pads = whole(g.pads, 0, 99, 0);
        if (g.ms && milestones.includes(g.ms.kind)) G.ms = { kind: g.ms.kind, target: whole(g.ms.target, 1, 1000, 1), base: Math.min(whole(g.ms.base, 0, 1e12, 0), msCount(g.ms.kind)) };
        S.lit = !!S.built.beacon;
        if (S.built.dispLamp) { timers.ferryIn = clamp(num(sv.ferryIn, 20), 4, T.ferry.gapMax); if (sv.ferryIn < 0) timers.ferryIn = 18; S.ferry.eta = timers.ferryIn + T.ferry.move; }
        timers.bottle = clamp(num(sv.bottleIn, 40), 5, T.bottle.max); timers.opened = S.served > 0 ? 99 : 0;
        income.crew = clamp(num(sv.income, 0), 0, 1e9);
        S.player.cap = pimCap(); rebuildFloor();
        const p = obj(sv.player), kinds = Array.isArray(p.carry) ? p.carry.filter(k => typeof k === 'string' && own(ITEMS, k)) : [];
        S.player.carry = kinds.slice(0, S.player.cap);
        const x = num(p.x, NaN), z = num(p.z, NaN);
        if (roomy(x, z, T.pim.r - .02, T.pim.west)) { S.player.x = x; S.player.z = z; }
        else { const c = nearestCell(num(x, D.START.player.x), num(z, D.START.player.z)); S.player.x = Math.max(T.pim.west + .5, cellX(c % NX)); S.player.z = cellZ(c / NX | 0); }
      } catch (e) { fresh(); }
    }

    /* ------------------------------------------------------------ the clock */
    function step(dt, mx, mz) {
      S.time += dt; timers.fuss -= dt;
      const late = dark() > .5; if (late !== timers.late) { if (timers.late !== undefined) emit('night', { on: late }); timers.late = late; }
      runBoosts(dt); movePim(dt, mx, mz); workPim(dt); runStations(dt); runTills(dt); runGuests(dt); runCrew(dt);
      let n = 0;
      for (let i = 0; i < S.customers.length; i++) mob[n++] = S.customers[i];
      for (let i = 0; i < S.staff.length; i++) mob[n++] = S.staff[i];
      mob.length = n;
      separate(dt);
      runFerry(dt); runArrivals(dt); runBottle(dt); runIncome(dt);
      if (unlockDirty) refreshPads();
      runGoals(dt);
    }
    function update(dt, move) {
      dt = num(dt, 0); if (dt <= 0) return;
      dt = Math.min(dt, 5);
      let mx = move ? num(move.x, 0) : 0, mz = move ? num(move.z, 0) : 0; const l = hyp(mx, mz);
      if (l > 1) { mx /= l; mz /= l; }
      const n = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-6)), h = dt / n;
      for (let i = 0; i < n; i++) step(h, mx, mz);
    }

    fresh();
    if (opts.save !== undefined && opts.save !== null) restore(opts.save);
    rebuildFloor(); refreshPads(); runGoals(1);
    if (S.served > 0) for (let i = Math.min(4, 1 + (shelves.length + 1 >> 1)); i > 0 && shelves.length; i--) {   // a resumed game has birds on their way already
      const c = newGuest(false); c.x = rr(D.SHORE.x + 1, -11); visitShelf(c);
    }

    return {
      state: S, update, on, upgradeInfo, buyUpgrade, shiftInfo, buyShift, outfitInfo, buyOutfit, wear, serialize, applyOffline,
      pay(n) { S.money = Math.max(0, S.money + Math.floor(num(+n, 0))); },
      // for tests and tools only
      debug: {
        T, stats, rate, waiting, visitRate, dark,
        route(ax, az, bx, bz) { const p = [], n = route(ax, az, bx, bz, p, 0), o = []; for (let i = 0; i < n; i++) o.push({ x: p[i * 2], z: p[i * 2 + 1] }); return o; },
        walkable: (x, z, r, west) => roomy(x, z, r, west),
      },
    };
  };
})();
