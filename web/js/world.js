/* Salt & Solder: the harbour. A toy theatre of sawn and painted boards: sea, pier, hills, lighthouse, ferry, sky and light.
   SS.createWorld({ scene, renderer, quality }) -> { update, openZone, relight, setQuality, sun, night, ... }
   Everything static is merged; planks, props and garlands arrive through one small vertex shader; the sea is a set of instanced wave boards culled by hand.
   Material rule (three r149): a material is used for plain meshes, OR instanced meshes, OR instanced meshes with colours. Never mixed. */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};
  if (typeof THREE === 'undefined') return;
  const K = SS.kit, D = SS.data, P = SS.palette, col = K.col, at = K.at, PI = Math.PI;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

  // ---------------------------------------------------------------- colour helpers (all in hex; K.col turns hex into paint)
  const un = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hx = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  const mixH = (a, b, t) => { const A = un(a), B = un(b); return hx(A.map((v, i) => lerp(v, B[i], t))); };
  const tone = (a, k) => k < 0 ? mixH(a, '#2a2530', -k) : mixH(a, '#fff6e6', k);

  // ---------------------------------------------------------------- cheap geometry
  const S2 = [-1, 1];
  const rawGeo = (p, n, ix, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g; };
  // Chamfered box: 44 triangles (30 with `open`, which drops the unseen underside).
  const cbox = (w, h, d, hex, o = {}) => {
    const r = Math.min(o.r ?? .04, w / 2.2, h / 2.2, d / 2.2), X = w / 2, Y = h / 2, Z = d / 2, p = [], n = [], ix = [];
    for (const x of S2) for (const y of S2) for (const z of S2) { p.push(x * X, y * (Y - r), z * (Z - r), x * (X - r), y * Y, z * (Z - r), x * (X - r), y * (Y - r), z * Z); n.push(x, 0, 0, 0, y, 0, 0, 0, z); }
    const V = (a, b, c, k) => ((a > 0) * 4 + (b > 0) * 2 + (c > 0)) * 3 + k;
    const poly = (...v) => {
      const [a, b, c] = v.slice(0, 3).map(i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]), u = b.map((t, i) => t - a[i]), q = c.map((t, i) => t - a[i]);
      const N = [u[1] * q[2] - u[2] * q[1], u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]]; if (N[0] * (a[0] + b[0] + c[0]) + N[1] * (a[1] + b[1] + c[1]) + N[2] * (a[2] + b[2] + c[2]) < 0) v.reverse();
      for (let i = 1; i < v.length - 1; i++) ix.push(v[0], v[i], v[i + 1]);
    };
    for (const s of S2) { poly(V(s, -1, -1, 0), V(s, 1, -1, 0), V(s, 1, 1, 0), V(s, -1, 1, 0)); if (s > 0 || !o.open) poly(V(-1, s, -1, 1), V(1, s, -1, 1), V(1, s, 1, 1), V(-1, s, 1, 1)); poly(V(-1, -1, s, 2), V(1, -1, s, 2), V(1, 1, s, 2), V(-1, 1, s, 2)); }
    for (const a of S2) for (const b of S2) {
      if (a > 0 || !o.open) { poly(V(-1, a, b, 1), V(1, a, b, 1), V(1, a, b, 2), V(-1, a, b, 2)); poly(V(b, a, -1, 1), V(b, a, 1, 1), V(b, a, 1, 0), V(b, a, -1, 0)); for (const c of S2) poly(V(b, a, c, 0), V(b, a, c, 1), V(b, a, c, 2)); }
      poly(V(a, -1, b, 0), V(a, 1, b, 0), V(a, 1, b, 2), V(a, -1, b, 2));
    }
    return K.paint(rawGeo(p, n, ix), hex, o.top);
  };
  const flatGeo = (tris, hex) => { // tris: flat list of [x,y,z] in threes, flat shaded
    const p = [], n = []; for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]], u = b.map((t, j) => t - a[j]), v = c.map((t, j) => t - a[j]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...N) || 1; for (const q of [a, b, c]) { p.push(...q); n.push(N[0] / l, N[1] / l, N[2] / l); } }
    return K.paint(rawGeo(p, n, [...Array(p.length / 3).keys()]), hex);
  };
  const quadTris = (a, b, c, d) => [a, b, c, a, c, d];
  const gable = (w, h, d, hex) => { const x = w / 2, z = d / 2, A = [-x, 0, z], B = [x, 0, z], C = [x, h, 0], E = [-x, h, 0], F = [-x, 0, -z], G = [x, 0, -z]; return flatGeo([...quadTris(A, B, C, E), ...quadTris(G, F, E, C), B, G, C, F, A, E], hex); }; // ridge along x
  const block = (w, h, d, hex, top) => K.paint(new THREE.BoxGeometry(w, h, d), hex, top), spike = (r, h, hex, top) => K.paint(new THREE.ConeGeometry(r, h, 7), hex, top);
  const pole = (r, h, hex, seg = 9, top) => K.lathe([[r, 0], [r, h - r * .35], [r * .65, h], [0, h]], hex, { seg, top });
  const orb = (r, hex, d = 1) => { const g = new THREE.IcosahedronGeometry(r, d), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return K.paint(g, hex); };
  // A sawn board with a star-shaped outline [[x,z]..], pale sawn edge, painted top.
  const board = (pts, cx, cz, y0, y1, top, edge, side, b = .1) => {
    const n = pts.length, p = [cx, y1, cz], N = [0, 1, 0], ix = [], T = col(top), E = col(edge), S = col(side), SD = col(tone(side, -.35)), c = [T.r, T.g, T.b];
    const add = (x, y, z, a, b2, d, C) => { p.push(x, y, z); const l = Math.hypot(a, b2, d); N.push(a / l, b2 / l, d / l); c.push(C.r, C.g, C.b); };
    for (let i = 0; i < n; i++) {
      const [x, z] = pts[i], q = pts[(i + 1) % n], w = pts[(i + n - 1) % n]; let ox = q[1] - w[1], oz = -(q[0] - w[0]); const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l; const ix2 = cx + x - ox * b, iz = cz + z - oz * b;
      add(ix2, y1, iz, 0, 1, 0, T); add(ix2, y1, iz, ox * .3, 1, oz * .3, E); add(cx + x, y1 - b, cz + z, ox, .3, oz, E); add(cx + x, y1 - b, cz + z, ox, 0, oz, S); add(cx + x, y0, cz + z, ox, 0, oz, SD);
    }
    for (let i = 0; i < n; i++) { const a = 1 + i * 5, d = 1 + ((i + 1) % n) * 5; ix.push(0, d, a, a + 1, d + 1, a + 2, d + 1, d + 2, a + 2, a + 3, d + 3, a + 4, d + 3, d + 4, a + 4); }
    return rawGeo(p, N, ix, c);
  };
  const wobble = (a, ph, wob) => 1 + wob * (Math.sin(a * 2 + ph) * .55 + Math.sin(a * 3 + ph * 2.3) * .35 + Math.sin(a * 5 + ph * 1.7) * .22);
  const blobAt = (r, a, ph, wob, sx = 1, sz = 1) => { const k = wobble(a, ph, wob); return [Math.cos(a) * r * k * sx, Math.sin(a) * r * k * sz]; };
  const blob = (r, n, ph, wob = .13, sx = 1, sz = 1) => Array.from({ length: n }, (_, i) => blobAt(r, i / n * PI * 2, ph, wob, sx, sz)), circle = (r, n = 18) => blob(r, n, 0, 0);
  const hull = (bow, stern, w, n, k = 1, p = .8, q = .42) => Array.from({ length: n }, (_, i) => { const a = i / n * PI * 2, c = Math.cos(a), s = Math.sin(a); return [(c > 0 ? bow * Math.pow(c, p) : -stern * Math.pow(-c, q)) * k, Math.sign(s) * w * Math.pow(Math.abs(s), c > 0 ? p : q) * k]; });
  const hang = (a, b, sag, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]); } return o; };
  const idx = g => g.index ? g.index.array : [...Array(g.attributes.position.count).keys()];

  // ---------------------------------------------------------------- shared shader pieces
  const time = { value: 0 }, night = { value: 0 };
  const ARRIVE = `
    attribute vec4 aAn; attribute vec4 aPl; uniform float uT; uniform float uTime;
    float bnc(float t){ if(t<.3636) return 7.5625*t*t; if(t<.7273){ t-=.5455; return 7.5625*t*t+.75; } if(t<.9091){ t-=.8182; return 7.5625*t*t+.9375; } t-=.9545; return 7.5625*t*t+.984375; }
    float popi(float t){ t-=1.; return 1.+t*t*(3.1*t+2.1); }
    void place(inout vec3 p){
      if (aPl.z < .5 && aPl.w > 0.) { p.z += sin(uTime*2.7 + p.x*1.7 + p.y)*.15*aPl.w; p.y += sin(uTime*3.3 + p.x*2.3)*.05*aPl.w; }
      float q = clamp((uT - aAn.z)/(aAn.w < .5 ? .6 : .55), 0., 1.);
      if (q < 1.) { vec3 v = vec3(aAn.x, 0., aAn.y);
        if (aAn.w < .5) { if (q <= 0.) p = v + vec3(0.,-5.,0.); else { p.y += (1.-bnc(q))*4.4; p.y += (p.x+p.z-v.x-v.z)*.12*(1.-q)*(1.-q); } }
        else { float s = q <= 0. ? 0. : popi(q); p = v + (p-v)*s; } }
    }`;
  const arrive = (s, uT) => { s.uniforms.uT = uT; s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + ARRIVE).replace('#include <begin_vertex>', '#include <begin_vertex>\nplace(transformed);'); };
  // Draw one sheet of timber for all the decks. Long fibres bend around little oval knots.
  // A separate seed keeps the rest of the harbour unchanged. Mipmaps soften distant grain.
  let timber;
  function makeTimber() {
    const cv = document.createElement('canvas'), c = cv.getContext('2d'), rand = SS.rng(741);
    cv.width = 1024; cv.height = 256; c.fillStyle = '#808080'; c.fillRect(0, 0, cv.width, cv.height);
    const knots = [[115, 115], [263, 58], [370, 187], [545, 100], [712, 202], [825, 55], [940, 145]];
    c.lineCap = 'round';
    for (let i = 0; i < 840; i++) {
      const start = rand() * 1190 - 180, end = start + 16 + rand() * 180, y = rand() * 270 - 7;
      c.strokeStyle = rand() < .6 ? '#131313' : '#ffffff'; c.globalAlpha = .09 + rand() * .32;
      c.lineWidth = i % 3 ? .6 + rand() * 1.5 : 2 + rand() * 3; c.beginPath();
      for (let x = start; x < end; x += 6) {
        let v = y + 2 * Math.sin(x * .032 + y * .043) + 3 * Math.sin(x * .014 - y * .09);
        for (const [kx, ky] of knots) {
          const dx = (x - kx) / 46, dy = (v - ky) / 16;
          if (dx * dx + dy * dy < 1) v += Math.sign(dy) * 9 * (1 - dx * dx - dy * dy);
        }
        c.lineTo(x, v);
      }
      c.stroke();
    }
    for (const [x, y] of knots) {
      const tilt = rand() * .18 - .09;
      for (let i = 3; i > 0; i--) {
        c.globalAlpha = .36; c.fillStyle = i === 2 ? '#ededed' : '#303030';
        c.beginPath(); c.ellipse(x, y, i * 5, i * 2.2, tilt, 0, 2 * PI); c.fill();
      }
    }
    return new THREE.CanvasTexture(cv);
  }

  // Each plank samples its own patch of the timber. Props keep their painted finish.
  const pierMat = uT => {
    const m = K.mat.clone(); m.customProgramCacheKey = () => 'sns-pier';
    m.onBeforeCompile = s => {
      K.mat.onBeforeCompile(s); arrive(s, uT);
      s.uniforms.uTimber = { value: timber || (timber = makeTimber()) };
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec4 vPl; varying float vSd;\nvoid main() {\nvPl = aPl; vSd = fract(sin(dot(aAn.xy, vec2(12.9898,78.233)))*4375.85);');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec4 vPl; varying float vSd; uniform sampler2D uTimber;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
        if (vPl.z > .5) {
          vec2 woodUV = vec2(vPl.x * .088 + .31 * vSd, vPl.y * .34 + .15 + .7 * fract(vSd * 37.));
          float grain = texture2D(uTimber, woodUV).r - .5;
          float e = min(vPl.w*.5 - abs(vPl.y), min(vPl.x, vPl.z - vPl.x));
          diffuseColor.rgb *= vec3(.96) + vec3(.85,1.,1.15) * grain;
          diffuseColor.rgb *= 1. + .13 * (1. - smoothstep(.0,.085,e));
          vec2 nl = vec2(min(vPl.x, vPl.z - vPl.x) - .17, abs(vPl.y) - vPl.w*.25);
          diffuseColor.rgb *= .54 + .46 * smoothstep(.028,.046,length(nl));
        }`);
    }; return m;
  };
  const pierDepth = uT => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => 'sns-pier-depth'; m.onBeforeCompile = s => arrive(s, uT); return m; };
  // Collects painted parts and how each one arrives: fall() drops from above and bounces, prop() pops up from the deck. sway(x,y,z) lets cloth flutter.
  const Batch = () => {
    const L = []; return {
      prop(g, px = 0, pz = 0, delay = 0, sway = null) { for (const a of Array.isArray(g) ? g.flat(9) : [g]) L.push([a, px, pz, delay, 1, null, sway]); return this; },
      fall(g, px = 0, pz = 0, delay = 0, pl = null) { L.push([g, px, pz, delay, 0, pl, null]); return this; },
      build() {
        let v = 0, n = 0; for (const [g] of L) { v += g.attributes.position.count; n += idx(g).length; }
        const A = [3, 3, 3, 4, 4].map(k => new Float32Array(v * k)), I = v > 65535 ? new Uint32Array(n) : new Uint16Array(n); let a = 0, b = 0;
        for (const [g, px, pz, delay, kind, pl, sway] of L) {
          if (!g.attributes.color) K.paint(g, '#ffffff'); const p = g.attributes.position, c = p.count, J = idx(g); A[0].set(p.array, a * 3); A[1].set(g.attributes.normal.array, a * 3); A[2].set(g.attributes.color.array, a * 3);
          for (let i = 0; i < c; i++) { const k = (a + i) * 4, x = p.getX(i), y = p.getY(i), z = p.getZ(i); A[3][k] = px; A[3][k + 1] = pz; A[3][k + 2] = delay; A[3][k + 3] = kind; if (pl) { A[4][k] = pl.ax ? x - pl.x0 : z - pl.z0; A[4][k + 1] = pl.ax ? z - pl.c : x - pl.c; A[4][k + 2] = pl.len; A[4][k + 3] = pl.wid; } else if (sway) A[4][k + 3] = Math.max(0, sway(x, y, z)); }
          for (let i = 0; i < J.length; i++) I[b++] = J[i] + a; a += c; g.dispose();
        }
        const m = new THREE.BufferGeometry(); ['position', 'normal', 'color', 'aAn', 'aPl'].forEach((k, i) => m.setAttribute(k, new THREE.BufferAttribute(A[i], i < 3 ? 3 : 4))); m.setIndex(new THREE.BufferAttribute(I, 1)); return m;
      },
    };
  };

  // ---------------------------------------------------------------- the day. Sky colours are what you see on screen; light colours are paint.
  const KEYS = [
    // when  sky top    sky mid    horizon    key light  power fill sky   fill floor power night
    [0.000, '#4b9fcb', '#a4d3d6', '#ffd8a0', '#ffbf78', 2.05, '#bfe0f0', '#c8905c', .60, 0],
    [0.090, '#449fd0', '#9ad5df', '#fbe5bf', '#ffd59a', 2.05, '#c4e6f4', '#c8986a', .62, 0],
    [0.300, '#3a99d0', '#8fd2e6', '#dff0ea', '#ffe9c2', 2.05, '#c8e9f8', '#c79c72', .64, 0],
    [0.480, '#469bcd', '#a6d6dc', '#fbe2b2', '#ffdba0', 2.05, '#c4e4f0', '#c8956a', .62, 0],
    [0.590, '#5b83bd', '#efc398', '#ffc57e', '#ffb062', 2.0, '#c9cfe4', '#cc8658', .60, .05],
    [0.660, '#4f5a9c', '#ee8c76', '#ffa65c', '#ff9458', 1.8, '#c0b2dc', '#cc7e5c', .68, .22],
    [0.710, '#33417e', '#a0658f', '#f09a78', '#ff8468', 1.0, '#aeaae2', '#b88684', .92, .55],
    [0.745, '#21356a', '#55659a', '#a78ba4', '#ff8468', 0, '#9aaee8', '#8e80a2', .98, .88],
    [0.790, '#152850', '#2b4d80', '#527aa2', '#b4ccff', .62, '#7da0dc', '#5f6590', .43, 1],
    [0.900, '#152850', '#2b4d80', '#527aa2', '#b4ccff', .62, '#7da0dc', '#5f6590', .43, 1],
    [0.935, '#2b3f78', '#7d77a2', '#e6a698', '#ff9a78', 0, '#a8b2e4', '#9c829a', 1.0, .7],
    [0.970, '#4877b4', '#dba898', '#ffc08c', '#ffa574', 1.3, '#bcc8e6', '#c08a70', .78, .2],
    [1.000, '#4b9fcb', '#a4d3d6', '#ffd8a0', '#ffbf78', 2.05, '#bfe0f0', '#c8905c', .60, 0],
  ];
  const KC = KEYS.map(k => ({ p: k[0], top: new THREE.Color(k[1]), mid: new THREE.Color(k[2]), low: new THREE.Color(k[3]), key: col(k[4]), kI: k[5], hs: col(k[6]), hg: col(k[7]), hI: k[8], n: k[9] }));
  const AZ_SUN = [[-.065, 98, 13], [0, 113, 30], [.09, 128, 39], [.3, 172, 50], [.48, 212, 41], [.59, 234, 29], [.66, 246, 21], [.75, 252, 13]], AZ_MOON = [[.745, 136, 42], [.935, 160, 46]]; // when, compass bearing, height

  // The painted sky as a function, shared by the dome and by the fog of everything far away, so sea and hills melt into exactly the sky behind them.
  const SKY = `uniform vec3 uTop,uMid,uLow,uSun,uGlow;
    vec3 skyCol(vec3 d, float w){
      float h = d.y, a = dot(d,uSun), r = a < 0. ? 9. : length(d-uSun*a), ring = 0.; vec3 c = mix(uLow, uMid, smoothstep(.0,.17,h)); c = mix(c, uTop, smoothstep(.1,.6,h));
      for (int i = 0; i < 6; i++) { float ri = .098 + .062*float(i) + .007*float(i*i); ring += smoothstep(ri+w, ri-w, r)*(1.-.12*float(i)); }
      return c + uGlow*(ring*.036 + .3*exp(-r*r*14.));
    }`;

  SS.createWorld = function ({ scene, renderer, quality = 'high' }) {
    const rng = SS.rng(23), R = (a, b) => a + (b - a) * rng(), pick = a => a[Math.floor(rng() * a.length)];
    const root = new THREE.Group(); root.name = 'world'; scene.add(root);
    let low = quality === 'low', lit = false, first = true, T = 0, promX = 8; const open = { A: true, B: false, C: false };
    const add = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !!o.cast; m.receiveShadow = o.receive !== false; if (o.name) m.name = o.name; (o.to || root).add(m); return m; };

    // ============================================================== SKY (one draw: gradient, painted sun with rings and rays, moon, stars)
    const cU = () => ({ value: new THREE.Color() }), skyU = { uTop: cU(), uMid: cU(), uLow: cU(), uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, uGlow: cU(), uDisc: cU(), uRay: cU(), uNight: night, uTime: time };
    const skyFog = s => { // fog that lands on the sky behind each point
      for (const k of ['uTop', 'uMid', 'uLow', 'uSun', 'uGlow']) s.uniforms[k] = skyU[k];
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFd;').replace('#include <fog_vertex>', '#include <fog_vertex>\n vec4 fW = vec4(transformed,1.);\n#ifdef USE_INSTANCING\n fW = instanceMatrix*fW;\n#endif\n vFd = (modelMatrix*fW).xyz - cameraPosition;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFd;\n' + SKY).replace('#include <fog_fragment>', 'float fF = smoothstep(fogNear, fogFar, vFogDepth); if (fF > .002) gl_FragColor.rgb = mix(gl_FragColor.rgb, skyCol(normalize(vec3(vFd.x, max(vFd.y,0.), vFd.z)), .004), fF);');
    };
    const farMat = () => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = skyFog; return m; }, matFar = farMat(), matFarInst = farMat(); // backdrop paint: no fine grain, so nothing shimmers in the distance
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w*.999995, p.w); }',
      fragmentShader: `varying vec3 vD; uniform vec3 uMoon,uDisc,uRay; uniform float uNight,uTime; ${SKY}
        float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        void main(){
          vec3 d = normalize(vD); float h = d.y;
          // sun: painted rings, a wheel of rays, a two-tone disc
          vec3 rt = normalize(cross(vec3(0.,1.,0.), uSun)), up = cross(uSun, rt); vec2 q = vec2(dot(d,rt), dot(d,up)); float r = length(q) + (dot(d,uSun) < 0. ? 9. : 0.), w = fwidth(r)*.9 + 1e-5; vec3 c = skyCol(d, w);
          float an = atan(q.y,q.x) + uTime*.03, tw = abs(fract(an/6.2831853*18.)-.5)*2., rr = mix(.058,.084,tw), aw = w*2.2, sh = length(q-vec2(-.0035,-.0055));
          c = mix(c, uRay*.86, smoothstep(aw,-aw, sh-rr)*.6); c = mix(c, uRay, smoothstep(aw,-aw, r-rr));
          c = mix(c, uLow, smoothstep(w,-w, r-.0565)); c = mix(c, uRay*.93, smoothstep(w,-w, r-.0505)); c = mix(c, uDisc, smoothstep(w,-w, length(q-vec2(.0012,.002))-.0465));
          // moon: a sawn crescent
          vec3 r2 = normalize(cross(vec3(0.,1.,0.), uMoon)), u2 = cross(uMoon, r2); vec2 m = vec2(dot(d,r2), dot(d,u2)); float ml = length(m) + (dot(d,uMoon) < 0. ? 9. : 0.), mw = fwidth(ml)+1e-5;
          c += vec3(.36,.44,.62)*uNight*(.42*exp(-ml*ml*60.) + .035*(smoothstep(.115+mw,.115-mw,ml)+smoothstep(.175+mw,.175-mw,ml)));
          float cr = smoothstep(mw,-mw,ml-.05)*smoothstep(-mw,mw,length(m-vec2(-.021,.013))-.043);
          c = mix(c, vec3(1.,.955,.82), cr*smoothstep(.25,.8,uNight));
          // stars: little four-point cut-outs
          if (uNight > .01 && h > .0) { vec2 g = vec2(atan(d.x,-d.z)*13., asin(h)*15.), id = floor(g); float k = h1(id); vec2 f = fract(g)-.5-(vec2(h1(id+3.),h1(id+7.))-.5)*.55; f.x *= cos(asin(h));
            float s = pow(abs(f.x),.62)+pow(abs(f.y),.62), sz = mix(.11,.25,h1(id+11.)), sw = fwidth(s)*.8; c = mix(c, vec3(1.,.95,.8), step(.56,k)*smoothstep(sw,-sw,s-sz)*uNight*(.65+.35*sin(uTime*(1.+k)+k*40.))*smoothstep(.03,.12,h)*step(.09,ml)); }
          gl_FragColor = vec4(c, 1.);
        }` }));
    sky.frustumCulled = false; sky.renderOrder = 20; sky.name = 'sky'; root.add(sky);

    // ============================================================== LIGHT
    const sun = new THREE.DirectionalLight('#ffffff', 1); sun.castShadow = true; sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .022; sun.shadow.camera.near = 1; sun.shadow.camera.far = 130; root.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', .6); root.add(hemi);
    scene.fog = new THREE.Fog('#ffffff', 60, 230);

    // ============================================================== SEA
    const TILE = 20, LEAN = .9, cL = Math.cos(LEAN), sL = Math.sin(LEAN);
    const waveTile = (n, per, amp, foam, skew, seed, pw = .7) => { // a long leaning board with a scalloped, foam-painted top
      const r = SS.rng(seed), cut = [0]; for (let j = 1; j < n; j++) cut.push((j + (r() - .5) * .36) * TILE / n); cut.push(TILE); const hi = cut.map(() => .78 + r() * .44), p = [], N = [], c = [], f = [], ix = []; let k = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i <= per; i++) {
        if (i === per && j < n - 1) continue; const u = i / per, x = lerp(cut[j], cut[j + 1], u), s = Math.pow(Math.max(0, Math.sin(PI * Math.pow(u, skew))), pw), top = .34 + amp * hi[j] * s, fw = foam * (.72 + .28 * s);
        [[-.8, .5, 0, 0], [top - fw, 1.03, 0, .12], [top - fw, 1, 1, .1], [top, 1, 1, .85]].forEach(([v, sh, fo, up]) => { p.push(x, v * cL, -v * sL); const ny = sL + up * cL, nz = cL - up * sL, l = Math.hypot(ny, nz); N.push(0, ny / l, nz / l); c.push(sh, sh, sh); f.push(fo); });
        if (k) { const a = (k - 1) * 4, b = k * 4; ix.push(a, b, b + 1, a, b + 1, a + 1, a + 2, b + 2, b + 3, a + 2, b + 3, a + 3); } k++;
      }
      const g = rawGeo(p, N, ix, c); g.setAttribute('aFoam', new THREE.Float32BufferAttribute(f, 1)); return g;
    };
    const seaU = { uGlint: { value: new THREE.Color(0, 0, 0) }, uSunXZ: { value: new THREE.Vector2(0, -1) }, uTime: time, uFoam: { value: col(P.foam) } };
    const matWave = new THREE.MeshLambertMaterial({ vertexColors: true }); matWave.onBeforeCompile = s => { // only ever used with instance colours
      Object.assign(s.uniforms, seaU); skyFog(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFoam; attribute vec2 aRow; varying float vFoam; varying vec3 vWv; varying float vGl; uniform vec2 uSunXZ; uniform vec3 uFoam;')
        .replace('#include <color_vertex>', '#ifdef USE_INSTANCING_COLOR\n vColor = color * mix(instanceColor, mix(instanceColor*1.5+vec3(.03,.05,.05), uFoam, aRow.x), aFoam);\n#else\n vColor = color;\n#endif\n vFoam = aFoam; vWv = vec3(position.x, position.y*1.6, aRow.y);')
        .replace('#include <project_vertex>', '#include <project_vertex>\n vGl = 0.;\n#ifdef USE_INSTANCING\n vec3 wP = (modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vec2 tD = wP.xz - cameraPosition.xz; float dS = length(tD); vGl = pow(max(dot(tD/dS, uSunXZ),0.), 210.)*smoothstep(26.,90.,dS);\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vFoam; varying vec3 vWv; varying float vGl; uniform vec3 uGlint; uniform float uTime;
          float hw(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x); } float nw(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hw(i),hw(i+vec2(1,0)),f.x),mix(hw(i+vec2(0,1)),hw(i+vec2(1,1)),f.x),f.y); }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= .93 + .15*nw(vec2(vWv.x*.62 + vWv.z*37., vWv.y*10. + vWv.x*.12)) - .03*vFoam;')
        .replace('#include <output_fragment>', 'outgoingLight += uGlint*vGl*(.14 + .95*vFoam)*(.7+.3*sin(uTime*2.2+vWv.x*2.6+vWv.z*19.));\n#include <output_fragment>');
    };
    const seaBase = add(K.paint(new THREE.CircleGeometry(400, 40).rotateX(-PI / 2), P.seaDeep), matFar, { name: 'sea base', receive: false }); seaBase.position.set(20, -1.72, 0);
    const TEAL = ['#0f5b6b', '#14707c', '#1b8590', '#2a9aa0', '#45b1ae'].map(col), rows = [], LOD = 52;
    { // rows march north and south; far ones are larger. Calm, darker, barely frilled boards lie next to the decks.
      const row = (z, s, i) => {
        const calm = z > -10.6 && z < 13, w = Math.sin(i * .82) * 1.25 + Math.sin(i * .31 + 1) * .8;
        rows.push({ z, s, y: -1.02 - .34 * (s - 1), v: calm ? 2 : i % 2, tint: clamp(Math.round((calm ? 1.35 : 1.9) + w * (calm ? .75 : 1)), 0, 4), foam: calm ? .3 + .16 * (i % 3) : .62 + .19 * (i % 3), ph: i * 2.4, w1: .42 + .13 * ((i * 7) % 5) / 5, w2: .7 + .1 * (i % 4), slide: calm ? .4 : .85 * s, bob: calm ? .03 : .06 * s, x0: Math.abs(z) < 14 ? -42 : -78 - 20 * s, x1: s > 1 ? 150 + 60 * s : 150, seed: (i * .618) % 1 });
      };
      let z = 40, i = 0; while (z > -34) { row(z, 1, i++); z -= 1.2; } let s = 1.15; while (z > -150) { row(z, s, i++); z -= 1.2 * s; s = Math.min(s + .09, 3.6); }
    }
    const waves = [[8, 10, .34, .1, 1.25, 3, 300], [6, 12, .4, .11, .8, 8, 300], [6, 10, .16, .075, 1.1, 5, 300], [8, 4, .34, .1, 1.25, 3, 520], [6, 5, .4, .11, .8, 8, 520], [6, 4, .16, .075, 1.1, 5, 300]].map(([n, per, amp, foam, skew, seed, cap]) => {
      const g = waveTile(n, per, amp, foam, skew, seed), m = new THREE.InstancedMesh(g, matWave, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); const rw = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); g.setAttribute('aRow', rw);
      for (const a of [m.instanceMatrix, m.instanceColor, rw]) a.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.name = 'waves'; root.add(m); return { m, M: m.instanceMatrix, C: m.instanceColor, W: rw, cap };
    });
    const zoneT = { A: { value: 99 }, B: { value: 0 }, C: { value: 0 }, F: { value: 0 } };
    const frus = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), cnt = new Int32Array(6), cam = { x: 0, y: 16, z: 20, pitch: .87, dx: -.42, dz: -.9, seen: false };
    const hidden = (a, b, z) => { // wholly under a finished deck?
      if (z > 7.4 && z < 8.2) return a > -33 && b < promX; if (z < -5.6 || z > 5) return false; const x1 = open.C && zoneT.C.value > 3 ? 40 : open.B && zoneT.B.value > 3 ? 24 : 8; return a > -9.5 && b < x1 - .5;
    };
    const drawSea = camera => {
      const e = camera.matrixWorld.elements, hl = Math.hypot(e[8], e[10]) || 1; cam.x = e[12]; cam.y = e[13]; cam.z = e[14]; cam.dx = -e[8] / hl; cam.dz = -e[10] / hl; cam.pitch = Math.asin(clamp(e[9], -1, 1)); cam.seen = true;
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frus.setFromProjectionMatrix(pm); cnt.fill(0);
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]; if (low && r.s > 1 && i % 2) continue; const s = low && r.s > 1 ? r.s * 1.9 : r.s, len = TILE * s, dx = r.slide * Math.sin(T * r.w1 + r.ph), y = r.y + r.bob * Math.sin(T * r.w2 + r.ph * 1.7);
        for (let x = r.x0 - r.seed * 7; x < r.x1; x += len) {
          const X = x + dx; if (hidden(X, X + len, r.z)) continue; sph.center.set(X + len / 2, y, r.z); sph.radius = len * .5 + s; if (!frus.intersectsSphere(sph)) continue;
          const d = Math.hypot(clamp(cam.x, X, X + len) - cam.x, r.z - cam.z), w = r.v + (d > (low ? 30 : LOD) ? 3 : 0), W = waves[w], j = cnt[w]; if (j >= W.cap) continue; cnt[w]++;
          const a = W.M.array, k = j * 16; a[k] = a[k + 5] = a[k + 10] = s; a[k + 12] = X; a[k + 13] = y; a[k + 14] = r.z; a[k + 15] = 1; const c = TEAL[r.tint], C = W.C.array; C[j * 3] = c.r; C[j * 3 + 1] = c.g; C[j * 3 + 2] = c.b; W.W.array[j * 2] = r.foam; W.W.array[j * 2 + 1] = r.seed;
        }
      }
      for (let i = 0; i < 6; i++) { const W = waves[i], n = cnt[i]; W.m.count = n; W.m.visible = n > 0; if (n) { W.M.needsUpdate = W.C.needsUpdate = W.W.needsUpdate = true; W.M.updateRange.count = n * 16; W.C.updateRange.count = n * 3; W.W.updateRange.count = n * 2; } }
    };
    const prevHook = scene.onBeforeRender; scene.onBeforeRender = function (r, s, camera, t) { if (prevHook) prevHook.call(scene, r, s, camera, t); drawSea(camera); }; // runs just before three gathers the scene, so culling matches this very frame

    // ============================================================== THE PIER
    const X1 = { A: 8, B: 24, C: 40 }, PR = D.PROM;
    const bulbs = [], pools = [], glassParts = [], pane = (g, thr) => { glassParts.push([g, thr]); }; // bulbs: {x,y,z,r,hex,grp,delay}
    const HONEY = ['#e0a059', '#dd9a52', '#e4a963', '#d8944c', '#e2a45c'], SAND = ['#cdab78', '#caa46e', '#d1b183', '#c79e68'], MINT = ['#68988d', '#629386', '#6f9c94', '#5c8e80'], WALK = ['#cf9155', '#c8884c', '#d59a60', '#cc8c50'];
    // Lay a floor of planks. dir 'x' or 'z' is the way the planks run; `when(x,z)` is each plank's arrival.
    const lay = (B, x0, x1, z0, z1, dir, W, cols, when, cuts) => {
      const ax = dir === 'x', a0 = ax ? x0 : z0, a1 = ax ? x1 : z1, b0 = ax ? z0 : x0, b1 = ax ? z1 : x1, n = Math.round((b1 - b0) / W), w = (b1 - b0) / n; let last = '';
      for (let i = 0; i < n; i++) {
        const c = b0 + (i + .5) * w, js = [a0]; if (cuts) { let p = a0 + cuts * (.35 + .65 * ((i * .618 + .2) % 1)); while (p < a1 - 1.6) { js.push(p); p += cuts * R(.85, 1.15); } } js.push(a1);
        for (let j = 0; j < js.length - 1; j++) {
          const p0 = js[j] + .025, len = js[j + 1] - js[j] - .05, pc = p0 + len / 2; let hex = pick(cols); if (hex === last) hex = pick(cols); last = hex; hex = tone(hex, R(-.05, .05));
          const g = cbox(ax ? len : w - .055, .2, ax ? w - .055 : len, hex, { r: .035, open: true }), x = ax ? pc : c, z = ax ? c : pc; at(g, x, -.1 - rng() * .012, z);
          B.fall(g, x, z, when(x, z), { ax, x0: ax ? p0 : 0, z0: ax ? 0 : p0, c, len, wid: w - .055 });
        }
      }
    };
    const RIM = '#7a4a30', RIMT = '#8d5a3a';
    const beam = (B, x0, x1, z0, z1, d = 0, y = -.2, h = .36) => B.fall(at(cbox(x1 - x0, h, z1 - z0, RIM, { r: .05, top: RIMT }), (x0 + x1) / 2, y, (z0 + z1) / 2), (x0 + x1) / 2, (z0 + z1) / 2, d);
    const under = (B, x0, x1, z0, z1, d = 0) => B.fall(at(cbox(x1 - x0, .08, z1 - z0, '#3b261d', { r: .01 }), (x0 + x1) / 2, -.26, (z0 + z1) / 2), (x0 + x1) / 2, (z0 + z1) / 2, d);
    const rope = (a, b, sag, hex = '#ead6ab', r = .05) => K.tube(hang(a, b, sag, 6), r, hex, { len: 9, seg: 5 });
    const bollard = (x, z, hex = P.navy, cap = P.cream) => [at(K.lathe([[.2, 0], [.17, .06], [.13, .3], [.2, .4], [.21, .46], [.15, .52], [0, .53]], hex, { seg: 12 }), x, 0, z), at(K.lathe([[.215, 0], [.215, .055], [.2, .07]], cap, { seg: 12 }), x, .39, z)];
    const lampPost = (B, x, z, grp, d) => { B.prop([at(K.lathe([[.17, 0], [.17, .1], [.1, .16], [.075, .42], [.12, .5], [.12, .56], [0, .56]], P.navy, { seg: 10 }), x, 0, z), at(K.lathe([[.1, 0], [.02, .06], [0, .08]], P.brass, { seg: 8 }), x, .86, z)], x, z, d); bulbs.push({ x, y: .7, z, r: .155, hex: '#fff1d0', grp, delay: d }); pools.push({ x, y: .014, z: z - .5, r: 2.3, hex: '#ffb760', grp, k: .5 }, { x, y: -.62, z: z + 1.6, r: 1.5, sz: 1.9, hex: '#ffb760', grp, k: .4 }); };
    const pennant = (w, h, hex) => { const a = [-w / 2, 0, .012], b = [w / 2, 0, .012], c = [0, -h, .012], A = [-w / 2, 0, -.012], B = [w / 2, 0, -.012], C = [0, -h, -.012]; return flatGeo([a, c, b, B, C, A], hex); };
    const FLAGS = [P.coral, P.cream, P.mint, P.yellow, P.white, P.red];
    const bunting = (B, a, b, sag, step, delay, o = {}) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(len / step)), ang = -Math.atan2(b[2] - a[2], b[0] - a[0]), cols = o.cols || FLAGS, w = o.w || .34, h = o.h || .4, mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2;
      B.prop(K.tube(hang(a, b, sag, 8), o.r || .022, '#fff4de', { len: o.len || 14, seg: 4 }), mx, mz, delay);
      for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), z = lerp(a[2], b[2], t); if (o.lamp && i % o.lamp === 1) { bulbs.push({ x, y: y - .16, z, r: o.lr || .15, hex: pick(['#ffe2a0', '#ffd0a8', '#fff1d0', '#c9f0d8']), grp: o.grp, delay: delay + t * .5 }); continue; } B.prop(at(pennant(w, h, cols[i % cols.length]), x, y, z, 0, ang, 0), mx, mz, delay, (X, Y) => (y - Y) / h); }
    };
    const railing = (B, r, hex, cap, d) => { const L = r.x1 - r.x0, n = Math.max(2, Math.round(L / .85)); for (let i = 0; i <= n; i++) { const x = clamp(r.x0 + i * L / n, r.x0 + .08, r.x1 - .08); B.prop(at(cbox(.12, .52, .12, hex, { r: .03, open: true }), x, .26, r.z), x, r.z, d); } B.prop([at(cbox(L, .1, .19, cap, { r: .035 }), (r.x0 + r.x1) / 2, .56, r.z), at(cbox(L - .1, .07, .07, hex, { r: .02 }), (r.x0 + r.x1) / 2, .27, r.z)], (r.x0 + r.x1) / 2, r.z, d); };
    const topiary = (B, x, z, d, box = P.cream) => { const f = pick([P.coral, P.yellow, P.white]), g = [at(cbox(.62, .4, .52, box, { r: .05, open: true, top: tone(box, .2) }), x, .2, z), at(cbox(.5, .06, .4, '#5a3a28', { r: .01, open: true }), x, .4, z), at(pole(.045, .5, P.plankDark, 6), x, .4, z), at(orb(.31, '#5f9a55'), x, .92, z), at(orb(.2, '#74ad62'), x, 1.32, z)]; for (let i = 0; i < 6; i++) { const a = i * 2.4, y = i / 6 * 1.6 - .8, k = Math.sqrt(1 - y * y); g.push(at(orb(.05, f, 0), x + Math.cos(a) * k * .32, .92 + y * .32, z + Math.sin(a) * k * .32)); } B.prop(g, x, z, d); };
    const flowerBox = (B, x, z, hex, d) => { const g = [at(cbox(1.5, .28, .3, hex, { r: .04, open: true, top: tone(hex, .18) }), x, .02, z)]; for (let i = 0; i < 8; i++) { const X = x - .62 + i * .177; g.push(at(orb(.1, i % 2 ? '#6aa55c' : '#5b964f', 0), X, .2, z + (i % 3 - 1) * .05), at(orb(.075, [P.coral, P.yellow, P.white, P.red][(i + (x | 0)) % 4], 0), X + .05, .29, z + (i % 2 ? .07 : -.04))); } B.prop(g, x, z, d); };
    const hoop = (x, y, z) => at(K.lathe([[.338, 0], [.35, .03], [.338, .08]], P.navy, { seg: 12 }), x, y, z);
    const barrel = (x, z, h = .8, hex = '#b06a3c') => [at(K.lathe([[.27, 0], [.34, h * .3], [.355, h * .5], [.34, h * .7], [.27, h], [.23, h], [.23, h - .05], [0, h - .05]], hex, { seg: 12 }), x, 0, z), hoop(x, h * .24, z), hoop(x, h * .68, z)];
    const crate = (x, z, s, ry, hex = '#cc8d50') => [cbox(s, s * .82, s, hex, { r: .03 }), at(cbox(s * 1.04, .1, s * 1.04, tone(hex, -.18), { r: .02 }), 0, s * .28, 0), at(cbox(s * 1.04, .1, s * 1.04, tone(hex, -.18), { r: .02 }), 0, -s * .28, 0)].map(q => at(q, x, s * .41, z, 0, ry, 0));
    const promStrip = (B, x0, x1, when) => { const z0 = PR.z0, z1 = PR.z1; lay(B, x0, x1, z0 + .02, z1 - .16, 'z', .66, WALK, when); under(B, x0, x1, z0, z1, when(x0, 8)); beam(B, x0, x1, z1 - .16, z1 + .1, when((x0 + x1) / 2, 9) * .6, -.16, .36); }; // the public walk south of the shop
    const southEdge = (B, list, grp, d) => { // bollards, slack rope and little lamps on the water side
      let prev = null; for (const [x, kind] of list) { if (kind === 'gap') { prev = null; continue; } if (kind === 'lamp') lampPost(B, x, 9.4, grp, d + (((x % 7) + 7) % 7) * .05); else B.prop([bollard(x, 9.4, kind === 'red' ? P.red : P.navy), at(K.torus(.12, .03, P.brass, { seg: 12, rows: 5 }), x, -.2, 9.73)], x, 9.4, d); if (prev !== null) B.prop(rope([prev, .36, 9.4], [x, .36, 9.4], .16), (prev + x) / 2, 9.4, d + .15); prev = x; }
    };
    const zoneMesh = {}, mkZone = (B, id, cast = true) => { const m = add(B.build(), pierMat(zoneT[id]), { cast, name: 'zone ' + id }); m.customDepthMaterial = pierDepth(zoneT[id]); m.frustumCulled = id !== 'F'; m.geometry.computeBoundingSphere(); m.geometry.boundingSphere.radius += 2; zoneMesh[id] = m; return m; };

    // --- Zone A, the boathouse
    {
      const B = Batch(), now = () => -9; lay(B, -10, 8, -7, 6, 'x', .65, HONEY, now, 5.2); under(B, -10, 8, -7, 6, -9); promStrip(B, -34, 8, now);
      beam(B, -10.2, -9.98, -7, 6.1, -9); beam(B, -34, -10, 5.9, 6.06, -9, -.16); beam(B, 7.94, 8.12, -7.1, 9.6, -9, -.24, .36);
      // red boards, cream trim
      const RED = [P.red, '#d23c2a', '#e24d38', '#cb3926']; B.prop(at(cbox(18, 2.6, .06, '#5e1d18', { r: .01 }), -1, 1.3, -7.17)); for (let i = 0; i < 30; i++) B.prop(at(cbox(.565, 2.6, .14, pick(RED), { r: .035, open: true, top: tone(P.red, .06) }), -9.7 + i * .6, 1.3, -7.08));
      B.prop([at(cbox(18.2, .24, .1, P.cream, { r: .03 }), -1, .13, -6.97), at(cbox(18.5, .2, .2, P.cream, { r: .04 }), -1, 2.5, -6.95), at(cbox(.32, 2.75, .32, P.cream, { r: .06 }), -10.05, 1.3, -7.0), at(cbox(.32, 2.75, .32, P.cream, { r: .06 }), 8.05, 1.3, -7.0)]);
      for (const x of [-7.9, 2.35]) { // round windows with a cross
        B.prop([at(K.torus(.6, .095, P.cream, { rows: 8, seg: 28 }), x, 1.5, -6.96), at(cbox(1.15, .07, .06, P.cream, { r: .02 }), x, 1.5, -6.95), at(cbox(.07, 1.15, .06, P.cream, { r: .02 }), x, 1.5, -6.95), at(cbox(1.1, .1, .2, P.cream, { r: .03 }), x, .82, -6.9)]); pane(at(K.paint(new THREE.CircleGeometry(.58, 24), '#2f7f8c', '#8fd0d4'), x, 1.5, -6.985), .1);
        for (let i = 0; i < 5; i++) B.prop(at(orb(.09, [P.yellow, '#6aa55c', P.coral, '#5b964f', P.white][i], 0), x - .4 + i * .2, .92, -6.86));
      }
      { // big boat doors, navy with cream braces
        const dx = 5.35; B.prop(at(cbox(2.7, 2.2, .06, P.cream, { r: .03 }), dx, 1.1, -6.99)); for (const s of S2) { const x = dx + s * .62; B.prop([at(cbox(1.16, 2.0, .08, '#2b466f', { r: .03, top: '#355583' }), x, 1.0, -6.95), at(cbox(.12, 2.12, .05, P.cream, { r: .02 }), x, 1.0, -6.9, 0, 0, s * .5), at(cbox(1.1, .12, .05, P.cream, { r: .02 }), x, 1.86, -6.895), at(cbox(1.1, .12, .05, P.cream, { r: .02 }), x, .18, -6.895), at(orb(.06, P.brass, 1), dx + s * .14, 1.0, -6.86)]); }
      }
      { // the shop's sign: an anchor whose ring has become a plug
        const g = [], el = (a, b) => circle(1, 30).map(([x, y]) => [x * a, y * b]), plate = (a, b, d, hex, z) => at(board(el(a, b), 0, 0, 0, d, hex, tone(hex, .15), hex, .04), 0, 0, z, PI / 2, 0, 0), BR = '#f0b84a', z = .11;
        g.push(plate(1.0, .8, .08, P.cream, -.05), plate(.9, .7, .07, '#24406b', 0), at(K.lathe([[.055, 0], [.075, .1], [.06, .7]], BR, { seg: 8 }), 0, -.48, z), at(K.torus(.34, .06, BR, { arc: PI * .92, seg: 16, rows: 6 }), 0, -.12, z, 0, 0, PI * 1.04)); for (const s of S2) g.push(at(K.cone(.12, .22, BR, { seg: 8, r: .01 }), s * .35, -.06, z, 0, 0, s * -.35));
        g.push(at(cbox(.4, .24, .17, P.cream, { r: .06 }), 0, .27, z), at(cbox(.26, .1, .13, P.coral, { r: .03 }), 0, .12, z)); for (const s of S2) g.push(at(cbox(.06, .2, .05, BR, { r: .015 }), s * .1, .47, z)); g.push(K.tube([[0, -.46, z], [.24, -.6, z], [.58, -.4, z], [.7, .02, z], [.5, .3, z], [.62, .46, z]], .035, P.coral, { len: 20, seg: 6 }));
        B.prop(g.map(q => at(q, -2.6, 1.62, -6.72, -.2, 0, 0))); for (const s of S2) B.prop(K.tube([[-2.6 + s * .6, 2.12, -6.72], [-2.6 + s * .62, 2.52, -6.8]], .025, P.brass, { len: 2, seg: 5 })); B.prop(at(cbox(1.7, .08, .08, P.brass, { r: .03 }), -2.6, 2.52, -6.8));
      }
      for (const x of [-4.8, -.4]) { B.prop([K.tube([[x, 2.3, -6.98], [x, 2.42, -6.8], [x, 2.36, -6.62], [x, 2.2, -6.56]], .03, P.brass, { len: 8, seg: 5 }), at(K.lathe([[.2, 0], [.09, .1], [0, .13]], P.navy, { seg: 10 }), x, 2.1, -6.56)]); bulbs.push({ x, y: 2.07, z: -6.56, r: .115, hex: '#fff1d0', grp: 'A', delay: 0 }); pools.push({ x, y: .014, z: -5.1, r: 3, sz: 2.3, hex: '#ffb760', grp: 'A', k: .62 }); }
      // roof: rows of round shingles, cream ridge and barge boards
      const E0 = [2.5, -6.46], E1 = [3.86, -8.6], sl = Math.hypot(E1[0] - E0[0], E1[1] - E0[1]), dy = (E1[0] - E0[0]) / sl, dz = (E1[1] - E0[1]) / sl, tilt = Math.atan2(dy, -dz), my = (E0[0] + E1[0]) / 2, mz = (E0[1] + E1[1]) / 2, bz = 2 * E1[1] - mz, NV = ['#2b4874', '#264069', '#31507f', '#233b62', '#3a5c8c'], st = sl / 5, w = 18.8 / 28;
      for (let r = 4; r >= 0; r--) for (let i = 0; i < 28; i++) { // each shingle is a fan with a round lower edge, lifted a touch over the row beneath
        const cx = -10.4 + (i + .5 + (r % 2 ? .5 : 0)) * w; if (cx > 8.45) continue; const hex = pick(NV), h = w / 2 - .015, pts = [[-h, st * 1.25], [-h, .16]]; for (let k = 1; k < 6; k++) { const a = PI + k / 6 * PI; pts.push([Math.cos(a) * h, .16 + Math.sin(a) * .2]); } pts.push([h, .16], [h, st * 1.25]);
        const P3 = ([u, v]) => { const L = r * st + v, lift = .055 * (1 - v / st) + .02; return [cx + u, E0[0] + dy * L + lift * -dz, E0[1] + dz * L + lift * dy]; }, q = []; for (let k = 1; k < pts.length - 1; k++) q.push(P3(pts[0]), P3(pts[k]), P3(pts[k + 1])); B.prop(flatGeo(q, tone(hex, R(-.05, .05))));
      }
      B.prop([at(cbox(18.9, .08, sl, '#1d3050', { r: .01 }), -1, my - .03, mz, tilt), at(cbox(18.9, .08, sl, '#264069', { r: .01 }), -1, my, bz, -tilt), at(K.lathe([[.13, -9.55], [.13, 9.55]], P.cream, { seg: 8 }), -1, 3.92, -8.6, 0, 0, PI / 2), at(cbox(18.9, .14, .1, P.cream, { r: .03 }), -1, 2.46, -6.47)]);
      for (const x of [-10.5, 8.5]) for (const s of S2) B.prop(at(cbox(.12, .2, sl + .1, P.cream, { r: .03 }), x, my + .02, s < 0 ? mz : bz, -s * tilt));
      for (const x of [-10, 8]) for (let i = 0; i < 6; i++) { const z = -7.35 - i * .5, h = 3.72 - Math.abs(z + 8.6) * .62; B.prop(at(cbox(.12, h, .47, pick(RED), { r: .03 }), x, h / 2 - .1, z)); }
      B.prop([at(cbox(18.2, .5, 3.4, RIM, { r: .04 }), -1, -.3, -8.7), at(cbox(.62, 1.3, .62, '#cf6a4c', { r: .05 }), -6.4, 4.0, -8.9), at(cbox(.78, .16, .78, P.cream, { r: .04 }), -6.4, 4.66, -8.9), at(K.lathe([[.16, 0], [.19, .3], [.14, .3], [.14, .1], [0, .1]], P.navy, { seg: 10 }), -6.4, 4.7, -8.9)]);
      // odds and ends along the edges
      B.prop([barrel(-9.45, -6.72, .82), barrel(7.42, -6.72, .74, '#9c5a34'), at(K.torus(.24, .075, '#ead6ab', { seg: 18, rows: 6 }), 7.42, .78, -6.72, PI / 2), at(K.torus(.17, .07, '#dcc390', { seg: 16, rows: 6 }), 7.42, .88, -6.72, PI / 2), crate(6.72, -6.74, .5, .2)]);
      { let pz = null; for (const z of [-6.3, -3.7, .75, 2.35, 4.15, 5.85]) { B.prop(at(pole(.085, .56, P.cream, 9, P.red), -10.02, -.02, z)); if (pz !== null && !(pz < -3 && z > 0)) B.prop(rope([-10.02, .42, pz], [-10.02, .42, z], .14)); pz = z; } }
      railing(B, D.RAILS[0], P.cream, P.red, 0);
      southEdge(B, [[-33.4, 'red'], [-30.2, 'lamp'], [-26.6], [-23, 'lamp'], [-19.4], [-15.8, 'lamp'], [-12.2], [-8.6, 'lamp'], [-4.4], [0, 'gap'], [.6], [4.2, 'lamp'], [7.7]], 'A', 0);
      { let p = null; for (let x = -33.4; x < -10.4; x += 3.8) { B.prop(at(pole(.085, .5, P.cream, 9, P.navy), x, -.02, 6.08)); if (p !== null) B.prop(rope([p, .38, 6.08], [x, .38, 6.08], .14)); p = x; } }
      mkZone(B, 'A');
    }
    // --- Zone B, the boardwalk
    {
      const B = Batch(), when = x => .12 + (x - 8) / 16 * 1.02 + rng() * .14; lay(B, 8, 24, -7, 6, 'z', .8, SAND, when, 4.4); under(B, 8, 24, -7, 6, .05); promStrip(B, 8, 24, when); beam(B, 8, 24, -7.18, -6.98, 0); beam(B, 23.94, 24.12, -7.1, 9.6, .3, -.24);
      const MU = [P.yellow, '#f0ae30'], n = 20, w = 15.7 / n, z0 = -6.45, y0 = 2.22, z1 = -8.15, y1 = 3.05, sl = Math.hypot(z1 - z0, y1 - y0), an = Math.atan2(y1 - y0, z0 - z1), ay = v => lerp(y0, y1, v) - Math.sin(v * PI) * .05, az = v => lerp(z0, z1, v);
      for (let i = 0; i < n; i++) { // awning: puffed stripes with a scalloped front
        const x = 8.15 + (i + .5) * w, h = w / 2, q = [], pf = .05;
        for (let k = 0; k < 3; k++) { const a = k / 3, b = (k + 1) / 3; for (const [u0, u1, p0, p1] of [[-h, 0, 0, pf], [0, h, pf, 0]]) q.push(...quadTris([x + u0, ay(a) + p0, az(a)], [x + u1, ay(a) + p1, az(a)], [x + u1, ay(b) + p1, az(b)], [x + u0, ay(b) + p0, az(b)])); }
        const fr = [[-h, .02], [-h, -.22]]; for (let k = 1; k < 7; k++) { const a = PI + k / 7 * PI; fr.push([Math.cos(a) * h, -.22 + Math.sin(a) * .19]); } fr.push([h, -.22], [h, .02]); for (let k = 1; k < fr.length - 1; k++) for (const f of [fr[0], fr[k], fr[k + 1]]) q.push([x + f[0], y0 + f[1], z0 + .03]);
        B.prop(flatGeo(q, i % 2 ? P.white : MU[(i >> 1) % 2]), x, -7.2, 1.55 + i * .03);
      }
      B.prop([at(cbox(15.8, .07, sl, '#b9822a', { r: .01 }), 16, (y0 + y1) / 2 - .1, (z0 + z1) / 2, an), at(cbox(15.9, .1, .1, P.cream, { r: .03 }), 16, y0 - .02, z0 - .02), at(cbox(15.9, .12, .14, P.cream, { r: .03 }), 16, y1 + .02, z1)], 16, -7.2, 1.5);
      for (const x of [8.5, 14, 19.1, 23.6]) B.prop([at(pole(.085, 2.75, P.cream, 8), x, 0, -7.12), at(K.lathe([[.1, 0], [.1, .3]], P.yellow, { seg: 8 }), x, .5, -7.12), at(K.lathe([[.1, 0], [.1, .3]], P.yellow, { seg: 8 }), x, 1.4, -7.12)], x, -7.1, 1.45);
      for (let i = 0; i < 37; i++) { const x = 8.35 + i * .425; B.prop(at(cbox(.27, .74, .07, i % 2 ? P.white : P.cream, { r: .03, open: true }), x, .37, -6.96), x, -6.96, 1.5 + i * .014); } B.prop([at(cbox(15.6, .09, .06, P.cream, { r: .02 }), 16, .54, -7.02), at(cbox(15.6, .09, .06, P.cream, { r: .02 }), 16, .2, -7.02)], 16, -7, 1.5);
      for (const x of [8.25, 23.85]) B.prop([at(pole(.075, 4.5, P.cream, 8), x, 0, -7.5), at(orb(.15, P.red), x, 4.58, -7.5)], x, -7.5, 1.7);
      bunting(B, [8.25, 4.4, -7.5], [23.85, 4.4, -7.5], .8, .56, 1.95); for (let i = 0; i < 9; i++) bulbs.push({ x: 9 + i * 1.75, y: 1.76, z: -6.4, r: .085, hex: '#ffe2a0', grp: 'B', delay: 1.9 + i * .05 });
      for (const x of [10, 14.4, 18.8, 22.6]) pools.push({ x, y: .014, z: -5.2, r: 3, sz: 2.2, hex: '#ffb760', grp: 'B', k: .55 });
      topiary(B, 8.95, -6.7, 1.8, P.yellow); topiary(B, 14, -6.72, 1.9); topiary(B, 19.05, -6.72, 2.0); topiary(B, 23.45, -6.7, 2.1, P.yellow);
      railing(B, D.RAILS[1], P.white, P.yellow, 1.8); southEdge(B, [[8.6], [12.4, 'lamp'], [16.2], [20, 'lamp'], [23.7]], 'B', 1.75); flowerBox(B, 18.1, 9.86, P.yellow, 2.1); flowerBox(B, 21.8, 9.86, P.coral, 2.15); // the deck's sign hangs to the left of these
      mkZone(B, 'B').visible = false;
    }
    // --- Zone C, the lantern deck
    {
      const B = Batch(), when = x => .12 + (x - 24) / 16 * 1.02 + rng() * .14, GR = '#5fb596'; lay(B, 24, 40, -7, 6, 'x', .72, MINT, when, 4.6); under(B, 24, 40, -7, 6, .05); promStrip(B, 24, 40, when); beam(B, 24, 40, -7.18, -6.98, 0); beam(B, 39.98, 40.2, -7.1, 9.7, .5);
      const PX = [24.45, 28.3, 32.15, 36, 39.75], H = 3.1; for (const x of PX) B.prop([at(K.lathe([[.17, 0], [.17, .3], [.09, .42], [.075, 2.9], [.12, 2.95], [.12, 3.05], [0, 3.05]], P.cream, { seg: 9 }), x, 0, -7.12), at(orb(.13, P.mint), x, 3.16, -7.12), at(K.lathe([[.1, 0], [.1, .24]], GR, { seg: 9 }), x, 1.1, -7.12), at(K.lathe([[.1, 0], [.1, .24]], GR, { seg: 9 }), x, 1.9, -7.12)], x, -7.1, 1.5 + (x - 24) * .02);
      const strand = (a, b, sag, n, d, r = .19) => { B.prop(K.tube(hang(a, b, sag, 8), .024, '#4a3a34', { len: 14, seg: 4 }), (a[0] + b[0]) / 2, (a[2] + b[2]) / 2, d); for (let i = 0; i < n; i++) { const t = (i + .5) / n; bulbs.push({ x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t) - sag * 4 * t * (1 - t) - r * .95, z: lerp(a[2], b[2], t), r, hex: '#fff1d0', grp: 'C', delay: d + .15 + i * .07 }); } };
      for (let i = 0; i < 4; i++) strand([PX[i], H - .1, -7.12], [PX[i + 1], H - .1, -7.12], .55, 4, 1.9 + i * .1); // north edge
      for (const [x, z] of [[43, -8], [43.4, 7.4]]) B.prop([at(K.lathe([[.2, -3], [.2, .1], [.09, .25], [.08, 3], [0, 3.05]], P.cream, { seg: 9 }), x, 0, z), at(orb(.13, P.mint), x, 3.14, z)], x, z, 1.7); // two poles out in the water carry the string round the east end
      strand([39.75, H - .1, -7.12], [43, 3, -8], .35, 3, 2.2); strand([43, 3, -8], [43.4, 3, 7.4], 1.05, 13, 2.3); strand([43.4, 3, 7.4], [40.1, .75, 9.6], .3, 3, 2.5);
      for (let i = 0; i < 6; i++) pools.push({ x: 25.8 + i * 2.7, y: .014, z: -5.9, r: 2.5, sz: 2.1, hex: '#ffc36e', grp: 'C', k: .55 }); for (const z of [-5, -1, 3]) pools.push({ x: 39.4, y: .014, z, r: 2, sz: 2.2, hex: '#ffc36e', grp: 'C', k: .4 });
      for (let i = 0; i < 26; i++) { const x = 24.75 + i * .585; if (PX.some(q => Math.abs(q - x) < .25)) continue; B.prop(at(pole(.1, .6, i % 2 ? P.white : '#c8ecdc', 7), x, 0, -6.94), x, -6.94, 1.5 + i * .02); } B.prop(at(cbox(15.4, .1, .12, GR, { r: .03 }), 32, .42, -6.94), 32, -6.94, 1.5);
      { let p = null; for (const z of [-6.5, -4, .9, 3.4, 5.8, 9.35]) { B.prop(at(pole(.095, .58, P.cream, 9, GR), 40.05, -.02, z), 40.05, z, 1.7); if (p !== null && !(p < -3 && z > 0)) B.prop(rope([40.05, .43, p], [40.05, .43, z], .15), 40.05, (p + z) / 2, 1.85); p = z; } }
      for (const [x, z, h] of [[24.62, -6.62, .7], [30.2, -6.75, .62], [34.1, -6.75, .62]]) { B.prop(barrel(x, z, h, '#7fc4a8'), x, z, 1.9); bulbs.push({ x, y: h + .17, z, r: .19, hex: '#ffe2a0', grp: 'C', delay: 2.2 }); }
      railing(B, D.RAILS[2], P.white, GR, 1.8); southEdge(B, [[25.2], [28.6, 'lamp'], [32], [35.4, 'lamp'], [39.4]], 'C', 1.75);
      mkZone(B, 'C').visible = false;
    }

    // --- Posts and the foam round them. Closed zones show posts only; they sink a little as their deck lands.
    const posts = []; {
      const p = (x, z, top, zone) => posts.push({ x, z, top, zone, r: R(.92, 1.12) });
      for (const z of [-6.8, -3.4, 0, 3.4]) p(-9.95, z, -.34, 'A'); for (const z of [-9.8, -7]) for (const x of [-9.9, -4, 2, 7.9]) p(x, z, -.4, 'A'); for (const z of [-6.8, -3.4, 0, 3.4, 6.6, 9.5]) p(8.02, z, -.4, 'A');
      for (let x = -32.4; x < 7; x += 3.3) p(x, 9.55, -.32, 'A'); for (let x = -32.4; x < -11; x += 4.4) p(x, 6.1, -.32, 'A');
      for (const [zn, x0] of [['B', 8], ['C', 24]]) for (const x of [3.6, 7.6, 11.6, 15.9]) for (const z of [-6.9, -2.6, 1.7, 5.9, 9.55]) p(x0 + x, z, R(.04, .42), zn);
    }
    const postG = K.lathe([[.25, -3], [.25, -.05], [.2, 0], [.19, 0], [0, 0]], '#7d4e33', { seg: 10 }); { const p = postG.attributes.position, c = postG.attributes.color, A = col('#c08d5c'), M = col('#8a5638'), W = col('#4b3227'); for (let i = 0; i < p.count; i++) { const y = p.getY(i), o = y > -.02 ? A : y > -.2 ? M : W; c.setXYZ(i, o.r, o.g, o.b); } }
    const postM = new THREE.InstancedMesh(postG, K.matInstCol, posts.length); postM.castShadow = postM.receiveShadow = true; postM.name = 'posts'; postM.frustumCulled = false; root.add(postM); { const c = new THREE.Color(); posts.forEach((o, i) => postM.setColorAt(i, c.setScalar(R(.86, 1.12)))); }
    const collar = K.lathe([[.29, -.34], [.4, -.2], [.43, -.02], [.38, .05], [.29, .03], [.25, -.06]], P.foam, { seg: 14 }); { const p = collar.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + .09 * Math.cos(a * 5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); if (p.getY(i) > -.1) p.setY(i, p.getY(i) + .035 * Math.cos(a * 5)); } collar.computeVertexNormals(); }
    const collarM = new THREE.InstancedMesh(collar, matFarInst, posts.length); collarM.receiveShadow = true; collarM.name = 'post foam'; collarM.frustumCulled = false; root.add(collarM);
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), put = (mesh, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); mesh.setMatrixAt(i, _m); };
    const setPosts = () => { for (let i = 0; i < posts.length; i++) { const o = posts[i], y = open[o.zone] ? lerp(o.top, -.34, o.zone === 'A' ? 0 : clamp(zoneT[o.zone].value / .35, 0, 1)) : o.top; put(postM, i, o.x, y, o.z, 0, i * 1.3, 0, o.r, 1, o.r); } postM.instanceMatrix.needsUpdate = true; };
    const setFoam = () => { for (let i = 0; i < posts.length; i++) { const o = posts[i], k = o.r * (1 + .07 * Math.sin(T * 1.5 + i)); put(collarM, i, o.x, -.72 + .03 * Math.sin(T * 1.1 + i * 1.7), o.z, 0, i * .9 + T * .06, 0, k, 1, k); } collarM.instanceMatrix.needsUpdate = true; };

    // --- The striped barrier at the end of the open deck
    const barrier = (() => {
      const g = [], L = 15.8, n = 32; for (const z of [-6.5, -3.4, -.3, 2.8, 5.9, 9.3]) g.push(at(pole(.09, .66, P.cream, 9, P.red), 0, 0, z), at(cbox(.42, .08, .24, P.navy, { r: .02 }), 0, .04, z));
      for (let i = 0; i < n; i++) g.push(at(cbox(.1, .2, L / n + .002, i % 2 ? P.white : P.red, { r: .012 }), 0, .47, -6.5 + (i + .5) * L / n)); for (const z of [-4.95, 1.25, 7.6]) g.push(at(board(circle(.26, 18), 0, 0, 0, .06, P.yellow, P.cream, P.yellow, .03), .1, .52, z, 0, 0, -PI / 2), at(cbox(.03, .3, .07, P.navy, { r: .01 }), .175, .52, z, PI / 4), at(cbox(.03, .3, .07, P.navy, { r: .01 }), .175, .52, z, -PI / 4));
      const m = add(K.merge(g), K.mat, { cast: true, name: 'barrier' }); m.position.set(8.06, 0, 0); return m;
    })(); let barT = 9, barFrom = 8.06, barTo = 8.06;

    // ============================================================== FESTIVE GARLANDS, raised when the lamp is lit
    const FEST = Batch(), GAL = [34.0, 9.05, -11.9]; {
      const flag = (x, z, y0, y1, d, hex) => { const w = 1.15, h = .62, q = [], n = 6, X = t => x + .05 + t * w, Y = (t, s) => y1 - .1 - (s ? h * (1 - t * .18) : t * h * .09); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; for (const o of [.01, -.01]) { const A = [X(a), Y(a, 0), z + o], B2 = [X(b), Y(b, 0), z + o], C = [X(b), Y(b, 1), z + o], D2 = [X(a), Y(a, 1), z + o]; q.push(...(o > 0 ? quadTris(D2, C, B2, A) : quadTris(A, B2, C, D2))); } } FEST.prop([at(pole(.055, y1 - y0, P.cream, 7), x, y0, z), at(orb(.11, P.brass), x, y1 + .06, z)], x, z, d); FEST.prop(flatGeo(q, hex), x, z, d, X2 => (X2 - x) * 1.1); };
      flag(-9.6, -8.6, 3.9, 6.2, .5, P.yellow); flag(-1, -8.6, 3.9, 6.6, .7, P.coral); flag(7.6, -8.6, 3.9, 6.2, .9, P.mint); flag(16, -8.15, 3.05, 6.1, 1.1, P.red); flag(28.3, -7.4, 3.1, 5.6, 1.4, P.yellow); flag(36, -7.4, 3.1, 5.6, 1.6, P.coral); flag(-33.6, 5.9, 0, 4.4, .2, P.red);
      const o = { grp: 'F', lamp: 4, lr: .16 }; bunting(FEST, [-9.6, 6.0, -8.6], [-1, 6.4, -8.6], .75, .62, .8, o); bunting(FEST, [-1, 6.4, -8.6], [7.6, 6.0, -8.6], .75, .62, 1.0, o); bunting(FEST, [7.6, 6.0, -8.6], [16, 5.9, -8.15], .8, .62, 1.2, o); bunting(FEST, [16, 5.9, -8.15], [28.3, 5.4, -7.4], 1.0, .62, 1.4, o); bunting(FEST, [28.3, 5.4, -7.4], [36, 5.4, -7.4], .7, .62, 1.6, o);
      bunting(FEST, [36, 5.4, -7.4], GAL, .5, .62, 1.9, o); bunting(FEST, [7.6, 6.0, -8.6], [33.6, 9.05, -12.6], 2.6, .7, 2.2, { ...o, len: 30, w: .42, h: .5, lr: .19 }); bunting(FEST, [-33.6, 4.2, 5.9], [-10.4, 3.3, 5.0], 1.2, .66, .6, { ...o, len: 26 }); FEST.prop([at(pole(.07, 3.4, P.cream, 7), -10.4, -.4, 5.0), at(orb(.11, P.brass), -10.4, 3.05, 5.0)], -10.4, 5, .5);
    }
    const fest = mkZone(FEST, 'F', false); fest.visible = false;

    // ============================================================== LIGHTHOUSE
    const LH = D.LIGHTHOUSE, fresh = { value: 0 }, ROCK = ['#8d97a0', '#7f8a95', '#98a2a8'], EDGE = '#c3cbca', near = []; let lampK = 0; // near: rocks and islets that share one mesh
    const stack = (out, o) => { let y = o.y; for (const [r, h, top, side, dx = 0, dz = 0, edge] of o.layers) { out.push(board(blob(r, o.n || 26, o.ph, o.wob ?? .13, o.sx, o.sz), o.x + dx, o.z + dz, y, y + h, top, edge || tone(top, .4), side || tone(top, -.3), o.b || .1)); y += h; } return y; };
    stack(near, { x: LH.x, z: LH.z, y: -1.9, ph: 2.1, wob: .12, sx: 1.12, sz: .98, n: 30, b: .12, layers: [[5.2, 1.25, ROCK[1], '#5e6872', 0, 0, EDGE], [4.35, .7, ROCK[0], '#69737d', .1, -.15, EDGE], [3.5, .65, '#86a572', '#717b84', .1, -.2, '#cfe0b0'], [2.65, .5, '#93b47c', '#7d8790', .05, -.1, '#d8e8bc']] });
    {
      const bx = LH.x, bz = LH.z; for (const [x, y, z, r] of [[2.6, .55, 1.5, .4], [-3.4, -.05, 1.6, .5], [3.6, -.5, -1.4, .55], [-2.4, .5, 2.2, .3]]) near.push(at(orb(r, pick(ROCK), 0), bx + x, y, bz + z, .4, 1, .2, 1.2, .8, 1));
      near.push(at(cbox(1.5, 1.15, 1.3, P.cream, { r: .05 }), bx - 2.35, 1.2, bz - .1), at(gable(1.8, .75, 1.75, '#3f8f86'), bx - 2.35, 1.75, bz - .1), at(cbox(.42, .75, .06, P.red, { r: .02 }), bx - 2.6, 1.05, bz + .58)); for (let i = 0; i < 6; i++) near.push(at(cbox(.95, .16, .42, tone(P.plankMid, i % 2 ? .1 : -.05), { r: .03 }), bx - .9 - i * .32, 1.05 - i * .27, bz + 2.6 + i * .36, 0, .5, 0)); // keeper's shed and steps
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + .4; near.push(at(spike(.35, .95, '#5d8f58'), bx + 2.2 + Math.cos(a) * .5, 1.35, bz - .9 + Math.sin(a) * .8)); } pane(at(K.paint(new THREE.PlaneGeometry(.36, .36), '#2f6f7c'), bx - 1.95, 1.3, bz + .56), .15);
    }
    const TB = 1.2, tower = []; { // red and cream bands, gallery, lantern room, dome, fish weathervane
      const Y = [0, 1.5, 3, 4.5, 6, 7.3], rad = y => lerp(1.62, 1.02, Math.pow(y / 7.3, .85)), gy = TB + 7.79; for (let i = 0; i < 5; i++) tower.push(at(K.lathe([[rad(Y[i]), Y[i]], [rad((Y[i] + Y[i + 1]) / 2), (Y[i] + Y[i + 1]) / 2], [rad(Y[i + 1]), Y[i + 1]]], i % 2 ? P.cream : P.red, { seg: 24 }), 0, TB, 0));
      tower.push(at(K.lathe([[1.85, 0], [1.85, .22], [1.66, .34], [1.6, .34]], '#e9dcc4', { seg: 24 }), 0, TB, 0), at(K.lathe([[1.02, 0], [1.2, .18], [1.62, .34], [1.62, .5], [1.5, .54], [0, .54]], P.cream, { seg: 24 }), 0, TB + 7.25, 0));
      for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; tower.push(at(pole(.035, .62, P.navy, 5), Math.cos(a) * 1.5, gy, Math.sin(a) * 1.5)); } tower.push(at(K.torus(1.5, .045, P.navy, { seg: 32, rows: 5 }), 0, gy + .62, 0, PI / 2), at(K.torus(1.5, .03, P.navy, { seg: 32, rows: 4 }), 0, gy + .32, 0, PI / 2));
      tower.push(at(K.lathe([[.86, 0], [.86, .3], [.8, .34], [0, .34]], P.red, { seg: 16 }), 0, gy, 0)); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * PI * 2; tower.push(at(cbox(.07, 1.2, .07, P.cream, { r: .02 }), Math.cos(a) * .8, gy + .9, Math.sin(a) * .8)); } tower.push(at(K.lathe([[.98, 0], [1.02, .1], [.92, .2], [.72, .52], [.38, .78], [.12, .88], [.09, 1.05], [0, 1.08]], P.red, { seg: 20 }), 0, gy + 1.46, 0), at(orb(.15, P.brass), 0, gy + 2.6, 0), at(pole(.03, .8, P.navy, 5), 0, gy + 2.6, 0));
      tower.push(at(K.slab([[-.55, 0], [-.28, -.1], [.12, -.18], [.44, -.05], [.5, 0], [.44, .05], [.12, .2], [-.28, .13]], .06, P.brass, { r: .01 }), 0, gy + 3.35, 0, 0, .7, .06), at(K.slab([[-.5, 0], [-.85, -.24], [-.76, 0], [-.85, .24]], .06, P.brass, { r: .01 }), 0, gy + 3.35, 0, 0, .7, .06));
      for (const [y, a] of [[1.95, 2.25], [4.1, 2.0], [5.9, 2.4]]) { const r = rad(y) + .02, x = Math.cos(a) * r, z = Math.sin(a) * r; tower.push(at(K.torus(.26, .06, '#fffaf0', { seg: 16, rows: 6 }), x, TB + y, z, 0, PI / 2 - a, 0)); pane(at(K.paint(new THREE.CircleGeometry(.25, 14), '#2b5f6d'), LH.x + x + Math.cos(a) * .01, TB + y, LH.z + z + Math.sin(a) * .01, 0, PI / 2 - a, 0), 2); }
      { const a = 2.15, r = 1.6; tower.push(at(cbox(.86, 1.45, .14, '#fffaf0', { r: .05 }), Math.cos(a) * r, TB + .85, Math.sin(a) * r, 0, PI / 2 - a, 0), at(cbox(.62, 1.24, .1, P.navy, { r: .04 }), Math.cos(a) * (r + .06), TB + .75, Math.sin(a) * (r + .06), 0, PI / 2 - a, 0), at(orb(.05, P.brass), Math.cos(a - .12) * (r + .13), TB + .72, Math.sin(a - .12) * (r + .13))); }
    }
    const matTower = K.mat.clone(); matTower.customProgramCacheKey = () => 'sns-tower'; matTower.onBeforeCompile = s => { K.mat.onBeforeCompile(s); s.uniforms.uFresh = fresh; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uFresh;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
      { float pt = n3(vOP*vec3(1.5,2.2,1.5)), dr = n3(vOP*vec3(5.,.55,5.)), gl = dot(diffuseColor.rgb, vec3(.35,.5,.15)); vec3 old = mix(diffuseColor.rgb, vec3(gl)*vec3(.98,.95,.9), .42)*mix(.72,1.,dr); old = mix(old, vec3(.36,.30,.25), smoothstep(.64,.7,pt)*.75); diffuseColor.rgb = mix(old, diffuseColor.rgb, uFresh); }`); };
    const towerM = add(K.merge(tower), matTower, { cast: true, name: 'lighthouse' }); towerM.position.set(LH.x, 0, LH.z);
    const nailed = (() => { const a = 2.15, g = [[.55, .16], [1.0, -.2], [1.4, .1]].map(([y, r]) => at(at(cbox(1.15, .17, .07, tone(P.plankMid, R(-.15, .05)), { r: .02 }), 0, 0, 0, 0, 0, r), Math.cos(a) * 1.76, TB + y, Math.sin(a) * 1.76, 0, PI / 2 - a, 0)), m = add(K.merge(g), K.mat, { name: 'boards' }); m.position.copy(towerM.position); return m; })(); // the door has been nailed shut for years
    const lens = add(K.lathe([[.3, 0], [.46, .18], [.52, .45], [.46, .72], [.3, .9], [0, .92]], '#ffffff', { seg: 16 }), new THREE.MeshBasicMaterial({ color: col('#5b6d74') }), { name: 'lamp', receive: false }); lens.position.set(LH.x, TB + 8.18, LH.z); const lensOff = col('#5b6d74'), lensOn = col('#fff2c4'), LAMP_Y = TB + 8.64;
    // two long soft beams: open cones, brightest where you look through their middle
    const beamU = { uSouth: { value: .06 }, uAmt: { value: 0 }, uCol: { value: new THREE.Color('#ffe9b0') } }, beamG = (() => { const p = [], n = [], u = [], ix = [], SEG = 22, r0 = .3, r1 = 4.6, x0 = .7, x1 = 60, sl = (r1 - r0) / (x1 - x0); let k = 0; for (const s of S2) for (let i = 0; i <= SEG; i++) { const a = i / SEG * PI * 2, c = Math.cos(a), d = Math.sin(a); for (const [x, r, t] of [[x0, r0, 0], [x1, r1, 1]]) { p.push(s * x, c * r, d * r); n.push(-s * sl, c, d); u.push(t); } if (i < SEG) ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); k += 2; } const g = rawGeo(p, n, ix); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 1)); return g; })();
    const beams = add(beamG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: beamU, vertexShader: 'attribute float aU; uniform float uSouth; varying float vU, vK; varying vec3 vN, vV; void main(){ vU = aU; vK = mix(1., uSouth, smoothstep(-.12, .22, normalize((modelMatrix*vec4(sign(position.x),0.,0.,0.)).xyz).z)); vec4 m = modelViewMatrix*vec4(position,1.); vN = normalMatrix*normal; vV = -m.xyz; gl_Position = projectionMatrix*m; }', fragmentShader: 'varying float vU, vK; varying vec3 vN, vV; uniform float uAmt; uniform vec3 uCol; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 1.7)*pow(1.-vU, 1.35)*uAmt*vK; gl_FragColor = vec4(uCol*a, 1.); }' }), { receive: false, name: 'beams' }); beams.position.set(LH.x, LAMP_Y, LH.z); beams.visible = false; beams.renderOrder = 6; beams.frustumCulled = false;

    // --- Two islets close enough to see from the decks
    stack(near, { x: 13.4, z: -14.6, y: -1.9, ph: .6, n: 20, layers: [[2.5, 1.15, ROCK[2], '#6a747e', 0, 0, EDGE], [1.8, .42, '#8fb27a', '#7b858e', .1, 0, '#d8e8bc'], [1.05, .32, '#9cc086', '#7f9a6e', .1, -.1, '#e0eec6']] });
    near.push(at(cbox(.72, .62, .6, P.red, { r: .05 }), 13.4, .28, -14.6, 0, .35, 0), at(gable(.95, .42, .84, P.cream), 13.4, .58, -14.6, 0, .35, 0), at(K.paint(new THREE.CircleGeometry(.13, 12), P.ink), 13.5, .32, -14.28, 0, .35, 0), at(spike(.36, 1.1, '#5d8f58'), 14.6, .15, -14.9), at(spike(.27, .8, '#6d9f62'), 12.2, -.05, -14.4));
    stack(near, { x: -18.5, z: -9.5, y: -1.9, ph: 1.9, n: 18, layers: [[1.9, 1.2, ROCK[0], '#69737d', 0, 0, EDGE], [1.15, .4, '#8fb27a', '#7b858e', 0, 0, '#d8e8bc']] }); near.push(at(spike(.42, 1.3, '#5d8f58'), -18.5, .25, -9.5), at(spike(.3, .9, '#6d9f62'), -17.8, 0, -9.1));
    add(K.merge(near), K.mat, { cast: true, name: 'rocks' });

    // ============================================================== SHORE, HILLS, VILLAGE
    const GRASS = ['#6f9c5f', '#7ba869', '#87b374', '#94bd80', '#a1c78c', '#aecf98', '#bad6a4'], SANDY = '#ecd3a0', SOIL = '#a98455', WALLS = ['#fff0d6', '#f6e2c0', '#fbe9d2', '#f3d6b6', '#e9ede0'], ROOFS = [P.red, '#c9503a', '#d9774f', '#2f4f7c', '#3f8f86', '#e0a23a', '#b84a3a'];
    const house = (out, x, y, z, ry, w, h, d) => { // a toy house: chunky walls, a lid of a roof, one chimney, lit panes
      const wall = pick(WALLS), roof = pick(ROOFS), rh = d * R(.42, .6), set = g => at(g, x, y, z, 0, ry, 0); out.push(...[at(block(w, h, d, tone(wall, -.08), wall), 0, h / 2, 0), at(gable(w + .34, rh, d + .42, roof), 0, h - .02, 0), at(block(.3, .7, .3, tone(roof, -.2)), w * .28, h + rh * .75, -d * .12), at(block(.42, .85, .08, pick([P.navy, P.red, '#3f8f86', '#8a5638'])), w * (rng() < .5 ? -.24 : .2), .42, d / 2)].map(set));
      const nx = w > 2.3 ? 3 : 2, ny = h > 2.1 ? 2 : 1, win = () => K.paint(new THREE.PlaneGeometry(.36, .46), '#46707c'); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (rng() < .16) continue; const wx = (i - (nx - 1) / 2) * w / nx, wy = ny > 1 ? h * (.32 + j * .42) : h * .62; pane(set(at(win(), wx, wy, d / 2 + .05)), R(.2, .85)); if (rng() < .5) out.push(set(at(block(.5, .08, .1, P.white), wx, wy - .28, d / 2 + .04))); }
      if (rng() < .7) pane(set(at(win(), w / 2 + .03, h * .55, 0, 0, PI / 2, 0)), R(.2, .85));
    };
    const tree = (out, x, y, z, s) => { const g = pick(['#4f8453', '#5d8f58', '#6d9f62', '#44785a']), stem = h => K.paint(new THREE.CylinderGeometry(.11, .13, h, 5), P.plankDark); if (rng() < .6) out.push(at(spike(.62, 1.9, g, tone(g, .22)), x, y + 1.25 * s, z, 0, rng() * 3, 0, s), at(stem(.5), x, y + .2 * s, z, 0, 0, 0, s)); else out.push(at(orb(.72, g), x, y + 1.15 * s, z, 0, 0, 0, s), at(stem(.8), x, y + .3 * s, z, 0, 0, 0, s)); };
    const hillTown = (out, o, homes, trees) => { // contour boards with homes on the ledges. homes: [layer, bearing in degrees, w, h, d]
      const L = o.layers, tops = []; let y = o.y; for (const l of L) { y += l[1]; tops.push(y); } stack(out, o);
      const spot = (i, a, f) => { const A = blobAt(L[i][0], a, o.ph, o.wob, o.sx, o.sz), N = L[i + 1], B = N ? blobAt(N[0], a, o.ph, o.wob, o.sx, o.sz) : [0, 0]; return [o.x + lerp(B[0] + (N && N[4] || 0), A[0] + (L[i][4] || 0), f), tops[i], o.z + lerp(B[1] + (N && N[5] || 0), A[1] + (L[i][5] || 0), f)]; };
      for (const [i, deg, w, h, d] of homes) { const a = deg * PI / 180, [x, y2, z] = spot(i, a, .46); house(out, x, y2 - .05, z, PI / 2 - a + R(-.18, .18), w, h, d); }
      for (let k = 0; k < trees; k++) { const i = Math.floor(rng() * (L.length - 1)), a = R(-.1, 1.1) * PI, [x, y2, z] = spot(i, a, R(.25, .8)); if (homes.some(q => q[0] === i && Math.abs(q[1] * PI / 180 - a) * L[i][0] < 2.3)) continue; tree(out, x, y2, z, R(.6, 1.05)); } return tops;
    };
    { // west shore, where the promenade meets the land
      const w = [], o = { x: -53, z: 1, y: -2, ph: .9, wob: .05, sx: 1, sz: 1.25, n: 44, b: .16, layers: [[22.6, 1.45, SANDY, '#caa871', 0, 0, '#fff0cf'], [20, .53, GRASS[1], '#b98f5c'], [15.4, 1.6, GRASS[2], SOIL, -1.5, -1], [11.8, 1.7, GRASS[3], SOIL, -2.5, -2], [8.2, 1.8, GRASS[4], SOIL, -3.5, -3], [4.8, 1.8, GRASS[5], SOIL, -4, -4]] };
      hillTown(w, o, [[1, 38, 2.4, 1.8, 2], [1, -28, 2.6, 2.2, 2], [2, 24, 2.5, 2.3, 2], [2, 52, 2.2, 1.8, 1.9], [2, -8, 2.7, 2, 2.1], [2, -36, 2.3, 2.2, 1.9], [3, 40, 2.3, 2.4, 2], [3, 8, 2.6, 1.9, 2], [3, -24, 2.2, 2.3, 1.9], [4, 25, 2.4, 2.2, 2], [4, -12, 2.2, 2.6, 2], [2, 82, 2.4, 1.9, 2]], 36);
      for (let i = 0; i < 15; i++) w.push(at(cbox(.52, .12, 3.2, pick(WALK), { r: .03 }), -34.3 - i * .55, .02 + i * .115, 7.8, 0, 0, -.2)); for (const z of [6.15, 9.45]) for (let i = 0; i < 4; i++) w.push(at(pole(.09, .75, P.cream, 7, P.red), -34.6 - i * 2.4, .05 + i * .5, z));
      for (const z of [5.75, 9.85]) w.push(at(K.lathe([[.24, -3], [.24, .3], [.14, .42], [.13, 3], [0, 3.1]], P.cream, { seg: 9 }), -31.2, 0, z), at(orb(.2, P.red), -31.2, 3.2, z)); w.push(at(cbox(.2, .3, 4.5, P.red, { r: .06 }), -31.2, 2.85, 7.8), at(cbox(.26, .1, 4.7, P.cream, { r: .03 }), -31.2, 3.03, 7.8)); for (const z of [6.7, 8.9]) bulbs.push({ x: -31.2, y: 2.42, z, r: .19, hex: '#ffe2a0', grp: 'A', delay: 0 });
      add(K.merge(w), matFar, { cast: true, name: 'shore' });
    }
    const mill = new THREE.Vector3(); { // the hillside village to the north, stepping up from the water
      const w = [], o = { x: 7, z: -62, y: -2.2, ph: 2.6, wob: .1, sx: 1.3, sz: .86, n: 52, b: .22, layers: [[27, 1.7, SANDY, '#caa871', 0, 0, '#fff0cf'], [24.6, 1.9, GRASS[0], SOIL], [20.6, 2.2, GRASS[1], SOIL, -1, -1], [16.6, 2.3, GRASS[2], SOIL, -2.5, -2], [12.6, 2.4, GRASS[3], SOIL, -4, -3], [8.8, 2.4, GRASS[4], SOIL, -5, -3.5], [5, 2.2, GRASS[5], SOIL, -6, -4]] }, H = [];
      for (const [i, list] of [[1, [28, 42, 55, 68, 81, 95, 110, 126]], [2, [34, 47, 61, 75, 90, 106, 122, 140]], [3, [40, 56, 73, 91, 110, 130]], [4, [50, 72, 96, 122]], [5, [66, 100]]]) for (const a of list) H.push([i, a + R(-2, 2), R(2.4, 3.3), R(2, 3.3), R(2.1, 2.6)]);
      const tops = hillTown(w, o, H, 70), mx = o.x - 6.4, mz = o.z - 4, my = tops[6]; w.push(at(K.lathe([[1.5, 0], [1.1, 3.6], [1.2, 3.7], [.95, 4.4], [0, 4.9]], P.cream, { seg: 12, top: '#f3d6b6' }), mx, my, mz), at(K.lathe([[1.22, 0], [.95, .75], [0, 1.25]], P.red, { seg: 12 }), mx, my + 3.7, mz), at(block(.7, 1.2, .1, P.navy), mx, my + .6, mz + 1.42)); mill.set(mx, my + 3.9, mz + 1.35);
      for (let i = 0; i < 5; i++) { const a = (48 + i * 17) * PI / 180, [x, z] = blobAt(26.6, a, o.ph, o.wob, o.sx, o.sz); w.push(at(block(1.8, 1.5, 2.6, pick([P.coral, P.mint, P.yellow, P.white, '#6fa9c0'])), o.x + x, .1, o.z + z, 0, PI / 2 - a, 0), at(gable(2.9, 1, 2.2, pick(ROOFS)), o.x + x, .84, o.z + z, 0, -a, 0)); } // boat sheds at the foot of the village
      stack(w, { x: 44, z: -40, y: -2.2, ph: 1.2, n: 28, wob: .14, sx: 1.25, layers: [[5, 1.5, SANDY, '#caa871', 0, 0, '#fff0cf'], [4, 1.1, GRASS[1], SOIL], [2.6, 1.1, GRASS[3], SOIL, .4, -.3]] }); house(w, 43, .35, -38.2, .1, 2, 1.6, 1.7); tree(w, 46.4, .4, -39.4, .9); tree(w, 44.8, 1.4, -40.6, 1.1); tree(w, 42.2, .4, -41, .8);
      stack(w, { x: 88, z: -46, y: -2.4, ph: 3.2, n: 28, wob: .14, sx: 1.4, layers: [[7, 1.6, SANDY, '#caa871', 0, 0, '#fff0cf'], [5.6, 1.5, GRASS[0], SOIL], [3.8, 1.5, GRASS[2], SOIL], [2, 1.2, GRASS[4], SOIL]] }); for (let i = 0; i < 6; i++) tree(w, 88 + R(-5, 5), 1, -46 + R(-1, 3), R(.8, 1.3));
      add(K.merge(w), matFar, { name: 'village' });
    }
    { // far hills: standing cut-outs with a pale sawn edge, paler with distance, sinking to open sea in the north-east
      const out = [], ridge = (r, a0, a1, n, hf, y0, base, top, edge, ew) => { const p = [], N = [], c = [], ix = [], CB = col(base), CT = col(top), CE = col(edge); for (let i = 0; i <= n; i++) { const deg = lerp(a0, a1, i / n), a = deg * PI / 180, x = Math.sin(a) * r, z = -Math.cos(a) * r, h = hf(deg); [[y0, CB, .25], [h - ew, CT, .25], [h - ew, CE, .5], [h, CE, 1.4]].forEach(([y, C, up]) => { p.push(x, y, z); const l = Math.hypot(1, up); N.push(-Math.sin(a) / l, up / l, Math.cos(a) / l); c.push(C.r, C.g, C.b); }); if (i) { const q = (i - 1) * 4, b = i * 4; ix.push(q, b, b + 1, q, b + 1, q + 1, q + 2, b + 2, b + 3, q + 2, b + 3, q + 3); } } out.push(rawGeo(p, N, ix, c)); };
      const env = (a, a1, w) => ss(a1, a1 - w, a), front = a => -3 + env(a, 37, 26) * (9.5 + 3.4 * Math.sin(a * .15 + .6) + 2 * Math.sin(a * .36 + 1) + .6 * Math.sin(a * 1.1));
      ridge(176, -130, 50, 150, a => -3 + env(a, 48, 40) * (21 + 6 * Math.sin(a * .09 + 1) + 4 * Math.sin(a * .21 + 2) + 1.2 * Math.sin(a * .6)), -5, '#7fb0bd', '#a8ccd0', '#dcebe4', .9);
      ridge(140, -130, 44, 160, a => -3 + env(a, 42, 34) * (15 + 5 * Math.sin(a * .12 + 3.4) + 3 * Math.sin(a * .27) + .9 * Math.sin(a * .83)), -5, '#5f9e9c', '#86bba8', '#d2e8cc', .75);
      ridge(108, -130, 40, 170, front, -5, '#4c8a72', '#74ab7c', '#cfe3ae', .6);
      ridge(190, 62, 120, 60, a => -3.2 + env(a, 118, 40) * ss(64, 84, a) * (9 + 3 * Math.sin(a * .2)), -5, '#8fb9c6', '#b2d2d6', '#e2efe8', .7);
      for (let i = 0; i < 70; i++) { const deg = R(-100, 30), a = deg * PI / 180, h = front(deg); if (h > 1) tree(out, Math.sin(a) * 107, h - .6 - rng() * .6, -Math.cos(a) * 107, R(1, 1.7)); }
      add(K.merge(out), matFar, { name: 'hills', receive: false });
    }
    const sails = add((() => { const g = [at(K.cyl(.22, .22, .3, P.brass, { seg: 8 }), 0, 0, 0, PI / 2)]; for (let i = 0; i < 4; i++) g.push(at(at(block(.13, 3.1, .08, P.plankDark), 0, 1.6, 0), 0, 0, 0, 0, 0, i * PI / 2), at(at(block(.72, 2.2, .05, i % 2 ? P.coral : P.white), .38, 1.95, 0), 0, 0, 0, 0, 0, i * PI / 2)); return K.merge(g); })(), matFar, { name: 'mill', receive: false }); sails.position.copy(mill);

    // --- Clouds: sawn boards on painted poles, drifting along their slots
    const cloudG = (() => { const g = [], lobe = (x, y, r, z, hex) => g.push(at(board(circle(r, 20), 0, 0, -.35, .35, hex, '#ffffff', '#dfe9ea', .14), x, y, z, PI / 2)); lobe(0, .9, 2.0, 0, '#fdfaf2'); lobe(-2.2, .2, 1.5, .5, '#fffdf7'); lobe(2.1, .35, 1.65, .6, '#fffdf7'); lobe(-.7, -.1, 1.45, .95, '#ffffff'); lobe(3.7, -.35, 1.0, .3, '#f6f7f2'); lobe(-3.7, -.4, .95, .2, '#f6f7f2'); lobe(1.0, -.35, 1.1, 1.2, '#ffffff'); g.push(at(K.lathe([[.13, -34], [.13, 0]], '#f3ead6', { seg: 6 }), 0, -.6, -.5)); return K.merge(g); })();
    const clouds = [[-26, 25, -84, 1.5], [8, 22, -92, 1.25], [34, 29, -104, 1.8], [62, 20, -92, 1.15], [92, 26, -86, 1.5], [122, 21, -70, 1.2], [-58, 27, -66, 1.7]], matCloud = farMat(), cloudM = new THREE.InstancedMesh(cloudG, matCloud, clouds.length); matCloud.emissive = col('#ffeed8'); cloudM.frustumCulled = false; cloudM.name = 'clouds'; root.add(cloudM);

    // ============================================================== PANES, BULBS, HALOS
    const matGlass = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: col('#ffb24d'), emissiveIntensity: 1.5 }); matGlass.onBeforeCompile = s => { s.uniforms.uNight = night; s.uniforms.uFresh = fresh; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aThr; varying float vThr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvThr = aThr;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThr; uniform float uNight, uFresh;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vThr > 1.5 ? uFresh*(.35+.65*uNight) : smoothstep(vThr-.12, vThr+.08, uNight);'); };
    const glassGeo = list => { const n = []; for (const [q, t] of list) for (let i = 0; i < q.attributes.position.count; i++) n.push(t); const g = K.merge(list.map(l => l[0])); g.setAttribute('aThr', new THREE.Float32BufferAttribute(n, 1)); return g; };
    add(glassGeo(glassParts), matGlass, { name: 'windows', receive: false });
    const matBulb = new THREE.MeshStandardMaterial({ roughness: .35 }); matBulb.onBeforeCompile = s => { s.uniforms.uNight = night; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb*vec3(1.,.74,.38)*(.12 + 2.3*smoothstep(.12,.75,uNight));'); };
    const bulbM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), matBulb, bulbs.length); bulbM.frustumCulled = false; bulbM.name = 'bulbs'; root.add(bulbM); bulbs.forEach((b, i) => { b.i = i; put(bulbM, i, b.x, b.y, b.z, 0, 0, 0, .0001); bulbM.setColorAt(i, col(b.hex)); });
    const FL = 2, haloN = bulbs.length + pools.length + 1 + FL, hG = new THREE.InstancedBufferGeometry(); hG.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); hG.setIndex([0, 1, 2, 0, 2, 3]);
    const hP = new THREE.InstancedBufferAttribute(new Float32Array(haloN * 4), 4), hS = new THREE.InstancedBufferAttribute(new Float32Array(haloN * 4), 4), hC = new THREE.InstancedBufferAttribute(new Float32Array(haloN * 3), 3); hG.setAttribute('iP', hP); hG.setAttribute('iS', hS); hG.setAttribute('iC', hC); hG.instanceCount = haloN; // iP: xyz + size. iS: flat?, z stretch, strength, on
    const halo = (i, x, y, z, r, flat, st, k, hex) => { const c = new THREE.Color(hex); hP.setXYZW(i, x, y, z, r); hS.setXYZW(i, flat, st, k, 0); hC.setXYZ(i, c.r, c.g, c.b); }, lampI = bulbs.length + pools.length, ferryI = lampI + 1;
    bulbs.forEach((b, i) => halo(i, b.x, b.y, b.z, b.r * 5.6 + .2, 0, 1, .5, mixH(b.hex, '#ffa53d', .55))); pools.forEach((p, i) => halo(bulbs.length + i, p.x, p.y, p.z, p.r, 1, p.sz ? p.sz / p.r : 1, p.k, p.hex)); halo(lampI, LH.x, LAMP_Y, LH.z, 5.2, 0, 1, .95, '#ffdf9a'); for (let i = 0; i < FL; i++) halo(ferryI + i, 0, -50, 0, 1.3, 0, 1, .55, '#ffb95a');
    const haloU = { uNight: night, uLamp: { value: 0 } }, halos = new THREE.Mesh(hG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: haloU, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      vertexShader: `attribute vec4 iP, iS; attribute vec3 iC; varying vec2 vU; varying vec3 vC; uniform float uNight, uLamp; void main(){ vU = position.xy; float on = iS.w, k = on > 1.5 ? uLamp*(.45+.55*uNight) : on*1.25*smoothstep(.1,.75,uNight); vC = iC*iS.z*k; vec4 m;
        if (iS.x > .5) m = viewMatrix*vec4(iP.xyz + vec3(position.x*iP.w, 0., -position.y*iP.w*iS.y), 1.); else { m = viewMatrix*vec4(iP.xyz, 1.); m.xy += position.xy*iP.w; m.z += .35; } gl_Position = k < .002 ? vec4(2.,2.,2.,1.) : projectionMatrix*m; }`,
      fragmentShader: 'varying vec2 vU; varying vec3 vC; void main(){ float d = max(0., 1.-length(vU)); gl_FragColor = vec4(vC*(d*d*.8 + pow(d,6.)*.55), 1.); }' })); halos.frustumCulled = false; halos.renderOrder = 5; halos.name = 'halos'; root.add(halos);
    const grpT = { A: 99, B: 0, C: 0, F: 0 }, grpOn = g => g === 'F' ? lit : open[g]; let bulbsBusy = true;
    const setBulbs = () => { bulbsBusy = false; for (const b of bulbs) { if (!grpOn(b.grp)) continue; const q = clamp((grpT[b.grp] - b.delay) / .4, 0, 1), u = q - 1; if (q < 1) bulbsBusy = true; put(bulbM, b.i, b.x, b.y, b.z, 0, 0, 0, b.r * (q <= 0 ? .0001 : 1 + u * u * (3.1 * u + 2.1))); hS.array[b.i * 4 + 3] = q; } for (let i = 0; i < pools.length; i++) { const g = pools[i].grp, q = grpOn(g) ? clamp((grpT[g] - 2) / .8, 0, 1) : 0; if (q < 1 && grpOn(g)) bulbsBusy = true; hS.array[(bulbs.length + i) * 4 + 3] = q; } bulbM.instanceMatrix.needsUpdate = true; hS.needsUpdate = true; };

    // ============================================================== LIFE
    // gulls: one mesh, wings bent by the shader
    const gullN = 6, gullG = (() => { const w = [], body = [at(K.lathe([[0, -.42], [.05, -.38], [.13, -.12], [.14, .06], [.1, .24], [0, .33]], P.white, { seg: 9 }), 0, 0, 0, PI / 2), at(orb(.1, P.white), 0, .05, .34), at(K.paint(new THREE.ConeGeometry(.035, .14, 6), P.yellow), 0, .04, .48, PI / 2), at(block(.2, .03, .2, P.white), 0, .01, -.42)], L = [[0, .13, -.12], [.42, .17, -.1], [.8, .05, -.16], [1.02, -.12, -.2]];
      for (const s of S2) for (let i = 0; i < 3; i++) { const [a, f0, b0] = L[i], [b, f1, b1] = L[i + 1], hex = i === 2 ? P.ink : i ? '#c9d6da' : '#e6edec', up = quadTris([s * a, .02, f0], [s * b, .02, f1], [s * b, .02, b1], [s * a, .02, b0]), dn = quadTris([s * a, 0, b0], [s * b, 0, b1], [s * b, 0, f1], [s * a, 0, f0]); w.push(flatGeo(s > 0 ? up : up.reverse(), hex), flatGeo(s > 0 ? dn : dn.reverse(), '#ffffff')); }
      const nB = body.reduce((n, g) => n + g.attributes.position.count, 0), g = K.merge([...body, ...w]), f = new Float32Array(g.attributes.position.count); for (let i = nB; i < f.length; i++) f[i] = Math.abs(g.attributes.position.getX(i)); g.setAttribute('aW', new THREE.BufferAttribute(f, 1)); return g; })();
    const gullA = new THREE.InstancedBufferAttribute(new Float32Array(gullN), 1); gullG.setAttribute('aFl', gullA); const matGull = new THREE.MeshLambertMaterial({ vertexColors: true }); matGull.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aW, aFl;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += aW*aFl + aW*aW*(.22 - .5*aFl); transformed.x *= 1. - .16*abs(aFl);'); };
    const gulls = new THREE.InstancedMesh(gullG, matGull, gullN); gulls.castShadow = true; gulls.frustumCulled = false; gulls.name = 'gulls'; root.add(gulls);
    const GP = [[-4, 7.2, -15.5, 11, 5, .22, 0], [14, 8.4, -17, 14, 6, -.17, 2], [2, 6.8, 22.5, 12, 4.4, .2, 4], [30, 9, -18, 10, 7, .19, 1], [-25, 8, 0, 8, 10, -.16, 3], [10, 12, -28, 22, 9, .11, 5]]; // centre x, height, centre z, radii, speed, phase. None ever crosses the play area (x -10..40, z -7..10)
    // little sail boats far out, a dinghy and a bell buoy close by, a fish
    const boatG = (() => { const sail = (pts, hex) => K.slab(pts, .07, hex, { r: .015 }); return K.merge([board(hull(1.7, 1.5, .68, 22, 1, .85, .5), 0, 0, -.55, .1, P.plank, P.white, P.red, .08), board(hull(1.8, 1.58, .74, 22, 1, .85, .5), 0, 0, .06, .2, P.plank, P.cream, P.cream, .05), at(pole(.07, 4.3, P.plankDark, 6), .15, .1, 0), at(sail([[0, 0], [-.05, 3.3], [-1.9, .12]], P.white), .05, .75, 0, 0, .35, 0), at(sail([[0, 0], [1.25, .1], [.05, 2.6]], P.coral), .28, .8, 0, 0, -.3, 0), at(sail([[0, 0], [0, .3], [-.6, .14]], P.yellow), .15, 4.1, 0)]); })();
    const BP = [[40, -52, 26, 1.7, .021, 0], [74, -34, 18, 1.5, -.026, 2], [18, -31, 20, 1.15, .024, 4], [105, -66, 24, 2.1, .016, 1]], boats = new THREE.InstancedMesh(boatG, matFarInst, BP.length); boats.frustumCulled = false; boats.name = 'boats'; root.add(boats);
    const dinghy = add(K.merge([board(hull(1.15, 1.06, .56, 24, 1, .8, .5), 0, 0, -.5, .02, '#5a3a28', P.navy, P.navy, .05), board(hull(1.24, 1.14, .64, 24, 1, .8, .5), 0, 0, 0, .13, '#6b442f', P.yellow, P.yellow, .06), at(cbox(.26, .06, 1.12, P.cream, { r: .02 }), .25, .17, 0), at(cbox(.26, .06, 1.12, P.cream, { r: .02 }), -.45, .17, 0), at(K.cyl(.03, .03, 1.7, P.plank, { seg: 6 }), .05, .24, .18, 0, .2, PI / 2 - .05), at(cbox(.42, .04, .16, P.red, { r: .015 }), .9, .27, 0, 0, .2, 0)]), K.mat, { name: 'dinghy' });
    const buoy = add(K.merge([K.lathe([[0, -.6], [.5, -.5], [.62, -.1], [.6, .12], [.4, .26], [.3, .3], [0, .3]], P.red, { seg: 14 }), K.lathe([[.63, 0], [.63, .16]], P.white, { seg: 14 }), ...[0, 1, 2].map(i => K.tube([[Math.cos(i * 2.09) * .34, .26, Math.sin(i * 2.09) * .34], [Math.cos(i * 2.09) * .16, 1.2, Math.sin(i * 2.09) * .16]], .035, P.navy, { len: 2, seg: 5 })), at(K.lathe([[.2, 0], [.18, .06], [.06, .16], [0, .18]], P.navy, { seg: 10 }), 0, 1.16, 0), at(K.lathe([[.17, 0], [.12, .1], [.09, .22], [0, .28]], P.brass, { seg: 10 }), 0, .8, 0), at(orb(.05, P.brass), 0, .78, 0), at(orb(.09, P.yellow), 0, 1.4, 0)]), K.mat, { name: 'buoy' });
    const fish = add(K.merge([at(K.lathe([[0, -.5], [.05, -.42], [.17, -.1], [.19, .1], [.13, .34], [0, .46]], P.coral, { seg: 10, top: P.yellow }), 0, 0, 0, 0, 0, 0, .62, 1, 1), at(K.slab([[0, 0], [-.26, -.3], [0, -.2], [.26, -.3]], .07, P.red, { r: .015 }), 0, -.42, 0, 0, PI / 2, 0), at(K.slab([[0, 0], [0, -.3], [.2, -.14]], .05, P.red, { r: .01 }), 0, .1, -.14, 0, PI / 2, 0), at(orb(.035, P.ink), .1, .26, .06), at(orb(.035, P.ink), -.1, .26, .06)]), K.mat, { name: 'fish' }); fish.visible = false;
    const FS = [[-13.5, -4.5], [-14, 3.2], [2, -13], [-7, 13.6], [6, 12.8], [20, -11.5], [28, 12.6], [-5, -12.8], [44.5, -4]]; let fishT = 4, fishI = 0, fishK = 9; const splash = (x, z, n) => { const f = SS._fx; if (f) f.burst('splash', x, -.55, z, { n }); };

    // ============================================================== FERRY: a stack of sawn boards, bow along +x
    const ferry = new THREE.Group(); ferry.name = 'ferry'; ferry.visible = false; root.add(ferry); let wheel, plank; {
      const hs = k => hull(4.0, 3.2, 2.0, 40, k), g = [], dY = .62, wy = dY + 1.27, panes = [];
      g.push(board(hs(.93), 0, 0, -1.7, -.72, P.navy, P.navy, P.navy, .05), board(hs(1), 0, 0, -.74, -.12, P.coral, '#ffa68e', P.coral, .1), board(hs(1.035), 0, 0, -.14, .06, P.cream, P.white, P.cream, .07), board(hs(1), 0, 0, .05, .5, P.coral, '#ffa68e', '#ee7d63', .08), board(hs(1.04), 0, 0, .48, .62, '#d9a066', P.cream, P.cream, .07));
      { const f = board(hs(1.1), 0, 0, -.95, -.62, P.foam, '#ffffff', P.foam, .1), p = f.attributes.position; for (let i = 1; i < p.count; i++) if (p.getY(i) > -.9) p.setY(i, p.getY(i) + .06 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 16)); g.push(f); } // a frill of foam at the waterline
      g.push(at(K.box(4.6, 1.15, 2.8, P.cream, { r: .2, k: 2 }), -.55, dY + .52, 0), at(cbox(4.7, .16, 2.9, P.navy, { r: .05 }), -.55, dY + .12, 0), at(K.box(5.1, .17, 3.3, P.coral, { r: .08, k: 1 }), -.55, dY + 1.14, 0), at(K.box(4.9, .06, 3.1, '#e9b67c', { r: .02, k: 1 }), -.55, dY + 1.24, 0));
      const port = (x, y, z, ry, r = .23) => { g.push(at(K.torus(r, .055, P.navy, { seg: 16, rows: 6 }), x, y, z, 0, ry, 0)); panes.push([at(K.paint(new THREE.CircleGeometry(r, 16), '#2f7f8c', '#a5dadb'), x + Math.sin(ry) * .012, y, z + Math.cos(ry) * .012, 0, ry, 0), .12]); };
      for (const s of S2) for (let i = 0; i < 5; i++) if (!(s < 0 && i === 2)) port(-2.35 + i * .92, dY + .62, s * 1.41, s > 0 ? 0 : PI); for (const z of [-.7, .7]) port(1.76, dY + .62, z, PI / 2); g.push(at(cbox(.7, 1.0, .08, P.coral, { r: .04 }), -.51, dY + .52, -1.4));
      g.push(at(K.box(1.5, 1.0, 1.7, P.cream, { r: .16, k: 2 }), .75, wy + .5, 0), at(K.box(1.85, .16, 2.1, P.navy, { r: .08, k: 1 }), .72, wy + 1.05, 0), at(K.lathe([[.62, 0], [.5, .14], [.2, .22], [0, .24]], P.navy, { seg: 16 }), .72, wy + 1.12, 0), at(orb(.09, P.brass), .72, wy + 1.42, 0)); for (const z of [-.4, .4]) port(1.51, wy + .55, z, PI / 2, .22); for (const s of S2) port(.72, wy + .55, s * .86, s > 0 ? 0 : PI, .24);
      g.push(...[K.lathe([[.5, 0], [.44, .12], [.42, 1.3], [.47, 1.34], [.47, 1.46], [.4, 1.5], [.4, 1.72], [.46, 1.74], [.44, 1.86], [.33, 1.86], [.33, 1.6], [0, 1.6]], P.navy, { seg: 20 }), at(K.lathe([[.43, 0], [.462, .01], [.456, .45], [.42, .46]], P.coral, { seg: 20 }), 0, .55, 0), at(K.lathe([[.43, 0], [.48, .01], [.48, .1], [.43, .11]], P.cream, { seg: 20 }), 0, .46, 0), at(K.lathe([[.42, 0], [.475, .01], [.475, .1], [.42, .11]], P.cream, { seg: 20 }), 0, .97, 0)].map(q => at(q, -1.1, wy - .03, 0, 0, 0, .06))); // funnel
      for (const s of S2) { for (let i = 0; i < 6; i++) g.push(at(pole(.035, .42, P.white, 5), -2.9 + i * .92, wy, s * 1.48)); g.push(at(cbox(4.75, .06, .07, P.white, { r: .02 }), -.6, wy + .42, s * 1.48)); } g.push(at(cbox(.07, .06, 3.0, P.white, { r: .02 }), -2.95, wy + .42, 0));
      for (const x of [-1.74, 1.46]) { g.push(at(K.torus(.24, .075, P.white, { seg: 18, rows: 6 }), x, wy + .2, 1.56)); for (let i = 0; i < 4; i++) g.push(at(at(K.torus(.24, .08, P.red, { seg: 4, rows: 6, arc: .5 }), 0, 0, 0, 0, 0, i * PI / 2 + .5), x, wy + .2, 1.56)); }
      g.push(at(pole(.05, 1.9, P.cream, 7), 3.05, .55, 0), at(orb(.09, P.brass), 3.05, 2.5, 0), at(flatGeo([[0, 0, .02], [-.95, -.24, .02], [0, -.5, .02], [0, -.5, -.02], [-.95, -.24, -.02], [0, 0, -.02]], P.yellow), 3.02, 2.4, 0)); for (const s of S2) for (let i = 0; i < 4; i++) g.push(at(pole(.04, .4, P.white, 5), 1.95 + i * .5, .6, s * (1.62 - i * i * .12))); g.push(...barrel(2.2, -.5, .5).map(q => at(q, 0, .62, 0)));
      for (const s of S2) g.push(at(cbox(1.7, .2, .16, P.cream, { r: .05 }), -3.75, .12, s * 1.28, 0, 0, .1)); // arms that carry the stern wheel
      add(K.merge(g), K.mat, { cast: true, to: ferry, name: 'ferry hull' }); add(glassGeo(panes), matGlass, { to: ferry, receive: false, name: 'ferry panes' });
      const w = []; for (let i = 0; i < 9; i++) for (const q of [at(cbox(.09, .34, 2.2, i % 3 ? P.red : P.cream, { r: .02 }), 0, .78, 0), at(cbox(.06, .9, .06, P.cream, { r: .015 }), 0, .45, 1.0), at(cbox(.06, .9, .06, P.cream, { r: .015 }), 0, .45, -1.0)]) w.push(at(q, 0, 0, 0, 0, 0, i / 9 * PI * 2)); for (const z of S2) w.push(at(K.torus(.8, .05, P.navy, { seg: 24, rows: 5 }), 0, 0, z), at(K.cyl(.16, .16, .16, P.brass, { seg: 10 }), 0, 0, z, PI / 2)); wheel = add(K.merge(w), K.mat, { cast: true, to: ferry, name: 'ferry wheel' }); wheel.position.set(-4.05, .14, 0);
      const pg = []; for (let i = 0; i < 7; i++) pg.push(at(cbox(1.1, .09, .36, tone(P.plank, i % 2 ? .1 : -.06), { r: .02 }), 0, .02, -.2 - i * .37)); for (const s of S2) pg.push(at(cbox(.07, .07, 2.6, P.cream, { r: .02 }), s * .53, .07, -1.3), at(pole(.035, .5, P.cream, 5), s * .53, .05, -.15), at(pole(.035, .5, P.cream, 5), s * .53, .05, -2.4), rope([s * .53, .5, -.15], [s * .53, .5, -2.4], .12, '#ead6ab', .03)); plank = add(K.merge(pg), K.mat, { cast: true, to: ferry, name: 'gangplank' }); plank.position.set(0, .56, -1.95);
    }
    const wake = add((() => { const p = [], n = [], c = [], ix = [], C = col(P.foam); let k = 0; for (const s of S2) for (let i = 0; i <= 14; i++) { const t = i / 14, w = .26 * (1 - t * .8) * (1 + .5 * Math.sin(i * 2.1)); for (const e of S2) { p.push(-3.4 - t * 9, 0, s * (1.2 + t * 2.7) + e * w); n.push(0, 1, 0); c.push(C.r, C.g, C.b); } if (i < 14) ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k, k + 2, k + 1, k + 1, k + 2, k + 3); k += 2; } return rawGeo(p, n, ix, c); })(), matFar, { to: ferry, name: 'wake' }); wake.position.y = -.5;
    let gangK = 0, ferryV = 0, ferryPX = 0, ferryPZ = 0, puffAcc = 0, chimAcc = 0; const bez = (a, i, t) => { const u = 1 - t; return u * u * u * a[i] + 3 * u * u * t * a[i + 2] + 3 * u * t * t * a[i + 4] + t * t * t * a[i + 6]; }, IN = [-84, 21, -46, 17.5, -16, 13.2, D.FERRY.x, D.FERRY.z], OUT = [D.FERRY.x, D.FERRY.z, 12, 13.2, 34, 19, 70, 46];
    // puffs: wooden cotton balls from the funnel and the boathouse chimney
    const PN = 26, puffM = new THREE.InstancedMesh(K.merge([at(orb(.62, '#ffffff', 1), 0, .1, 0), at(orb(.48, '#f6f1e8', 1), .56, -.08, .1), at(orb(.44, '#fffdf8', 1), -.5, -.1, .16), at(orb(.36, '#f6f1e8', 1), .1, -.2, .45)]), farMat(), PN), pf = Array.from({ length: PN }, () => ({ t: 9, l: 1, x: 0, y: 0, z: 0, s: 1, f: .6, vx: 0, vz: 0 })), SMOKE = col('#efe4d2'), STEAM = col('#ffffff'); for (let i = 0; i < PN; i++) puffM.setColorAt(i, STEAM); puffM.frustumCulled = false; puffM.name = 'puffs'; root.add(puffM); let pfI = 0; const puff = (x, y, z, s, l, funnel) => { const p = pf[pfI]; puffM.setColorAt(pfI, funnel ? SMOKE : STEAM); puffM.instanceColor.needsUpdate = true; pfI = (pfI + 1) % PN; p.t = 0; p.l = l; p.x = x; p.y = y; p.z = z; p.s = s; p.f = funnel ? .35 : .6; p.vx = (funnel ? .15 : .35) + rng() * .3; p.vz = funnel ? .35 + rng() * .25 : -.12 + rng() * .2; };

    // ============================================================== THE DAY
    const dir = new THREE.Vector3(0, 1, 0), white = new THREE.Color(1, 1, 1), DEG = PI / 180, aim = (v, az, el) => v.set(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG));
    const setDay = p => {
      let i = 0; while (i < KC.length - 2 && p >= KC[i + 1].p) i++; const a = KC[i], b = KC[i + 1], t = clamp((p - a.p) / (b.p - a.p), 0, 1);
      skyU.uTop.value.copy(a.top).lerp(b.top, t); skyU.uMid.value.copy(a.mid).lerp(b.mid, t); skyU.uLow.value.copy(a.low).lerp(b.low, t); sun.color.copy(a.key).lerp(b.key, t); hemi.color.copy(a.hs).lerp(b.hs, t); hemi.groundColor.copy(a.hg).lerp(b.hg, t); sun.intensity = lerp(a.kI, b.kI, t); hemi.intensity = lerp(a.hI, b.hI, t); api.night = night.value = lerp(a.n, b.n, t);
      // the key light swaps between sun and moon at the two moments its power is zero, so no shadow ever jumps
      const moonlit = p > .745 && p < .935, tb = moonlit ? AZ_MOON : AZ_SUN, q = !moonlit && p > .9 ? p - 1 : p; let j = 0; while (j < tb.length - 2 && q >= tb[j + 1][0]) j++; const A = tb[j], B = tb[j + 1], u = clamp((q - A[0]) / (B[0] - A[0]), 0, 1); aim(dir, lerp(A[1], B[1], u), lerp(A[2], B[2], u));
      const s = (q + .065) / .775 * PI, m = clamp((p - .715) / .25, 0, 1); aim(skyU.uSun.value, 41 + 21 * Math.cos(s), 25 * Math.sin(s) - 2.5); aim(skyU.uMoon.value, lerp(60, 28, m), 9.5 * Math.sin(m * PI) - 2.6);
      const dusk = ss(.5, .66, q) * ss(.76, .7, q) + ss(-.075, -.03, q) * ss(.09, 0, q); skyU.uGlow.value.setRGB(1, .72 - .2 * dusk, .34).multiplyScalar((.42 + .55 * dusk) * (1 - ss(.72, .76, p) * ss(.95, .925, p))); skyU.uDisc.value.setRGB(1, .93 - .13 * dusk, .7 - .25 * dusk); skyU.uRay.value.setRGB(1, .77 - .2 * dusk, .33 - .06 * dusk);
      const S = moonlit ? skyU.uMoon.value : skyU.uSun.value; seaU.uSunXZ.value.set(S.x, S.z).normalize(); if (moonlit) seaU.uGlint.value.setRGB(.5, .62, .8).multiplyScalar(ss(.76, .8, p) * ss(.92, .89, p) * .9); else seaU.uGlint.value.setRGB(1.3, .82, .36).multiplyScalar((.35 + .9 * dusk) * ss(.745, .7, q) * ss(-.065, -.03, q));
      scene.fog.color.copy(skyU.uLow.value); matCloud.emissiveIntensity = .3 * (1 - night.value); K.uniforms.uRim.value.copy(skyU.uMid.value).convertSRGBToLinear().lerp(white, .25); K.uniforms.uRimAmt.value = .22 + .1 * night.value;
    };
    // the shadow box follows the focus, slides towards what the camera sees, and lands on whole texels
    const ax = new THREE.Vector3(), ay = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), tg = new THREE.Vector3(); let boxR = 0;
    const placeSun = (fx, fz) => {
      const dist = cam.seen ? Math.hypot(cam.x - fx, cam.y, cam.z - fz) : 22, flat = 1 - ss(.22, .62, cam.pitch), r = Math.ceil(clamp(dist * lerp(.8, 1.35, flat), 15, 44) / 2) * 2; if (Math.abs(r - boxR) > 1) { boxR = r; const c = sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); }
      const k = dist * lerp(.09, .42, flat), px = 2 * boxR / sun.shadow.mapSize.x; ax.crossVectors(UP, dir).normalize(); ay.crossVectors(dir, ax); tg.set(fx + cam.dx * k, 0, fz + cam.dz * k); const u = Math.round(tg.dot(ax) / px) * px, v = Math.round(tg.dot(ay) / px) * px, w = tg.dot(dir); tg.set(0, 0, 0).addScaledVector(ax, u).addScaledVector(ay, v).addScaledVector(dir, w); sun.target.position.copy(tg); sun.position.copy(tg).addScaledVector(dir, 62);
    };

    // ============================================================== API
    let dustT = 9, dustX = 0; const openZone = (z, instant) => {
      if (!X1[z] || open[z]) return; if (z === 'C' && !open.B) openZone('B', true); open[z] = true; zoneMesh[z].visible = true; zoneT[z].value = grpT[z] = instant ? 99 : 0; promX = X1[z]; bulbsBusy = true; dustT = instant ? 9 : 0; dustX = X1[z] - 16; barFrom = X1[z] - 15.94; barTo = z === 'B' ? 24.06 : null;
      if (instant) { barT = 9; barrier.position.set(barTo ?? 0, 0, 0); barrier.rotation.z = 0; barrier.scale.y = 1; barrier.visible = barTo !== null; } else barT = 0; setPosts();
    };
    const relight = instant => { if (lit) return; lit = true; fest.visible = beams.visible = true; zoneT.F.value = grpT.F = instant ? 99 : -.6; bulbsBusy = true; hS.array[lampI * 4 + 3] = 2; hS.needsUpdate = true; if (instant) { fresh.value = lampK = 1; nailed.visible = false; } };
    const setQuality = q => { low = q === 'low'; const n = low ? 1024 : 2048; if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } waves.forEach((w, i) => { w.m.castShadow = !low && i < 3; }); cloudM.count = low ? 4 : clouds.length; gulls.castShadow = !low; gulls.count = low ? 4 : gullN; };
    const api = {
      sun, hemi, root, night: 0, openZone, relight, setQuality, get lit() { return lit; },
      update(dt, t, state, focus, phase = state?.dayPhase ?? 0) {
        dt = Math.min(dt || 0, .1); T = time.value += dt; const st = state || {}, z = st.zones || {}, fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;
        if (z.B && !open.B) openZone('B', first); if (z.C && !open.C) openZone('C', first); if (st.lit && !lit) relight(first); first = false; // safety net if nobody called us
        setDay(phase); placeSun(fx, fz);
        // planks, props, garlands, bulbs
        for (const k in grpT) if (k !== 'A' && grpOn(k)) { if (zoneT[k].value < 8) { zoneT[k].value += dt; if (k !== 'F') setPosts(); } if (grpT[k] < 8) grpT[k] += dt; } if (bulbsBusy) setBulbs();
        if (dustT < 1.75) { const a = dustT; dustT += dt; if (SS._fx && dustT > .5 && Math.floor(a * 7) !== Math.floor(dustT * 7)) SS._fx.burst('puff', dustX + (dustT - .5) / 1.2 * 16, .05, -5 + rng() * 13, { n: 6, s: .6 }); }
        if (barT < 2.2) { barT += dt; const b = barrier; if (barT < .7) { const k = barT / .7; b.position.set(barFrom + k * 1.6, Math.sin(k * PI * .9) * 1.5 - k * k * 3, 0); b.rotation.z = -k * 2.2; } else if (barTo === null) b.visible = false; else { const k = clamp((barT - 1.5) / .5, 0, 1), u = k - 1; b.rotation.z = 0; b.position.set(barTo, k <= 0 ? -3 : 0, 0); b.scale.y = Math.max(.001, 1 + u * u * (3.1 * u + 2.1)); } }
        setFoam();
        // lighthouse
        if (lit) { fresh.value = Math.min(1, fresh.value + dt / 2.2); lampK = Math.min(1, lampK + dt / 1.6); if (nailed.visible) { nailed.scale.setScalar(Math.max(.001, 1 - fresh.value * 2)); if (fresh.value > .5) nailed.visible = false; } }
        const lamp = lampK * (lampK > 0 && lampK < 1 && Math.sin(T * 41) < -.2 ? .35 : 1); lens.material.color.copy(lensOff).lerp(lensOn, lamp).multiplyScalar(1 + lampK * .6); haloU.uLamp.value = lamp; beams.rotation.y = -T * .34; beamU.uAmt.value = lamp * lerp(.16, .5, night.value); beamU.uSouth.value = lerp(.06, .4, 1 - ss(.22, .62, cam.pitch)); // low cinematic cameras keep more of the sweep
        sails.rotation.z = T * .5;
        for (let i = 0; i < clouds.length; i++) { const c = clouds[i]; put(cloudM, i, c[0] + 7 * Math.sin(T * .03 + i * 1.9), c[1] + .35 * Math.sin(T * .3 + i), c[2], 0, -.12 + i * .03, .012 * Math.sin(T * .4 + i), c[3]); } cloudM.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < gullN; i++) { const g = GP[i], a = T * g[5] + g[6], s = Math.sign(g[5]), dx = -Math.sin(a) * g[3] * s, dz = (Math.cos(a) * g[4] + 2.4 * Math.cos(a * 2)) * s, b = Math.sin(T * .7 + i * 2.1); gullA.array[i] = b > .1 ? Math.sin(T * 7 + i) * .42 * Math.min(1, (b - .1) * 3) : .06 * Math.sin(T * 1.3 + i); put(gulls, i, g[0] + Math.cos(a) * g[3], g[1] + .5 * Math.sin(T * .6 + i), g[2] + Math.sin(a) * g[4] + Math.sin(a * 2) * 1.2, 0, Math.atan2(dx, dz), -s * .28, .95); } gulls.instanceMatrix.needsUpdate = true; gullA.needsUpdate = true;
        for (let i = 0; i < BP.length; i++) { const b = BP[i], a = T * b[4] + b[5]; put(boats, i, b[0] + Math.sin(a) * b[2], -.75 + .1 * Math.sin(T * .9 + i), b[1] + Math.cos(a * .7) * 5, .05 * Math.sin(T * .8 + i), Math.cos(a) * b[4] > 0 ? .1 : PI - .1, .06 * Math.sin(T * .7 + i * 2), b[3]); } boats.instanceMatrix.needsUpdate = true;
        dinghy.position.set(-15.2 + .12 * Math.sin(T * .5), -.62 + .05 * Math.sin(T * 1.1), 4.35 + .08 * Math.sin(T * .6)); dinghy.rotation.set(.05 * Math.sin(T * 1.2), .28 + .06 * Math.sin(T * .4), .05 * Math.sin(T * .9)); buoy.position.set(-13.8, -.66 + .07 * Math.sin(T * 1.3), -10.8); buoy.rotation.set(.13 * Math.sin(T * 1.1), T * .1, .13 * Math.sin(T * 1.45 + 1));
        // a fish now and then
        if (fishK < 1) { const o = FS[fishI], k0 = fishK, k = fishK += dt / .95; fish.visible = k < 1; fish.position.set(o[0] + (k - .5) * 1.7, -1 + 7 * k * (1 - k), o[1]); fish.rotation.z = -PI / 2 + Math.atan2(7 * (1 - 2 * k), 1.7); if (k0 < .06 && k >= .06) splash(o[0] - .75, o[1], 8); if (k0 < .93 && k >= .93) splash(o[0] + .8, o[1], 12); }
        else if ((fishT -= dt) < 0) { fishT = 7 + rng() * 9; let bd = 1e9; for (let i = 0; i < 4; i++) { const j = Math.floor(rng() * FS.length), q = FS[j], d = Math.hypot(q[0] - fx, q[1] - fz) + rng() * 6, dry = (q[0] > -10 && q[0] < promX && q[1] > -7 && q[1] < 9.8) || (Math.abs(q[1] - 13) < 1.4 && ferry.visible && q[0] < 9); if (!dry && d < bd) { bd = d; fishI = j; fishK = 0; } } }
        // ferry
        const f = st.ferry || {}, ph = f.phase || 'away', on = ph !== 'away'; ferry.visible = on;
        if (on) {
          const tt = clamp(f.t ?? 1, 0, 1), W = ph === 'leaving' ? OUT : IN, u = ph === 'docked' ? 1 : ph === 'leaving' ? Math.pow(tt, 1.9) : 1 - Math.pow(1 - tt, 2.3), x = bez(W, 0, u), zz = bez(W, 1, u), u0 = Math.max(0, u - .01), u1 = Math.min(1, u + .01), hx2 = bez(W, 0, u1) - bez(W, 0, u0), hz = bez(W, 1, u1) - bez(W, 1, u0), ry = -Math.atan2(hz, hx2), c = Math.cos(ry), s = Math.sin(ry);
          const v = dt > 0 ? Math.min(1, Math.hypot(x - ferryPX, zz - ferryPZ) / dt / 9) : ferryV; ferryV += (v - ferryV) * Math.min(1, dt * 4); ferryPX = x; ferryPZ = zz; gangK = clamp(gangK + (ph === 'docked' ? dt / .7 : -dt / .35), 0, 1);
          ferry.position.set(x, .05 * Math.sin(T * 1.25), zz); ferry.rotation.set(.018 * Math.sin(T * .9), ry, .014 * Math.sin(T * 1.1 + 1) + ferryV * .012); wheel.rotation.z -= dt * (.12 + ferryV * 5.5); plank.rotation.x = lerp(1.42, -.21, ss(0, 1, gangK)) + .012 * Math.sin(T * 1.25); wake.visible = ferryV > .04; wake.scale.set(.35 + ferryV * .8, 1, .6 + ferryV * .5);
          puffAcc += dt * (.9 + ferryV * 3.2); if (puffAcc > 1) { puffAcc = 0; puff(x - 1.22 * c, 3.85, zz + 1.22 * s, .17 + ferryV * .06, 1.6, true); }
          for (let i = 0; i < FL; i++) { const lx = i ? 3.05 : .72; hP.setXYZW(ferryI + i, x + lx * c, i ? 2.5 : 3.3, zz - lx * s, i ? 1.3 : 1); hS.array[(ferryI + i) * 4 + 3] = 1; } hP.needsUpdate = hS.needsUpdate = true;
        } else if (hS.array[ferryI * 4 + 3]) { gangK = 0; for (let i = 0; i < FL; i++) hS.array[(ferryI + i) * 4 + 3] = 0; hS.needsUpdate = true; }
        chimAcc += dt; if (chimAcc > 1.5) { chimAcc = 0; puff(-6.4, 5.05, -8.9, .22, 3.2); }
        for (let i = 0; i < PN; i++) { const p = pf[i], k = (p.t += dt) / p.l; if (k >= 1) { put(puffM, i, 0, -40, 0, 0, 0, 0, .0001); continue; } const q = (k < .25 ? .45 + k / .25 * .55 : 1 + (k - .25) * .5) * (k > p.f ? 1 - (k - p.f) / (1 - p.f) : 1); put(puffM, i, p.x + p.vx * p.t * (.6 + p.t * .3), p.y + p.t * .85, p.z + p.vz * p.t, 0, i, 0, Math.max(p.s * q, .0001)); } puffM.instanceMatrix.needsUpdate = true;
        halos.visible = night.value > .1 || lampK > 0;
      },
    };
    setQuality(quality); setPosts(); setFoam(); setBulbs(); setDay(0); placeSun(0, 0); return api;
  };
})();
