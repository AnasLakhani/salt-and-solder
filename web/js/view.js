/* Salt & Solder: draws the simulation. Owns the renderer, camera, instanced goods, flying items and all juice.
   Reads sim.state, never changes it. */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};
  const YAW = 25 * Math.PI / 180, PITCH = 50 * Math.PI / 180, FOV = 32;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t;
  const back = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

  SS.createView = function ({ canvas, sim, audio, settings, ui }) {   // ui: () => ui object, or null before it exists
    const K = SS.kit, M = SS.models, D = SS.data, calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const camera = new THREE.PerspectiveCamera(FOV, 1, .5, 420), V = () => new THREE.Vector3();
    let W = 1, H = 1, dist = 22, zoom = 1, dpr = 1, slow = 0, t = 0;
    let scene, world, fx, arrow, bottle, blobs, stations, pads, birds, goods, flights, player, spots;

    const S = () => sim.state, sfx = (n, o) => audio && audio.sfx(n, o), UI = () => ui && ui();
    const hear = (x, z) => { const p = S().player, d = Math.hypot(p.x - x, p.z - z); return clamp(1 - (d - 5) / 11, 0, 1); };

    // ---------- instanced goods: one draw call per kind ----------
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = V(), _s = V();
    function put(kind, x, y, z, ry, s, rx, rz) {
      let im = goods[kind];
      if (!im) { const max = kind === 'coin' ? 260 : kind === 'salvage' ? 260 : 130; im = goods[kind] = new THREE.InstancedMesh(M.item(kind), K.matInst, max); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.userData.max = max; scene.add(im); }
      if (im.count >= im.userData.max) return;
      _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0)); _m.compose(_p.set(x, y, z), _q, _s.setScalar(s || 1)); im.setMatrixAt(im.count++, _m);
    }

    // ---------- flying goods and coins ----------
    function fly(kind, x, y, z, to, o) {
      if (flights.length > 90) { o && o.land && o.land(); return false; }
      const d = o || {}; flights.push({ kind, x, y, z, to, t: -(d.delay || 0), d: d.d || .24, up: d.up ?? .9, s0: d.s0 || .8, s1: d.s1 || 1, ry: d.ry || 0, spin: d.spin || 0, land: d.land }); return true;
    }
    function runFlights(dt) {
      for (let i = flights.length - 1; i >= 0; i--) {
        const f = flights[i]; f.t += dt; if (f.t < 0) continue; const k = Math.min(f.t / f.d, 1), g = f.to, e = k * k * (3 - 2 * k);
        put(f.kind, lerp(f.x, g.x, e), lerp(f.y, g.y, e) + Math.sin(k * Math.PI) * f.up, lerp(f.z, g.z, e), f.ry + f.spin * k, lerp(f.s0, f.s1, e), f.spin * k * .6);
        if (k >= 1) { flights.splice(i, 1); f.land && f.land(); }
      }
    }

    // ---------- stations, pads ----------
    const which = (type, drop) => type === 'bench' ? (drop ? 'in' : 'out') : 'stock';
    const slotPos = (sv, w, i) => { const s = sv.g.userData.slot(w, Math.max(0, i)); return { x: sv.x + s.x, y: s.y, z: sv.z + s.z, ry: s.ry || 0, s: s.s || 1 }; };
    function addStation(id, pop, delay = 0) {
      if (stations[id]) return; const d = D.STATIONS[id], g = M.station(id); g.position.set(d.x, 0, d.z); scene.add(g);
      stations[id] = { g, x: d.x, z: d.z, d, type: d.type, delay, pop: pop ? 0 : 1, hide: { stock: 0, in: 0, out: 0 }, spark: 0, tube: null };
      if (d.type === 'till') { // painted spot that says "stand here to serve"
        const m = new THREE.Mesh(new THREE.RingGeometry(.52, .66, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: K.col(SS.palette.cream), transparent: true, opacity: .75, depthWrite: false })); m.position.set(d.serve.x, .025, d.serve.z); scene.add(m); spots[id] = m;
      }
    }
    const padIcon = p => p.kind === 'station' ? (D.STATIONS[p.id].item || (D.STATIONS[p.id].type === 'dock' ? 'tide' : 'quickTill')) : p.kind;
    function syncPads(dt) {
      const st = S(); for (const id in pads) pads[id].seen = false;
      for (const p of st.pads) {
        let v = pads[p.id]; if (!v) { v = pads[p.id] = { g: M.pad(), k: 0, a: {} }; v.g.position.set(p.x, 0, p.z); scene.add(v.g); }
        v.seen = true; v.k = Math.min(1, v.k + dt * 3.2); v.g.scale.setScalar(Math.max(.001, back(v.k)));
        const a = v.a; a.icon = padIcon(p); a.name = p.name; a.cost = p.cost; a.paid = p.paid; a.affordable = p.affordable; a.t = t; v.g.userData.set(a);
      }
      for (const id in pads) if (!pads[id].seen) { scene.remove(pads[id].g); pads[id].g.userData.dispose?.(); delete pads[id]; }
    }
    function syncStations(dt) {
      const st = S();
      for (const id in st.stations) {
        const s = st.stations[id]; if (!stations[id]) addStation(id, false); const v = stations[id];
        if (v.delay > 0) { v.delay -= dt; v.g.visible = v.delay <= 0; if (!v.g.visible) continue; }
        if (v.pop < 1) { v.pop = Math.min(1, v.pop + dt * 2.3); const b = Math.max(.001, back(v.pop)); v.g.scale.set(b, b * (2 - b), b); }
        const u = v.g.userData; if (u.update) u.update(t, dt, s);
        if (u.banner) {
          // Fade the board when Pim walks behind it. Project his face up to the sign along the play camera's sight line.
          const rise = (u.banner.position.y - 1.1) / Math.tan(PITCH);
          const dx = st.player.x - v.x + rise * Math.sin(YAW), dz = st.player.z - v.z - u.banner.position.z + rise * Math.cos(YAW);
          const clearance = Math.max(Math.abs(dx) - v.d.w / 2, Math.abs(dz) - .45);
          u.banner.material.opacity = .15 + .85 * ease(clamp((clearance - .12) / .4, 0, 1));
        }
        if (s.type === 'till') { if (u.setTube && v.tube !== !!s.tube) u.setTube(v.tube = !!s.tube); const sp = spots[id]; if (sp) { const on = s.queue.length && !s.manned; sp.material.opacity = on ? .7 + Math.sin(t * 5) * .28 : .38; const q = on ? 1 + Math.sin(t * 5) * .07 : 1; sp.scale.set(q, 1, q); sp.visible = !st.staff.some(c => c.role === 'tiller' && Math.hypot(c.x - v.d.serve.x, c.z - v.d.serve.z) < 1.6); } }
        const draw = (w, kind, n) => { const sc = v.g.scale; for (let i = 0; i < n - v.hide[w]; i++) { const q = u.slot(w, i); put(kind, v.x + q.x * sc.x, q.y * sc.y, v.z + q.z * sc.z, q.ry || 0, (q.s || 1) * v.pop); } };
        if (s.type === 'dock') draw('stock', 'salvage', s.stock); else if (s.type === 'display') draw('stock', s.item, s.stock);
        else if (s.type === 'bench') { draw('in', 'salvage', s.in); draw('out', s.item, s.out); if (s.busy && (v.spark -= dt) < 0) { v.spark = .16 + Math.random() * .3; const h = hear(v.x, v.z); if (h > .1) fx.burst('solder', v.x + .1, 1.0, v.z + .1, { n: 3 }); if (h > .75 && Math.random() < .35) sfx('spark', { vol: .35 * h }); } }
      }
      // takings: little towers of coins beside each till
      for (const c of st.cash) { const n = Math.min(54, Math.max(1, Math.round(1.7 * Math.sqrt(c.amount / 3)))), cols = Math.min(8, 1 + (n / 5 | 0)), h = M.itemH.coin || .08; for (let i = 0; i < n; i++) { const k = i % cols, l = i / cols | 0, j = Math.sin(i * 12.9 + 4) * .025; put('coin', c.x + (k % 4 - Math.min(cols - 1, 3) / 2) * .37 + j, .02 + l * h, c.z + (k >> 2) * .37 - j, i * 1.7, 1); } }
    }

    // ---------- birds ----------
    const SAID = 2.3, LOUD = { fed: 1.2, cross: 1.45 }, RIGHT = { x: Math.cos(YAW), z: -Math.sin(YAW) };   // seconds a parting face stays up; how much bigger an unhappy face is drawn; what is to the right on the screen
    const PIM = { ...D.PLAYER, tint: 0, role: 'player', outfit: 'mender', boots: 0, pack: 0 }, arg = { t: 0, dt: 0, speed: 0, carrying: false, mood: 'ok', work: false };
    function makeBird(key, look) { const g = M.bird(look); g.scale.setScalar(.001); scene.add(g); return birds[key] = { g, k: 0, hide: 0, px: null, pz: 0, lx: 0, lz: 0, bub: null, bubName: '', dial: null, face: null, faceName: '', faceK: 0, said: 0, cols: 1, tipX: 0, tipY: 0, tipZ: 0 }; }
    function stackAt(v, b, i) { // world position of slot i in what a bird carries, written to the view record
      const h = v.g.userData.hold, s = Math.sin(b.heading), c = Math.cos(b.heading), cols = v.cols, side = cols > 1 ? (i % 2 ? .26 : -.26) : 0; let y = h.y; for (let k = i % cols; k < i && k < b.carry.length; k += cols) y += (M.itemH[b.carry[k]] || .35) * .92; const w = Math.pow(i / cols | 0, 1.4) * .0058;
      v.tipX = b.x + s * h.z + c * side - v.lx * w; v.tipZ = b.z + c * h.z - s * side - v.lz * w; v.tipY = y; return v;
    }
    // Pim's outfit and gear can change at any moment: swap the bird, keep everything else about it.
    function dressPim(st) {
      const boots = D.gear('boots', st.up.boots || 0), pack = D.gear('pack', st.up.pack || 0); if (PIM.outfit === st.outfit && PIM.boots === boots && PIM.pack === pack) return;
      PIM.outfit = st.outfit; PIM.boots = boots; PIM.pack = pack; const v = birds.p; if (!v) return;
      scene.remove(v.g); M.release(v.g); v.g = M.bird(PIM); v.k = .55; scene.add(v.g); const p = st.player; fx.burst('puff', p.x, .5, p.z, { n: 10 }); fx.burst('confetti', p.x, 1.5, p.z, { n: 22 }); fx.ring(p.x, p.z, SS.palette.yellow); sfx('goal', { pitch: 1.12 });
    }
    // how a customer's feelings look on the bird itself
    const POSE = { fed: 'fed', cross: 'cross' }, poseOf = b => b.state === 'leave' && b.mood === 'glad' ? 'happy' : b.state === 'leave' && b.mood === 'fed' ? 'sad' : POSE[b.mood] || 'ok';
    function drawBird(key, b, look, dt, work) {
      const v = birds[key] || makeBird(key, look), g = v.g; v.seen = true; if (v.k < 1) { v.k = Math.min(1, v.k + dt * 4); g.scale.setScalar(Math.max(.001, back(v.k))); }
      g.position.set(b.x, 0, b.z); g.rotation.y = b.heading;
      if (v.px !== null && dt > 0) { const f = Math.min(1, dt * 9); v.lx += ((b.x - v.px) / dt - v.lx) * f; v.lz += ((b.z - v.pz) / dt - v.lz) * f; } v.px = b.x; v.pz = b.z;
      arg.t = t; arg.dt = dt; arg.speed = b.speed || 0; arg.carrying = b.carry.length > 0; arg.mood = poseOf(b); arg.work = !!work; M.animate(g, arg);
      const n = b.carry.length - v.hide, bob = Math.abs(Math.sin(t * 11 + b.x)) * .035 * (b.speed || 0), tilt = Math.sin(t * 11 + b.x) * .02 * (b.speed || 0);
      for (let i = 0; i < n; i++) { stackAt(v, b, i); put(b.carry[i], v.tipX, v.tipY + bob, v.tipZ, b.heading, .92, 0, tilt); }
      _m.makeScale(1, 1, 1).setPosition(b.x, .018, b.z); if (blobs.count < 60) blobs.setMatrixAt(blobs.count++, _m); return v;
    }
    function bubble(v, name, x, y, z) {
      if (name !== v.bubName) { if (v.bub) scene.remove(v.bub); v.bub = name ? M.bubble(name) : null; v.bubName = name; v.bubK = 0; if (v.bub) scene.add(v.bub); }
      if (v.bub) { v.bubK = Math.min(1, v.bubK + .09); if (!v.bub.userData.w) { v.bub.userData.w = v.bub.scale.x; v.bub.userData.h = v.bub.scale.y; } const b = Math.max(.01, back(v.bubK)); v.bub.scale.set(v.bub.userData.w * b, v.bub.userData.h * b, 1); v.bub.position.set(x, y + Math.sin(t * 3 + x) * .04, z); }
    }
    // The mood itself: a little face beside the wish or over the head, and a big one on the way out.
    function face(v, name, x, y, z, size) {
      if (name !== v.faceName) { if (v.face) scene.remove(v.face); v.face = name ? M.mood(name) : null; v.faceName = name; v.faceK = 0; if (v.face) scene.add(v.face); }
      if (v.face) { v.faceK = Math.min(1, v.faceK + .08); const b = Math.max(.01, back(v.faceK)) * size; v.face.scale.set(b, b, 1); v.face.position.set(x, y, z); }
    }
    const undial = v => { if (v.dial) { scene.remove(v.dial); v.dial.userData.dispose(); v.dial = null; } }, shiftFull = c => { const i = sim.shiftInfo(c.id); return i ? Math.max(i.len, c.left) : c.left || 1; };
    function syncBirds(dt) {
      const st = S(); for (const k in birds) birds[k].seen = false; blobs.count = 0;
      const p = st.player; let work = false; if (p.speed < .1) for (const id in st.stations) { const s = st.stations[id]; if ((s.type === 'bench' && s.busy || s.type === 'till' && s.serving > 0) && Math.abs(p.x - s.x) < s.w / 2 + 1.1 && Math.abs(p.z - s.z) < s.d / 2 + 1.5) work = true; }
      dressPim(st); player = drawBird('p', p, PIM, dt, work); player.cols = p.cap > 6 ? 2 : 1; const crewCols = 3 + (st.up.crewPack || 0) > 6 ? 2 : 1; if (!playingNow) stroll(dt);
      for (const c of st.staff) {
        const look = birds['s' + c.id] ? null : { species: c.species, acc: c.acc, tint: 1, role: c.role }, tl = c.role === 'tiller' && D.UNLOCKS.find(u => u.id === c.id), s = tl && st.stations[tl.till], v = drawBird('s' + c.id, c, look, dt, s && s.serving > 0 && !c.off); v.cols = crewCols;
        if (c.off) { undial(v); continue; } if (!v.dial) { v.dial = M.dial(); scene.add(v.dial); } // how much of the shift is left
        const late = c.left <= 30, q = late ? .66 + Math.max(0, Math.sin(t * 6)) * .1 : .66; v.dial.userData.set(c.left, shiftFull(c)); v.dial.scale.set(q, q, 1); v.dial.position.set(c.x, (v.g.userData.height || 1.25) + .5, c.z); v.dial.visible = playingNow;
      }
      for (const c of st.customers) {
        const v = drawBird('c' + c.id, c, c, dt, false), top = v.g.userData.height || 1.25, wish = c.state === 'wait' && c.want ? c.count > 1 ? c.want + '*' + c.count : c.want : '';
        bubble(v, wish, c.x, top + .52, c.z);
        if (v.said > 0) { v.said -= dt; const k = SAID - v.said; face(v, v.said > 0 ? c.mood : '', c.x, top + .42 + Math.min(1, k * 1.4) * .3, c.z, .82 * Math.min(1, v.said * 5)); }
        else if (wish) face(v, c.mood, c.x + RIGHT.x * .43, top + .86, c.z + RIGHT.z * .43, .56 * (LOUD[c.mood] || 1)); else face(v, c.state === 'queue' || c.state === 'pay' ? c.mood : '', c.x, top + .36, c.z, .6 * (LOUD[c.mood] || 1));
      }
      for (const k in birds) { const v = birds[k]; if (!v.seen) { undial(v); if (v.bub) { scene.remove(v.bub); v.bub = null; v.bubName = ''; } face(v, ''); v.k -= dt * 5; if (v.k <= 0) { scene.remove(v.g); M.release(v.g); delete birds[k]; } else v.g.scale.setScalar(Math.max(.001, v.k)); } }
      blobs.instanceMatrix.needsUpdate = true;
    }
    // ---------- title screen life: birds out for a walk ----------
    let playingNow = false, walkers = [];
    const LOOKS = [['flamingo', 'sunhat', 1], ['owl', 'scarf', 0], ['pelican', 'cap', 2], ['robin', 'none', 0], ['heron', 'bow', 3], ['duck', 'souwester', 0], ['kingfisher', 'none', 1], ['penguin', 'beanie', 4]];
    function stroll(dt) {
      if (!walkers.length) walkers = LOOKS.map(([species, acc, tint], i) => ({ id: 'w' + i, species, acc, tint, x: -13 + i * 2.6, z: 7.1 + (i * 7 % 5) * .48, heading: Math.PI / 2, speed: 0, carry: i % 3 === 1 ? ['bag'] : [], mood: 'ok', dir: i % 2 ? 1 : -1, rest: 1 + i * 1.3, v: .9 + (i % 3) * .16 }));
      for (const w of walkers) { if (w.rest > 0) { w.rest -= dt; w.speed = 0; if (w.rest <= 0 && Math.random() < .5) w.dir *= -1; } else { w.speed = .42; w.x += w.dir * w.v * dt; if (w.x < -14.5) w.dir = 1; if (w.x > 7) w.dir = -1; if (Math.random() < dt * .16) w.rest = 1.5 + Math.random() * 3; } const want = w.speed ? w.dir * Math.PI / 2 : .5; w.heading += (want - w.heading) * Math.min(1, dt * 6); drawBird(w.id, w, w, dt, false); }
    }
    let spoken = '';
    const actor = e => { const st = S(); return e.who === 'player' ? [birds.p, st.player] : e.who === 'crew' ? [birds['s' + e.id], st.staff.find(c => c.id === e.id)] : [birds['c' + e.id], st.customers.find(c => c.id === e.id)]; };

    // ---------- simulation events become motion, sparks and sound ----------
    let run = 0, runT = 0, spendT = 0, coinRun = 0;
    const live = { x: 0, y: 0, z: 0 };
    const on = {
      pickup(e) {
        const [v, b] = actor(e), sv = stations[e.station]; if (!v || !b || !sv) return; const s = S().stations[e.station], w = which(s.type, false), a = slotPos(sv, w, w === 'out' ? s.out : s.stock), idx = b.carry.length - 1;
        v.hide++; const to = { get x() { return stackAt(v, b, idx).tipX; }, get y() { return stackAt(v, b, idx).tipY; }, get z() { return stackAt(v, b, idx).tipZ; } };
        fly(e.kind, a.x, a.y, a.z, to, { d: .2, s0: a.s, s1: .92, ry: b.heading, land: () => { v.hide = Math.max(0, v.hide - 1); } }) || 0;
        if (e.who === 'player') { run = runT > 0 ? run + 1 : 0; runT = .7; sfx('pick', { pitch: 1 + Math.min(run, 12) * .06, vol: .8 }); } else { const h = hear(b.x, b.z); if (h > .3) sfx('pick', { vol: .16 * h, pitch: .9 }); }
      },
      drop(e) {
        const [v, b] = actor(e), sv = stations[e.station]; if (!v || !b || !sv) return; const s = S().stations[e.station]; stackAt(v, b, b.carry.length); let to, land;
        if (sv.type === 'bin') { to = { x: sv.x, y: .9, z: sv.z }; land = () => fx.burst('puff', sv.x, 1, sv.z, { n: 3, s: .45 }); }
        else { const w = which(s.type, true); to = slotPos(sv, w, (w === 'in' ? s.in : s.stock) - 1); sv.hide[w]++; land = () => { sv.hide[w] = Math.max(0, sv.hide[w] - 1); }; }
        fly(e.kind, v.tipX, v.tipY, v.tipZ, to, { d: .22, s0: .92, s1: sv.type === 'bin' ? .4 : to.s, ry: to.ry || 0, land });
        if (e.who === 'player') { run = runT > 0 ? run + 1 : 0; runT = .7; sfx('drop', { pitch: 1 + Math.min(run, 12) * .035, vol: .8 }); } else { const h = hear(b.x, b.z); if (h > .3) sfx('drop', { vol: .15 * h }); }
      },
      mend(e) { const sv = stations[e.station]; if (!sv) return; const s = S().stations[e.station], to = slotPos(sv, 'out', s.out - 1), h = hear(sv.x, sv.z); sv.hide.out++; fly(e.kind, sv.x, .95, sv.z, to, { d: .34, up: .8, s0: .4, s1: to.s, spin: 6.283, land: () => { sv.hide.out = Math.max(0, sv.hide.out - 1); } }); if (h > .05) { fx.burst('sparkle', sv.x, 1.2, sv.z, { n: 6 }); sfx('mend', { vol: .5 * h }); } },
      sale(e) { const h = hear(e.x, e.z), d = D.STATIONS[e.till]; if (d) for (let i = 0; i < Math.min(5, 1 + e.items); i++) fly('coin', e.x, 1, e.z, { x: d.cash.x, y: .2, z: d.cash.z }, { delay: i * .05, d: .36, up: 1, spin: 9 }); UI()?.float('+' + SS.fmt(e.amount - e.tip), e.x, 1.9, e.z, e.ferry ? 'ferry' : 'sale'); if (e.tip) cue(.55, () => { UI()?.float('Tip +' + SS.fmt(e.tip), e.x, 1.15, e.z, 'tip'); if (h > .3) sfx('coin', { vol: .3 * h, pitch: 1.5 }); }); if (h > .05) sfx('till', { vol: .55 * h }); },
      cash(e) { const p = S().player, near = Math.hypot(p.x - e.x, p.z - e.z) < 4; if (near) { const n = Math.min(16, 3 + Math.sqrt(e.amount) | 0); for (let i = 0; i < n; i++) fly('coin', e.x + (Math.random() - .5) * .8, .2 + Math.random() * .3, e.z + (Math.random() - .5) * .6, live, { delay: i * .028, d: .3, up: .9, s1: .5, spin: 8, land: () => { sfx('coin', { pitch: 1 + (coinRun = (coinRun + 1) % 14) * .045, vol: .5 }); } }); UI()?.float('+' + SS.fmt(e.amount), p.x, 2.3, p.z, 'cash'); fx.burst('coin', e.x, .5, e.z, { n: 5 }); } },
      spend(e) { const p = S().player, v = pads[e.pad]; if (!v || spendT > 0) return; spendT = .045; fly('coin', p.x, 1, p.z, { x: v.g.position.x + (Math.random() - .5) * .9, y: .05, z: v.g.position.z + (Math.random() - .5) * .9 }, { d: .26, up: .8, spin: 8, s1: .7 }); sfx('spend', { vol: .5 }); },
      built(e) { if (D.STATIONS[e.id]) addStation(e.id, true); fx.burst('puff', e.x, .3, e.z, { n: 16 }); fx.burst('confetti', e.x, 1.2, e.z, { n: 18 }); fx.ring(e.x, e.z, SS.palette.yellow); if (e.kind !== 'zone' && e.kind !== 'beacon') sfx('build'); },
      zone(e) {
        const z = D.ZONES[e.zone]; world.openZone(e.zone, false); addSign(e.zone, true); sfx('deck');
        addStation(z.dock, true, .95); // wait for the first row of planks to settle
        look((z.x0 + z.x1) / 2, -.5, 2.6);
      },
      hurry(e) { // somebody is tired of waiting and says so
        const v = birds['c' + e.id], h = hear(e.x, e.z); if (!v || h < .12) return; const lines = SS.voice ? SS.voice.LINES : null; if (!lines) return;
        const all = Object.keys(lines).filter(k => k !== spoken), line = spoken = all[Math.random() * all.length | 0], s = project(e.x, 1.2, e.z);
        UI()?.say(lines[line].text, e.x, (v.g.userData.height || 1.25) + (e.where === 'shelf' ? 1.02 : .3), e.z); sfx('hurry', { line, vol: .45 + .55 * h, pitch: .86 + (e.id * .377 % 1) * .34, pan: clamp((s.x / W - .5) * 1.3, -.7, .7) });
      },
      hire(e) { sfx('hire'); const c = S().staff.find(c => c.id === e.id); if (c) { fx.burst('heart', c.x, 1.4, c.z, { n: 6 }); } },
      level() { const p = S().player; sfx('level'); fx.burst('confetti', p.x, 1.6, p.z, { n: 26 }); fx.ring(p.x, p.z, SS.palette.coral); },
      goal() { const p = S().player; sfx('goal'); fx.burst('sparkle', p.x, 1.5, p.z, { n: 10 }); },
      ferry(e) { if (e.phase === 'arriving') sfx('ferry', { vol: .8 }); if (e.phase === 'bonus') { sfx('level'); const p = S().player; fx.burst('confetti', p.x, 1.6, p.z, { n: 30 }); } },
      bottle(e) { const p = S().player; if (e.phase === 'take') { sfx('bottle'); fx.burst('splash', p.x, .4, p.z, { n: 8 }); fx.burst('sparkle', p.x, 1.2, p.z, { n: 14 }); if (e.coins) UI()?.float('+' + SS.fmt(e.coins), p.x, 2.2, p.z, 'cash'); } },
      boost(e) { if (e.on) sfx('boost'); },
      mood(e) { const h = hear(e.x, e.z); if (e.mood === 'cross' && h > .2) sfx('sad', { vol: .16 * h, pitch: 1.25 }); },
      rate(e) { // a customer has made up their mind about the shop
        const v = birds['c' + e.id], h = hear(e.x, e.z), glad = e.mood === 'glad'; if (v) { v.said = SAID; face(v, ''); }
        if (h > .2 && e.mood !== 'fine') sfx(glad ? 'happy' : 'sad', { vol: .32 * h, pitch: .9 + Math.random() * .25 }); if (glad && h > .2) fx.burst('heart', e.x, 1.5, e.z, { n: 3 });
      },
      outfit(e) { if (e.bought) { const p = S().player; sfx('level', { vol: .8, pitch: 1.12 }); fx.burst('heart', p.x, 1.7, p.z, { n: 5 }); } },
      full() { sfx('full', { vol: .6 }); },
      upgrade() { const p = S().player; sfx('level', { vol: .5, pitch: 1.2 }); fx.burst('sparkle', p.x, 1.4, p.z, { n: 12 }); },
      finale() { finale(); },
    };
    for (const k in on) sim.on(k, e => scene && on[k](e || {}));

    // ---------- camera: play view blended with an optional staged shot ----------
    const pose = { pos: V(), at: V(), fov: FOV }, focus = { x: 0, z: 0 }, shotNow = { pos: V(), at: V(), fov: FOV, w: 0, goal: 0, tin: 1, tout: 1, hold: 0, free: true, done: null }, _a = V(), _b = V(); let pan = null;
    function look(x, z, secs) { pan = { x, z, t: 0, d: secs }; }                                   // glide over to something, then back to Pim
    function stage(pos, at, fov, o) { Object.assign(shotNow, { fov, w: o.w ?? shotNow.w, goal: 1, tin: o.tin || 1.5, tout: o.tout || 1.5, hold: o.hold ?? 1e9, free: false, done: o.done || null }); shotNow.pos.set(...pos); shotNow.at.set(...at); }
    function release(secs) { shotNow.tout = secs || 1.6; shotNow.goal = 0; shotNow.hold = 0; }
    const tall = () => W / H < .8;
    function titleShot(instant) { if (tall()) stage([-11.6, 10.7, 39.7], [-1, 18.6, 0], 55, { w: instant ? 1 : undefined }); // upright screens: the shop front stands below the menu
       else stage([-20, 7.2, 26], [7, 1.9, -2], 36, { w: instant ? 1 : undefined }); }
    // The lighthouse borrows the night just for its close-up. Fade back to local time with the camera.
    let lapse = null, cues = []; const cue = (secs, f) => cues.push([secs, f]);
    function skyOf(st, dt) {
      const p = st.dayPhase;
      if (!lapse) return p;
      if (!shotNow.goal && !shotNow.w) { lapse = null; return p; }
      lapse.t += dt;
      if (shotNow.goal) return lerp(lapse.from, .835, ease(Math.min(1, lapse.t / lapse.d)));
      return lerp(p < .335 ? p + 1 : p, .835, ease(shotNow.w)) % 1;
    }
    function finale() {
      const p = S().dayPhase, dark = p > .77 && p < .9 ? 1.5 : 3.2, o = { tin: 2.2, tout: 2.4, hold: dark + 5.4 };
      lapse = { t: 0, from: p, d: dark };
      if (tall()) stage([20, 9, 25], [33.5, 6.5, -11], 52, o); else stage([19, 6.5, 17], [32.5, 5.8, -11], 40, o);
      cue(dark, () => { world.relight(false); sfx('relight'); }); cue(dark + 7, () => UI()?.finale());
    }
    function moveCamera(dt) {
      const p = S().player, f = Math.min(1, dt * 5.5); let tx = p.x + (p.speed || 0) * Math.sin(p.heading) * 1.1, tz = p.z + (p.speed || 0) * Math.cos(p.heading) * .9;
      if (pan) { pan.t += dt; const k = clamp(Math.min(pan.t, pan.d - pan.t) / .7, 0, 1), e = ease(k); tx = lerp(tx, pan.x, e); tz = lerp(tz, pan.z, e); if (pan.t >= pan.d) pan = null; }
      focus.x += (tx - focus.x) * f; focus.z += (tz - focus.z) * f;
      const d = dist * zoom * (pan ? 1.12 : 1), cp = Math.cos(PITCH), y0 = tall() ? -.4 : .4;
      pose.d = pose.d ? pose.d + (d - pose.d) * Math.min(1, dt * 3) : d; pose.at.set(focus.x, y0, focus.z + (tall() ? .9 : .2)); pose.pos.set(pose.at.x + Math.sin(YAW) * cp * pose.d, y0 + Math.sin(PITCH) * pose.d, pose.at.z + Math.cos(YAW) * cp * pose.d);
      const s = shotNow; if (s.goal) { s.w = Math.min(1, s.w + dt / s.tin); if (s.w >= 1 && (s.hold -= dt) <= 0) { s.goal = 0; s.done && s.done(); } } else s.w = Math.max(0, s.w - dt / s.tout);
      const e = ease(s.w); _a.copy(pose.pos); _b.copy(pose.at); if (e > 0) { const sway = calm ? 0 : Math.sin(t * .12) * 1.6; _p.copy(s.pos); _p.x += sway; _p.y += sway * .2; _a.lerp(_p, e); _b.lerp(s.at, e); }
      camera.position.copy(_a); camera.lookAt(_b); const fv = lerp(FOV, s.fov, e); if (Math.abs(fv - camera.fov) > .01) { camera.fov = fv; camera.updateProjectionMatrix(); }
    }
    function resize() { W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; const a = W / H, k = 2 * Math.tan(FOV * Math.PI / 360); dist = clamp(Math.max(12.6 / k, 9.6 / (k * a)), 19, 40); camera.aspect = a; camera.updateProjectionMatrix(); setRes(); }
    function setRes(step = slow) { const cap = settings.quality === 'low' ? 1.25 : 2; dpr = Math.min(globalThis.devicePixelRatio || 1, cap) * [1, .85, .7, .6][step]; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); }

    // ---------- portraits for the menus: Pim turning on a little stage, a customer's face ----------
    // Drawn with the game's own renderer into a corner of the picture, just before the harbour is painted over it, and copied to the menu's canvas from there. So there is one graphics context and one set of
    // models. The booth has the same kinds of light and fog as the harbour, which lets it use the same shaders. o: {turn: radians, 0 faces you; mood; zoom; frame: 'full' or 'head'; live: ask again every frame and it moves}
    const asks = new Map(), sitters = new Map(), STAGE = .23; let booth = null, restT = 0;
    function portrait(cv, look, o = {}) { asks.set(cv, { look, o }); }
    function makeBooth() {
      const s = new THREE.Scene(), P = SS.palette, air = '#a9dcd8', cam = new THREE.PerspectiveCamera(24, 1, .5, 60), sun = new THREE.DirectionalLight(K.col('#ffe9c4'), 1.9), hemi = new THREE.HemisphereLight(K.col('#d8f0f4'), K.col('#c9966a'), .75), turn = (g, x, y, z) => K.at(g, x, y, z);
      s.background = new THREE.Color(air); s.fog = new THREE.Fog(air, 60, 230); sun.position.set(3.4, 6.2, 6); sun.castShadow = true; sun.shadow.mapSize.set(512, 512); sun.shadow.bias = -.0005; sun.shadow.normalBias = .022; Object.assign(sun.shadow.camera, { left: -2.8, right: 2.8, top: 2.8, bottom: -2.8, near: 1, far: 18 }); s.add(sun, sun.target, hemi);
      const waves = (y, z, r, hex, x0) => [turn(K.paint(new THREE.PlaneGeometry(12, 2), hex), 0, y - 1, z), ...Array.from({ length: Math.ceil(12 / (r * 1.8)) }, (_, i) => turn(K.paint(new THREE.CircleGeometry(r, 20), hex), -6 + x0 + i * r * 1.8, y - r * .35, z))];
      const set = K.mesh(K.merge([turn(K.paint(new THREE.CircleGeometry(1.5, 56), P.cream), 0, 1.18, -2.6), ...waves(.56, -2.3, .3, P.seaLight, 0), ...waves(.3, -2.1, .34, P.sea, .3)]), { cast: false });   // a paper sun and two rows of painted waves
      const stand = K.mesh(K.merge([turn(K.cyl(1.0, 1.06, .2, P.red, { r: .04, seg: 48 }), 0, .1, 0), turn(K.cyl(.93, .93, .05, P.plank, { r: .015, seg: 48 }), 0, .205, 0), K.at(K.torus(1.05, .03, P.cream, { seg: 48, rows: 6 }), 0, .1, 0, Math.PI / 2)])); s.add(set, stand);
      return { s, cam, set, stand };
    }
    function takePortraits(dt) {
      for (const [cv, q] of sitters) if (t - q.at > 1) { booth.s.remove(q.g); M.release(q.g); sitters.delete(cv); }
      if (!asks.size) return; restT--; let live = false; for (const q of asks.values()) if (q.o.live) live = true;
      for (const [cv, q] of asks) if (q.o.live || restT <= 0) { asks.delete(cv); shoot(cv, q, dt); if (!q.o.live) { restT = 3; if (!live) break; } }
    }
    function shoot(cv, { look, o }, dt) {
      if (!cv.width || !cv.height) return; if (!booth) booth = makeBooth();
      const key = [look.species, look.acc, look.tint, look.role, look.outfit, look.boots, look.pack].join('|'); let q = sitters.get(cv);
      if (!q || q.key !== key) { if (q) { booth.s.remove(q.g); M.release(q.g); } q = { key, g: M.bird(look), at: 0, k: q ? .8 : 1 }; booth.s.add(q.g); sitters.set(cv, q); }
      for (const v of sitters.values()) v.g.visible = v === q; q.at = o.live ? t : -9; q.k = Math.min(1, q.k + dt * 4); const g = q.g, tall = g.userData.height || 1.25;
      g.position.y = STAGE; g.rotation.y = o.turn ?? .5; g.scale.setScalar(o.live ? back(q.k) : 1); arg.t = t; arg.dt = o.live ? dt : .01; arg.speed = 0; arg.carrying = false; arg.mood = o.mood || 'ok'; arg.work = false; M.animate(g, arg);
      const head = o.frame === 'head', cam = booth.cam; cam.aspect = cv.width / cv.height; cam.fov = (head ? 13 : 22) / (o.zoom || 1); cam.position.set(0, (head ? tall : .9) + .75, 6.4); cam.lookAt(0, head ? tall + STAGE - .42 : .94, 0); cam.updateProjectionMatrix(); booth.set.position.y = head ? tall - .8 : 0;
      const k = Math.min(1, canvas.width / cv.width, canvas.height / cv.height), w = Math.floor(cv.width * k), h = Math.floor(cv.height * k), r = renderer.getPixelRatio();
      renderer.setViewport(0, 0, w / r, h / r); renderer.setScissor(0, 0, w / r, h / r); renderer.setScissorTest(true); renderer.render(booth.s, cam); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
      cv.getContext('2d').drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, cv.width, cv.height); cv.dataset.drawn = '1';
    }

    // ---------- goal arrow ----------
    const scr = { x: 0, y: 0, on: false }, edge = { x: 0, y: 0, angle: 0 };
    function project(x, y, z, o = scr) { _p.set(x, y, z).project(camera); o.x = (_p.x + 1) / 2 * W; o.y = (1 - _p.y) / 2 * H; o.on = _p.z < 1 && Math.abs(_p.x) < 1.05 && Math.abs(_p.y) < 1.05; return o; }
    function pointAtGoal() {
      const g = S().goal, u = UI(); if (!g || g.x === undefined || g.x === null || shotNow.w > .02) { arrow.visible = false; u && u.pointer(null); return; }
      const p = S().player, near = Math.hypot(p.x - g.x, p.z - g.z) < 1.1; arrow.visible = !near; arrow.position.set(g.x, 2.35 + Math.abs(Math.sin(t * 3.4)) * .35, g.z); arrow.rotation.y = t * 1.6;
      project(g.x, .6, g.z); const m = 46, top = 120, x = clamp(scr.x, m, W - m), y = clamp(scr.y, top, H - m); if (scr.x === x && scr.y === y) { u && u.pointer(null); return; }
      edge.x = x; edge.y = y; edge.angle = Math.atan2(scr.y - H / 2, scr.x - W / 2); u && u.pointer(edge);
    }

    // ---------- the shop's signs: one over the roof, one on the water side of each open deck ----------
    const SIGNS = { A: [-2.3, ['radio', 'lamp'], 'RADIOS & LAMPS', '#dc4430'], B: [13.4, ['camera', 'gram'], 'CAMERAS & RECORDS', '#2a8f95'], C: [29.8, ['telly', 'robot'], 'TELLIES & ROBOTS', '#5fb596'] }; let signs = {};
    function addSign(z, pop) {
      if (signs[z]) return; const [x, goods, title, hue] = SIGNS[z], g = M.sign.deck(goods, title, hue); g.position.set(x, -.5, 10.4); g.rotation.x = -.84; scene.add(g); signs[z] = { g, t: pop ? -1.7 : 9 };
    }
    function syncSigns(dt) {
      for (const k in signs) { const s = signs[k]; if (s.t < 1) { s.t += dt * (s.t < 0 ? 1 : 2.2); s.g.scale.setScalar(Math.max(.001, back(clamp(s.t, 0, 1)))); } s.g.userData.lit.emissiveIntensity = .08 + .5 * (world.night || 0); }
    }

    // ---------- build or rebuild everything for the current save ----------
    function rebuild() {
      if (scene) { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && o.material.map) o.material.map.dispose(); if (o.shadow && o.shadow.map) o.shadow.map.dispose(); }); } // starting over: hand the old harbour back to the graphics card
      for (const k in birds) M.release(birds[k].g);
      scene = new THREE.Scene(); goods = {}; flights = []; stations = {}; pads = {}; birds = {}; spots = {}; pan = null; run = runT = 0; playingNow = false; walkers = []; lapse = null; cues = [];
      world = SS.createWorld({ scene, renderer, quality: slow === 3 ? 'low' : settings.quality }); fx = SS.createFx(scene);
      arrow = M.arrow(); arrow.visible = false; scene.add(arrow); bottle = M.bottle(); bottle.visible = false; scene.add(bottle);
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(40,20,20,.5)'); g.addColorStop(1, 'rgba(40,20,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }), 60); blobs.frustumCulled = false; blobs.renderOrder = 1; scene.add(blobs);
      const st = S(); for (const id in st.stations) addStation(id, false); signs = {}; for (const [k, x, y, z, rx, size] of [['roof', -1, 3.72, -6.72, -.42, 1], ['pier', -10.5, -.5, 10.44, -.84, .86]]) { const g = M.sign.name(k === 'pier'); g.position.set(x, y, z); g.rotation.x = rx; g.scale.setScalar(size); scene.add(g); signs[k] = { g, t: 9 }; } addSign('A'); if (st.zones.B) { world.openZone('B', true); addSign('B'); } if (st.zones.C) { world.openZone('C', true); addSign('C'); } if (st.lit) world.relight(true);
      focus.x = st.player.x; focus.z = st.player.z; pose.d = 0;
    }

    // Keeps things smooth. When frames run long, draw a smaller picture for about a second to see if that helps. If it does, step the sharpness down a notch.
    // If not, leave it alone: a laptop or phone saving its battery is simply held at 30 frames a second, and blurring the game would gain nothing.
    let frame = 1 / 60, longT = 0, trial = null, heldAt = 0;
    function pace(dt) {
      if (!(dt > 0 && dt < .2)) return;
      if (trial) {
        if (++trial.n > 8) trial.sum += dt; if (trial.n < 32) return; const got = trial.sum / 24, helped = got < trial.was * .88; heldAt = helped ? 0 : trial.was; frame = helped ? got : trial.was; trial = null; longT = -1.5;
        if (helped) slow++; setRes(); if (helped && slow === 3) world.setQuality('low'); return;
      }
      frame += (dt - frame) * .03; if (frame < .02) heldAt = 0;
      if (frame > Math.max(.026, heldAt * 1.3)) { longT += dt; if (longT > 2.5 && slow < 3) { trial = { n: 0, sum: 0, was: frame }; setRes(3); } } else longT = Math.min(longT, 0);
    }
    let stepT = 0;
    function update(dt, playing) {
      if (playing) playingNow = true; pace(dt); takePortraits(dt);
      t += dt; runT -= dt; spendT -= dt; const st = S(), p = st.player; live.x = p.x; live.y = 1; live.z = p.z; for (const k in goods) goods[k].count = 0;
      syncStations(dt); syncPads(dt); syncBirds(dt); syncSigns(dt); runFlights(dt);
      for (const k in goods) { const g = goods[k]; g.instanceMatrix.updateRange.count = g.count * 16; g.instanceMatrix.needsUpdate = true; g.visible = g.count > 0; }
      if (playing && p.speed > .35 && (stepT -= dt * p.speed) < 0) { stepT = .27; sfx('step', { vol: .3 }); fx.burst('puff', p.x - Math.sin(p.heading) * .3, .03, p.z - Math.cos(p.heading) * .3, { n: 2, s: .3 }); }
      const b = st.bottle; bottle.visible = !!b; if (b) { bottle.position.set(b.x, .15 + Math.sin(t * 2.4) * .08, b.z); bottle.rotation.y = t * .7; if ((bottle.userData.ping = (bottle.userData.ping || 0) - dt) < 0) { bottle.userData.ping = 1.3; fx.ring(b.x, b.z, SS.palette.mint); } }
      moveCamera(dt); pointAtGoal(); fx.update(dt); for (const c of cues) if ((c[0] -= dt) <= 0) c[1](); if (cues.length) cues = cues.filter(c => c[0] > 0); world.update(dt, t, st, focus, skyOf(st, dt)); renderer.render(scene, camera);
    }
    addEventListener('resize', resize); canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * (1 + Math.sign(e.deltaY) * .07), .72, 1.45); }, { passive: false });
    rebuild(); resize(); titleShot(true);
    return {
      update, rebuild, resize, project, portrait, renderer, camera, titleShot, stage, look,
      get world() { return world; }, get scene() { return scene; }, get cinematic() { return shotNow.w > .35 || !!pan; }, get staged() { return playingNow && shotNow.goal > 0; },
      begin() { release(2.2); }, setQuality(q) { slow = 0; trial = null; heldAt = 0; frame = 1 / 60; setRes(); world.setQuality(q); },
      toWorld(v, out) { const s = Math.sin(YAW), c = Math.cos(YAW); out.x = c * v.x + s * v.y; out.z = -s * v.x + c * v.y; return out; },
    };
  };
})();
