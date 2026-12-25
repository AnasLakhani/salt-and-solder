/* Salt & Solder: little bursts of joy. Every particle is a tiny sawn and painted solid (disc, star, heart, note, ball, chip),
   so effects belong to the toy harbour. One fixed pool, no allocation while playing, and a shape costs a draw call only while it is on screen.
   SS.createFx(scene) -> { burst(kind, x, y, z, {n, color, s: puff size}), ring(x, z, color), update(dt), alive } */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};
  if (typeof THREE === 'undefined') return;

  SS.createFx = function (scene) {
    const K = SS.kit, P = SS.palette, MAX = 420, W = '#ffffff', PI2 = Math.PI * 2;
    const flat = pts => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return s; };
    // --- shapes, all about 1 unit wide
    const ball = () => K.paint(new THREE.SphereGeometry(.5, 9, 7), W);
    const disc = () => K.lathe([[0, -.09], [.44, -.09], [.5, -.04], [.5, .04], [.44, .09], [.3, .09], [.27, .055], [0, .055]], W, { seg: 14 });
    const star = () => { const p = []; for (let i = 0; i < 8; i++) { const a = i / 8 * PI2, r = i % 2 ? .17 : .56; p.push([Math.sin(a) * r, Math.cos(a) * r]); } return K.slab(flat(p), .14, W, { r: .03, curve: 1 }); };
    const heart = () => { const s = new THREE.Shape(); s.moveTo(0, -.46); s.bezierCurveTo(-.2, -.26, -.52, -.06, -.5, .2); s.bezierCurveTo(-.48, .46, -.12, .5, 0, .24); s.bezierCurveTo(.12, .5, .48, .46, .5, .2); s.bezierCurveTo(.52, -.06, .2, -.26, 0, -.46); return K.slab(s, .2, W, { r: .05, curve: 5 }); };
    const chip = () => K.slab(flat([[-.5, -.34], [.5, -.34], [0, .5]]), .1, W, { r: 0 });
    const note = () => K.merge([K.at(new THREE.SphereGeometry(.2, 8, 6), -.12, -.32, 0, 0, 0, .4, 1.15, .8, .7), K.at(new THREE.BoxGeometry(.07, .8, .09), .08, .06, 0), K.at(K.slab(flat([[0, 0], [.34, -.2], [.3, -.42], [0, -.2]]), .09, W, { r: 0 }), .1, .46, 0)].map(g => K.paint(g, W)));
    const lit = K.matInstCol, bright = new THREE.MeshBasicMaterial({ vertexColors: true }); bright.toneMapped = false;
    const S = { ball: 0, disc: 1, star: 2, heart: 3, chip: 4, note: 5, spark: 6 };
    const defs = [[ball, lit, 150], [disc, lit, 120], [star, bright, 110], [heart, lit, 32], [chip, lit, 80], [note, lit, 24], [star, bright, 90]];
    const mesh = defs.map(([g, m, cap]) => {
      const o = new THREE.InstancedMesh(g(), m, cap); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); o.instanceColor.setUsage(THREE.DynamicDrawUsage);
      o.frustumCulled = false; o.count = 0; o.visible = false; o.castShadow = false; o.receiveShadow = false; o.name = 'fx'; scene.add(o); return o;
    });

    // --- pool: one Float32Array, F floats per particle
    const F = 24, A = new Float32Array(MAX * F), kind = new Uint8Array(MAX), shape = new Uint8Array(MAX);
    // 0-2 pos, 3-5 vel, 6-8 rot, 9-11 spin, 12 age, 13 life, 14 size, 15 gravity, 16 drag, 17 floor, 18 bounce, 19-21 colour, 22 phase, 23 sway
    let head = 0, alive = 0; const live = new Uint8Array(MAX);
    const rnd = (a, b) => a + Math.random() * (b - a), pals = {};
    const colours = (name, list) => pals[name] = list.map(h => K.col(h));
    colours('sparkle', ['#fff6d2', '#ffd76a', '#ffe9a6', '#ffffff']); colours('puff', ['#fbeed3', '#f1dcb8', '#fff8e8']); colours('coin', ['#e8ac38', '#f0bd4c', '#dc9c2c']);
    colours('heart', ['#e8513c', '#f58a70', '#ef6a58']); colours('splash', ['#eaf6ee', '#bfe6e0', '#6fc6c4', '#ffffff']); colours('solder', ['#ffb347', '#ffe08a', '#ff7a2e', '#fff3c4']);
    colours('confetti', [P.red, P.yellow, P.mint, P.cream, P.coral, '#3f6ea8', '#8fd0cf']); colours('note', [P.navy, P.red, '#1f7f86', '#d98a1f']);
    const tmp = new THREE.Color(), own = {}; // cached custom colours

    function spawn(sh, x, y, z, vx, vy, vz, life, size, grav, drag, floor, bounce, c, spin, sway) {
      let i = head, tries = 0; while (live[i] && tries++ < 40) i = (i + 1) % MAX; head = (i + 1) % MAX;
      const o = i * F; live[i] = 1; shape[i] = sh;
      A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = vx; A[o + 4] = vy; A[o + 5] = vz;
      A[o + 6] = rnd(0, 6.3); A[o + 7] = rnd(0, 6.3); A[o + 8] = rnd(0, 6.3); A[o + 9] = rnd(-spin, spin); A[o + 10] = rnd(-spin, spin); A[o + 11] = rnd(-spin, spin);
      A[o + 12] = 0; A[o + 13] = life; A[o + 14] = size; A[o + 15] = grav; A[o + 16] = drag; A[o + 17] = floor; A[o + 18] = bounce; A[o + 19] = c.r; A[o + 20] = c.g; A[o + 21] = c.b; A[o + 22] = rnd(0, 6.3); A[o + 23] = sway;
      return i;
    }
    const DEF = { sparkle: 9, puff: 7, coin: 6, heart: 3, splash: 12, confetti: 40, solder: 6, note: 2 };
    function burst(k, x, y, z, o) {
      if (!(k in DEF)) return; const n = Math.min((o && o.n) || DEF[k], 90); let pal = pals[k];
      if (o && o.color) { pal = own[o.color] || (own[o.color] = [K.col(o.color)]); }
      const fl = y > -.3 ? .04 : -9;
      for (let j = 0; j < n; j++) {
        const a = (j + Math.random()) / n * PI2, c = pal[Math.floor(Math.random() * pal.length)], ca = Math.cos(a), sa = Math.sin(a);
        if (k === 'sparkle') { const v = rnd(.5, 1.7); spawn(S.star, x + ca * .22, y + rnd(-.1, .3), z + sa * .22, ca * v, rnd(.8, 2.5), sa * v, rnd(.45, .95), rnd(.13, .27), .6, 2.2, -9, 0, c, 5, 0); }
        else if (k === 'puff') { const z0 = (o && o.s) || 1, v = rnd(.7, 1.6) * z0; spawn(S.ball, x + ca * .15, y + .08 * z0, z + sa * .15, ca * v, rnd(.25, .8) * z0, sa * v, rnd(.38, .7), rnd(.2, .4) * z0, -.3, 3.4, .1, 0, c, 1, 0); }
        else if (k === 'coin') { const v = rnd(.6, 1.7); spawn(S.disc, x, y + .1, z, ca * v, rnd(3.6, 5.4), sa * v, rnd(.75, 1.05), rnd(.25, .32), -13, .5, y > -.3 ? .1 : -9, .42, c, 11, 0); }
        else if (k === 'heart') spawn(S.heart, x + rnd(-.25, .25), y + rnd(0, .2), z + rnd(-.1, .1), rnd(-.25, .25), rnd(.9, 1.5), rnd(-.1, .1), rnd(1, 1.5), rnd(.24, .36), .1, .9, -9, 0, c, 0, .9);
        else if (k === 'splash') { const v = rnd(.5, 1.9); spawn(S.ball, x + ca * .1, y, z + sa * .1, ca * v, rnd(2, 4.6), sa * v, rnd(.5, .85), rnd(.09, .22), -11, .4, -9, 0, c, 2, 0); }
        else if (k === 'confetti') { const v = rnd(.8, 4.2); spawn(Math.random() < .5 ? S.disc : S.chip, x + ca * .1, y, z + sa * .1, ca * v, rnd(4, 8.4), sa * v, rnd(1.7, 2.8), rnd(.15, .27), -7.5, 1.9, fl, .12, c, 8, .8); }
        else if (k === 'solder') { const v = rnd(.5, 2); spawn(S.spark, x, y, z, ca * v, rnd(1, 3), sa * v, rnd(.22, .46), rnd(.06, .13), -9, .3, -9, .4, c, 9, 0); }
        else if (k === 'note') spawn(S.note, x + rnd(-.2, .2), y + rnd(0, .15), z, rnd(-.3, .3), rnd(.8, 1.2), rnd(-.1, .1), rnd(1.1, 1.6), rnd(.3, .4), .05, .6, -9, 0, c, 0, 1.3);
      }
    }

    // --- rings painted on the floor
    const RN = 14, rg = new THREE.InstancedBufferGeometry(), SEG = 44, rv = [], ri = [];
    for (let i = 0; i <= SEG; i++) { const a = i / SEG * PI2; rv.push(Math.cos(a), 0, Math.sin(a), Math.cos(a), 1, Math.sin(a)); if (i < SEG) ri.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rg.setIndex(ri);
    const rA = new THREE.InstancedBufferAttribute(new Float32Array(RN * 4), 4), rC = new THREE.InstancedBufferAttribute(new Float32Array(RN * 4), 4); rA.setUsage(THREE.DynamicDrawUsage); rC.setUsage(THREE.DynamicDrawUsage); rg.setAttribute('iA', rA); rg.setAttribute('iC', rC); rg.instanceCount = 0;
    const rings = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: 'attribute vec4 iA, iC; varying vec4 vC; void main(){ float r = mix(iA.z, iA.w, position.y); vC = iC; gl_Position = projectionMatrix * viewMatrix * vec4(iA.x + position.x * r, .035, iA.y + position.z * r, 1.); }',
      fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor = vC; }' }));
    rings.frustumCulled = false; rings.renderOrder = 3; rings.visible = false; rings.name = 'fx rings'; scene.add(rings);
    const rs = []; for (let i = 0; i < RN; i++) rs.push({ t: 9, x: 0, z: 0, c: new THREE.Color() }); let rh = 0;
    function ring(x, z, color) { const r = rs[rh]; rh = (rh + 1) % RN; r.t = 0; r.x = x; r.z = z; r.c.set(color || P.cream); }

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), cnt = new Int32Array(defs.length);
    const api = {
      burst, ring, get alive() { return alive; },
      update(dt) {
        dt = Math.min(dt, .05); cnt.fill(0); alive = 0;
        for (let i = 0; i < MAX; i++) {
          if (!live[i]) continue; const o = i * F, age = A[o + 12] += dt, life = A[o + 13]; if (age >= life) { live[i] = 0; continue; }
          const k = age / life, sh = shape[i], dr = Math.exp(-A[o + 16] * dt), sway = A[o + 23], ph = A[o + 22];
          A[o + 4] += A[o + 15] * dt; A[o + 3] *= dr; A[o + 5] *= dr; if (A[o + 16] > 1.5) A[o + 4] *= Math.exp(-A[o + 16] * .55 * dt);
          A[o] += (A[o + 3] + sway * Math.sin(age * 5 + ph) * .5) * dt; A[o + 1] += A[o + 4] * dt; A[o + 2] += A[o + 5] * dt;
          const fl = A[o + 17]; let rest = 1;
          if (A[o + 1] < fl && A[o + 4] < 0) { A[o + 1] = fl; A[o + 4] *= -A[o + 18]; A[o + 3] *= .5; A[o + 5] *= .5; if (Math.abs(A[o + 4]) < .5) { A[o + 4] = 0; rest = 0; if (sh === 1 || sh === 4) { A[o + 6] = sh === 1 ? 0 : Math.PI / 2; A[o + 8] = 0; A[o + 9] = A[o + 10] = A[o + 11] = 0; } } }
          A[o + 6] += A[o + 9] * dt * rest; A[o + 7] += A[o + 10] * dt * rest; A[o + 8] += A[o + 11] * dt * rest;
          let sz = A[o + 14];
          if (sh === S.ball) { if (A[o + 15] > -2) sz *= k < .35 ? .5 + 1.5 * (k / .35) : 2 * (1 - (k - .35) / .65); else sz *= Math.min(1, (1 - k) * 2.6); }
          else if (sh === S.star) sz *= Math.sin(Math.min(1, k * 1.05) * Math.PI) * (.75 + .25 * Math.sin(age * 22 + ph));
          else if (sh === S.heart || sh === S.note) { const u = Math.min(1, age / .22) - 1; sz *= (1 + u * u * (2.9 * u + 1.9)) * Math.min(1, (1 - k) * 4); }
          else sz *= Math.min(1, age * 14) * Math.min(1, (1 - k) * 4.5);
          if (sz <= .002) sz = .002;
          const mi = sh, m = mesh[mi], j = cnt[mi]; alive++; if (j >= defs[mi][2]) continue; cnt[mi]++;
          p.set(A[o], A[o + 1], A[o + 2]); s.set(sz, sz, sz);
          if (sh === S.heart || sh === S.note) e.set(-.75, .42, Math.sin(age * 4 + ph) * .28); // lean back to face the camera
          else if (sh === S.star) e.set(-.8, .42, A[o + 8]);
          else e.set(A[o + 6], A[o + 7], A[o + 8]);
          if (sh === S.ball && A[o + 15] < -2) { const st = 1 + Math.min(1.1, Math.abs(A[o + 4]) * .22); s.set(sz / Math.sqrt(st), sz * st, sz / Math.sqrt(st)); e.set(0, 0, 0); }
          m4.compose(p, q.setFromEuler(e), s); m4.toArray(m.instanceMatrix.array, j * 16); const c = m.instanceColor.array; c[j * 3] = A[o + 19]; c[j * 3 + 1] = A[o + 20]; c[j * 3 + 2] = A[o + 21];
        }
        for (let i = 0; i < mesh.length; i++) { const m = mesh[i], n = cnt[i]; m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
        let n = 0; for (let i = 0; i < RN; i++) { const r = rs[i]; if (r.t > .62) continue; r.t += dt; const k = Math.min(1, r.t / .62), o = 1 - Math.pow(1 - k, 3), R = .35 + o * 1.25, w = .26 * (1 - k * k) + .015; const a = n * 4; rA.array[a] = r.x; rA.array[a + 1] = r.z; rA.array[a + 2] = R - w; rA.array[a + 3] = R; rC.array[a] = r.c.r; rC.array[a + 1] = r.c.g; rC.array[a + 2] = r.c.b; rC.array[a + 3] = .95 * Math.min(1, (1 - k) * 3); n++; }
        rg.instanceCount = n; rings.visible = n > 0; if (n) { rA.needsUpdate = true; rC.needsUpdate = true; }
      },
    };
    SS._fx = api; // the world borrows this for fish splashes and falling-plank dust
    return api;
  };
})();
