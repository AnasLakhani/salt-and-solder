/* Salt & Solder: painted-wood geometry kit. Everything in the 3D world is built from these pieces.
   Each maker returns a BufferGeometry already painted with vertex colours, so any number of parts can be merged into ONE draw call. */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};
  SS.palette = {
    seaDeep: '#0d5566', sea: '#17808c', seaLight: '#4fb5b0', foam: '#eaf6ee',
    plank: '#e3b27a', plankMid: '#cf9660', plankDark: '#94603e', bark: '#6b442f',
    red: '#dc4430', yellow: '#f5b935', navy: '#22375a', cream: '#fff4de', coral: '#f58a70', mint: '#9fdabf', sky: '#93cfe4', white: '#fffdf7', ink: '#16323d', brass: '#d9a441', rock: '#7d8794', moss: '#7fa867',
  };
  if (typeof THREE === 'undefined') return;
  const K = SS.kit = {}, col = K.col = hex => new THREE.Color(hex).convertSRGBToLinear();

  // paint(geo, hex[, hexTop]) sets a flat colour, or a bottom-to-top blend.
  const paint = K.paint = (g, a, b) => {
    const p = g.attributes.position, c = new Float32Array(p.count * 3), A = col(a), B = b && col(b), o = new THREE.Color(); let lo = 1e9, hi = -1e9;
    if (B) for (let i = 0; i < p.count; i++) { const y = p.getY(i); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    for (let i = 0; i < p.count; i++) { o.copy(A); if (B) o.lerp(B, (p.getY(i) - lo) / (hi - lo || 1)); c[i * 3] = o.r; c[i * 3 + 1] = o.g; c[i * 3 + 2] = o.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  };
  // at(geo, x,y,z, rx,ry,rz, sx,sy,sz) bakes a transform into the geometry and returns it.
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  K.at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)));

  // Rounded box centred on the origin. o: {r: edge radius, k: edge segments 1-3, top: second colour}
  K.box = (w, h, d, hex, o = {}) => {
    const k = o.k || 2, n = 2 * k + 1, r = Math.min(o.r ?? 0.05, w / 2.01, h / 2.01, d / 2.01), g = new THREE.BoxGeometry(w, h, d, n, n, n), p = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3(), H = [w / 2, h / 2, d / 2];
    for (let i = 0; i < p.count; i++) {
      const q = [p.getX(i), p.getY(i), p.getZ(i)].map((a, j) => { const u = Math.round((a / (2 * H[j]) + .5) * n); return u <= k ? -H[j] + r * u / k : H[j] - r * (n - u) / k; });
      v.set(...q); c.set(...q.map((a, j) => Math.max(-H[j] + r, Math.min(H[j] - r, a)))); v.sub(c).normalize(); N.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r).add(c); p.setXYZ(i, v.x, v.y, v.z);
    }
    return paint(g, hex, o.top);
  };
  // Lathe from [[radius, y], ...] bottom to top.
  K.lathe = (pts, hex, o = {}) => paint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), o.seg || 20), hex, o.top);
  // Cylinder / cone with a soft bevel, centred on the origin.
  K.cyl = (rt, rb, h, hex, o = {}) => { const b = Math.min(o.r ?? 0.03, h / 2.1, Math.max(rt, rb) / 2), H = h / 2, t = Math.max(rt - b, 0), u = Math.max(rb - b, 0); return K.lathe([[0, -H], [u * .98, -H], [u, -H], [rb, -H + b], [rt, H - b], [t, H], [t * .98, H], [0, H]], hex, o); };
  K.cone = (r, h, hex, o = {}) => K.cyl(0.02, r, h, hex, o);
  K.ball = (r, hex, o = {}) => paint(new THREE.SphereGeometry(r, o.seg || 18, o.rows || 14), hex, o.top);
  K.torus = (R, r, hex, o = {}) => paint(new THREE.TorusGeometry(R, r, o.rows || 8, o.seg || 24, o.arc || Math.PI * 2), hex);
  K.tube = (pts, r, hex, o = {}) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), o.len || 20, r, o.seg || 8, !!o.closed), hex);
  // Extruded outline [[x,y],...] or THREE.Shape, thickness along z, centred in z.
  K.slab = (shape, depth, hex, o = {}) => { if (Array.isArray(shape)) { const s = new THREE.Shape(); shape.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); shape = s; } const b = o.r ?? 0.02, g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(depth - 2 * b, .001), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: o.curve || 12 }); g.translate(0, 0, -depth / 2 + b); return paint(g, hex, o.top); };

  // Merge painted geometries into one (position, normal, color, index).
  K.merge = list => {
    list = list.flat(Infinity).filter(Boolean); let v = 0, n = 0; for (const g of list) { v += g.attributes.position.count; n += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(v * 3), N = new Float32Array(v * 3), C = new Float32Array(v * 3), I = v > 65535 ? new Uint32Array(n) : new Uint16Array(n); let a = 0, b = 0;
    for (const g of list) { if (!g.attributes.color) paint(g, '#ffffff'); const c = g.attributes.position.count; P.set(g.attributes.position.array, a * 3); N.set(g.attributes.normal.array, a * 3); C.set(g.attributes.color.array, a * 3); if (g.index) for (let i = 0; i < g.index.count; i++) I[b++] = g.index.getX(i) + a; else for (let i = 0; i < c; i++) I[b++] = i + a; a += c; g.dispose(); }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(N, 3)); m.setAttribute('color', new THREE.BufferAttribute(C, 3)); m.setIndex(new THREE.BufferAttribute(I, 1)); return m;
  };

  // The one shared material: matte paint over wood, faint grain, soft sky rim. For Mesh only; see matInst and matInstCol below.
  K.uniforms = { uRim: { value: new THREE.Color(.55, .75, .85) }, uRimAmt: { value: .22 } };
  const woody = m => { m.onBeforeCompile = s => { Object.assign(s.uniforms, K.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOP; uniform vec3 uRim; uniform float uRimAmt;
      float h3(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1. + (n3(vOP*vec3(17.,2.2,17.))-.5)*.10 + (n3(vOP*3.1)-.5)*.05;')
      .replace('#include <output_fragment>', 'outgoingLight += uRim * uRimAmt * diffuseColor.rgb * pow(1.-saturate(dot(normal, normalize(vViewPosition))), 2.6);\n#include <output_fragment>'); }; return m; };
  K.mat = woody(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .74, metalness: 0 }));
  // Same paint for InstancedMesh. Never share K.mat with instancing: r149 reuses the wrong shader variant and things turn black.
  K.matInst = woody(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .74, metalness: 0 }));     // InstancedMesh WITHOUT instanceColor
  K.matInstCol = woody(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .74, metalness: 0 }));  // InstancedMesh WITH instanceColor (setColorAt)
  K.matSoft = woody(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .74, metalness: 0, transparent: true })); // for things that fade
  // Self-lit paint for bulbs, screens, windows.
  K.glow = (hex, power = 1) => { const m = new THREE.MeshBasicMaterial({ color: col(hex).multiplyScalar(power) }); m.toneMapped = false; return m; };
  K.mesh = (geo, o = {}) => { const m = new THREE.Mesh(Array.isArray(geo) ? K.merge(geo) : geo, o.mat || K.mat); m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false; return m; };
})();
