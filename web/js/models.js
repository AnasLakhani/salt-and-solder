/* Salt & Solder: every modelled thing that is not the world itself. Birds, goods, stations, pads, bubbles.
   Shapes are turned, sawn and carved by the small makers in part 1, painted with vertex colours and merged, so one model is a handful of draw calls.
   Models face +z, stand on y = 0. API: SS.models.{item, itemH, bird, animate, station, pad, bubble, mood, arrow, bottle}. */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};
  if (typeof THREE === 'undefined' || !SS.kit) return;
  const K = SS.kit, P = SS.palette, D = SS.data, M = SS.models = {}, at = K.at;
  const { PI, sin, cos, abs, min, max, pow, sqrt, hypot, atan2, acos, asin, exp, floor } = Math, TAU = PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  // Extra paints on top of the shared palette. '#hex*1.5' means self-bright paint.
  const INK = '#22303b', WHITE = '#fff9ee', CREAM = P.cream, BRASS = '#e0a02e', STEEL = '#a9bac2', LEATHER = '#7b4a2e', ORANGE = '#f27a2c', MUSTARD = '#f2ae22';
  // per product: a main, b light partner, d deep partner
  const FINE = SS.detail || 1;                                             // pictures for posters and the app icon ask for finer geometry before this file loads; the game leaves it at 1
  const HUE = {
    radio: { a: '#cf2a20', b: CREAM, d: '#8f1f18' }, lamp: { a: P.yellow, b: CREAM, d: '#c98412' }, camera: { a: '#22868e', b: CREAM, d: P.navy },
    gram: { a: '#f0745a', b: CREAM, d: '#b8463a' }, telly: { a: '#7ccaa4', b: CREAM, d: '#3d8c71' }, robot: { a: '#5db4d8', b: CREAM, d: '#2f7da6' },
  };

  /* ---------------------------------------------------------------- 1. makers */
  const paints = {}, ink = s => paints[s] || (paints[s] = (() => { const [h, k] = s.split('*'), c = K.col(h); return k ? c.multiplyScalar(+k) : c; })());
  const make = (p, n, c, i) => { const g = new THREE.BufferGeometry(), A = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k); g.setAttribute('position', A(p, 3)); g.setAttribute('normal', A(n, 3)); g.setAttribute('color', A(c, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(i), 1)); return g; };

  // Grid of points -> skin. Colour is chosen per cell, so paint edges stay crisp while shading stays smooth. Normals are area weighted: small bevels read as rounded edges.
  const sheet = (rows, hex, o = {}) => {
    const n = rows.length, W = rows[0].length, m = o.wrap ? W : W - 1, tone = typeof hex === 'function' ? hex : () => hex; let N = o.normals;
    const area = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); };
    if (!N) {
      N = rows.map(r => r.map(() => [0, 0, 0]));
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) {
        const k = (j + 1) % W, a = rows[i][j], b = rows[i][k], c = rows[i + 1][k], d = rows[i + 1][j], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [N[i][j], N[i][k], N[i + 1][k], N[i + 1][j]]) { q[0] += x; q[1] += y; q[2] += z; }
      }
      const pool = l => { const s = [0, 0, 0]; for (const q of l) for (let e = 0; e < 3; e++) s[e] += q[e]; for (const q of l) for (let e = 0; e < 3; e++) q[e] = s[e]; };
      rows.forEach((r, i) => { if (r.every(p => abs(p[0] - r[0][0]) + abs(p[1] - r[0][1]) + abs(p[2] - r[0][2]) < 1e-5)) pool(N[i]); });
      if (o.loop) for (let j = 0; j < W; j++) pool([N[0][j], N[n - 1][j]]);
    }
    const pos = [], nor = [], col = [], idx = [], seen = new Map();
    const v = (i, j, h) => { const key = h + '/' + i + '/' + j; let q = seen.get(key); if (q === undefined) { seen.set(key, q = pos.length / 3); const a = rows[i][j], b = N[i][j], l = hypot(b[0], b[1], b[2]) || 1, c = ink(h); pos.push(a[0], a[1], a[2]); nor.push(b[0] / l, b[1] / l, b[2] / l); col.push(c.r, c.g, c.b); } return q; };
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) {
      const h = tone(i, j), k = (j + 1) % W; if (!h) continue; const a = rows[i][j], b = rows[i][k], c = rows[i + 1][k], d = rows[i + 1][j];
      if (area(a, b, c) > 1e-8) idx.push(v(i, j, h), v(i, k, h), v(i + 1, k, h)); if (area(a, c, d) > 1e-8) idx.push(v(i, j, h), v(i + 1, k, h), v(i + 1, j, h));
    }
    return make(pos, nor, col, idx);
  };
  // Turned on a lathe: [[radius, y, colour from here up?], ...] bottom to top. Repeat a point for a hard edge.
  const turn = (prof, hex, o = {}) => {
    const seg = (o.seg || 14) * FINE, n = prof.length, nr = new Float64Array(n), ny = new Float64Array(n), a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, full = a1 - a0 > TAU - 1e-4, W = full ? seg : seg + 1, band = []; let c = hex;
    prof.forEach((p, i) => { if (p[2]) c = p[2]; band[i] = c; if (i) { const q = prof[i - 1], dr = p[0] - q[0], dy = p[1] - q[1]; nr[i] += dy; ny[i] -= dr; nr[i - 1] += dy; ny[i - 1] -= dr; } });
    const ring = f => prof.map((p, i) => seq(W, j => { const a = a0 + (a1 - a0) * j / seg; return f(p, i, sin(a), cos(a)); }));
    return sheet(ring((p, i, s, c) => [p[0] * s, p[1], p[0] * c]), o.paint || (i => band[i]), { wrap: full, normals: ring((p, i, s, c) => p[0] < 1e-5 ? [0, ny[i] || 1, 0] : [nr[i] * s, ny[i], nr[i] * c]) });
  };
  // cylinder; o.top paints the upper face, o.nb leaves the hidden bottom off, r 0 = plain edge
  const cy = (rt, rb, h, hex, o = {}) => { const b = min(o.r ?? .016, h / 2.2, max(rt, rb) * .7), H = h / 2, p = b > 0 ? [[rb, o.nb ? -H : -H + b], [rt, H - b], [max(rt - b, 0), H, o.top], [0, H]] : [[rb, -H], [rt, H], [rt, H, o.top], [0, H]]; if (!o.nb) p.unshift(...(b > 0 ? [[0, -H], [max(rb - b, 0), -H]] : [[0, -H], [rb, -H]])); return turn(p, hex, { seg: 10, ...o }); };
  const ball = (r, hex, o = {}) => { const n = (o.rows || 6) * FINE, sy = o.sy || 1; return turn(seq(n + 1, i => { const a = i / n * PI; return [i % n ? r * sin(a) : 0, -r * sy * cos(a)]; }), hex, { seg: 10, ...o }); };
  // Planed block, 44 triangles, edges eased. o: r, tx/tz top scale, sx/sz top shift, f {px,nx,py,ny,pz,nz} face paints
  const NAMES = ['nx', 'px', 'ny', 'py', 'nz', 'pz'];
  const bx = (w, h, d, hex, o = {}) => {
    const r = min(o.r ?? .025, w / 2.1, h / 2.1, d / 2.1), E = [w / 2, h / 2, d / 2], pos = [], nor = [], col = [], idx = [], f = o.f || {}, V = (s, a) => ((s[0] > 0) * 4 + (s[1] > 0) * 2 + (s[2] > 0)) * 3 + a, S = [-1, 1];
    for (const x of S) for (const y of S) for (const z of S) for (let a = 0; a < 3; a++) {
      const s = [x, y, z], q = s.map((e, i) => e * (E[i] - (i === a ? 0 : r))), t = q[1] / h + .5; q[0] = q[0] * lerp(1, o.tx ?? 1, t) + (o.sx || 0) * t; q[2] = q[2] * lerp(1, o.tz ?? 1, t) + (o.sz || 0) * t;
      pos.push(...q); nor.push(a === 0 ? x : 0, a === 1 ? y : 0, a === 2 ? z : 0); const c = ink(f[NAMES[a * 2 + (s[a] > 0)]] || hex); col.push(c.r, c.g, c.b);
    }
    const tri = (a, b, c, out) => { const p = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], A = p(a), B = p(b), C = p(c), u = B.map((e, i) => e - A[i]), v = C.map((e, i) => e - A[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) idx.push(a, c, b); else idx.push(a, b, c); return n; };
    const quad = (a, b, c, d, out) => { tri(a, b, c, out); return tri(a, c, d, out); }, vec = (...p) => { const s = [0, 0, 0]; for (const [a, k] of p) s[a] = k; return s; };
    for (let a = 0; a < 3; a++) for (const s of S) { const b = (a + 1) % 3, c = (a + 2) % 3, q = S.flatMap(u => S.map(v => V(vec([a, s], [b, u], [c, v * u]), a))), n = quad(q[0], q[1], q[2], q[3], vec([a, s])), l = hypot(...n) || 1, k = n[a] * s < 0 ? -1 : 1; for (const i of q) { nor[i * 3] = n[0] / l * k; nor[i * 3 + 1] = n[1] / l * k; nor[i * 3 + 2] = n[2] / l * k; } }
    if (r > 0) {
      for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of S) for (const t of S) quad(V(vec([a, s], [b, t], [c, -1]), a), V(vec([a, s], [b, t], [c, 1]), a), V(vec([a, s], [b, t], [c, 1]), b), V(vec([a, s], [b, t], [c, -1]), b), vec([a, s], [b, t]));
      for (const x of S) for (const y of S) for (const z of S) tri(V([x, y, z], 0), V([x, y, z], 1), V([x, y, z], 2), [x, y, z]);
    }
    return make(pos, nor, col, idx);
  };
  // Sawn shape: outline [[x,y],...] counter-clockwise, thickness along z. o: r bevel, face front paint, back:false skips the hidden side
  const plate = (pts, depth, hex, o = {}) => {
    const r = min(o.r ?? .014, depth / 2.1), n = pts.length, Z = depth / 2, pos = [], nor = [], col = [], idx = [], face = o.face || hex;
    const en = pts.map((p, i) => { const q = pts[(i + 1) % n], x = q[0] - p[0], y = q[1] - p[1], l = hypot(x, y) || 1; return [y / l, -x / l]; });
    const inn = pts.map((p, i) => { const a = en[(i + n - 1) % n], b = en[i], x = a[0] + b[0], y = a[1] + b[1], l = hypot(x, y) || 1, k = min(r / max(l / 2, .35), r * 2) / l; return [p[0] - x * k, p[1] - y * k]; });
    const v = (x, y, z, a, b, c, h) => { const q = ink(h); pos.push(x, y, z); nor.push(a, b, c); col.push(q.r, q.g, q.b); return pos.length / 3 - 1; };
    const tris = THREE.ShapeUtils.triangulateShape(inn.map(p => new THREE.Vector2(p[0], p[1])), []), F = inn.map(p => v(p[0], p[1], Z, 0, 0, 1, face)), B = o.back === false ? null : inn.map(p => v(p[0], p[1], -Z, 0, 0, -1, hex));
    for (const [a, b, c] of tris) { const A = inn[a], Q = inn[b], C = inn[c], up = (Q[0] - A[0]) * (C[1] - A[1]) - (Q[1] - A[1]) * (C[0] - A[0]) > 0; idx.push(...(up ? [F[a], F[b], F[c]] : [F[a], F[c], F[b]])); if (B) idx.push(...(up ? [B[a], B[c], B[b]] : [B[a], B[b], B[c]])); }
    const side = (i, e) => { const a = en[(e + n) % n], b = en[(i === (e + n) % n ? e - 1 + n : e + 1) % n]; if (a[0] * b[0] + a[1] * b[1] < .55) return a; const x = a[0] + b[0], y = a[1] + b[1], l = hypot(x, y); return [x / l, y / l]; };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = side(i, i), b = side(j, i), p = pts[i], q = pts[j], ring = [];
      if (r > 0) ring.push([v(inn[i][0], inn[i][1], Z, 0, 0, 1, hex), v(inn[j][0], inn[j][1], Z, 0, 0, 1, hex)]);
      ring.push([v(p[0], p[1], Z - r, a[0], a[1], 0, hex), v(q[0], q[1], Z - r, b[0], b[1], 0, hex)], [v(p[0], p[1], -Z + r, a[0], a[1], 0, hex), v(q[0], q[1], -Z + r, b[0], b[1], 0, hex)]);
      if (r > 0 && B) ring.push([v(inn[i][0], inn[i][1], -Z, 0, 0, -1, hex), v(inn[j][0], inn[j][1], -Z, 0, 0, -1, hex)]);
      for (let k = 0; k < ring.length - 1; k++) { const [s, t] = ring[k], [u, w] = ring[k + 1]; idx.push(s, u, w, s, w, t); }
    }
    return make(pos, nor, col, idx);
  };
  // Bent dowel through points. rad: number or list along the length. o: seg, len, closed, caps:false, ts (own stations along the curve), paint(i,j)
  const pipe = (pts, rad, hex, o = {}) => {
    const seg = o.seg || 6, cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.bend ?? .5), len = o.len || (pts.length < 3 ? 1 : 8), ts = o.ts || seq(len + 1, i => i / len);
    const R = Array.isArray(rad) ? i => { if (o.ts) return rad[i]; const u = i / (ts.length - 1) * (rad.length - 1), k = min(floor(u), rad.length - 2); return lerp(rad[k], rad[k + 1], u - k); } : () => rad;
    const T = new THREE.Vector3(), L = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Quaternion(); let first = true;
    const rows = ts.map((t, i) => { const u = o.closed && i === ts.length - 1 ? 0 : t, p = cv.getPointAt(u); cv.getTangentAt(u, T); if (first) { N.set(1, 0, 0); if (abs(T.x) > .8) N.set(0, 1, 0); N.addScaledVector(T, -N.dot(T)).normalize(); first = false; } else { N.applyQuaternion(q.setFromUnitVectors(L, T)); N.addScaledVector(T, -N.dot(T)).normalize(); } L.copy(T); B.crossVectors(T, N); const r = R(i); return seq(seg, j => { const a = j / seg * TAU, c = cos(a) * r, s = sin(a) * r * (o.flat || 1); return [p.x + N.x * c + B.x * s, p.y + N.y * c + B.y * s, p.z + N.z * c + B.z * s]; }); });
    if (!o.closed && o.caps !== false) { const mid = r => { const c = [0, 0, 0]; r.forEach(p => { for (let e = 0; e < 3; e++) c[e] += p[e] / seg; }); return r.map(() => c); }, a = rows[0], b = rows[rows.length - 1]; rows.unshift(mid(a), a); rows.push(b, mid(b)); }
    return sheet(rows, o.paint || hex, { wrap: true, loop: !!o.closed });
  };
  const rod = (a, b, r, hex, seg = 6) => pipe([a, b], r, hex, { seg });
  // Whittled form in the y-z plane, mirror-symmetric in x: sections [z, y, half width, half height, colour from here on?, x offset?]. End with a zero section to close it.
  const loft = (S, hex, o = {}) => {
    if (FINE > 1) S = S.flatMap((s, i) => i > S.length - 2 ? [s] : [s, ...seq(FINE - 1, k => { const t = (k + 1) / FINE, A = S[max(i - 1, 0)], B = S[i + 1], C = S[min(i + 2, S.length - 1)]; return [0, 1, 2, 3, 4, 5].map(e => { if (e === 4) return 0; const a = A[e] || 0, b = s[e] || 0, d = B[e] || 0, g = C[e] || 0, v = b + .5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - g + t * (3 * (b - d) + g - a))); return e === 2 || e === 3 ? max(0, v) : v; }); })]);
    const seg = (o.seg || 10) * FINE, n = S.length, band = []; let c = hex;
    const rows = S.map((s, i) => { if (s[4]) c = s[4]; band[i] = c; const a = S[max(i - 1, 0)], b = S[min(i + 1, n - 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, dz = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l; return seq(seg, j => { const t = j / seg * TAU, u = cos(t), v = sin(t); return [s[2] * u + (s[5] || 0), s[1] + s[3] * v * dz, s[0] - s[3] * v * dy]; }); });
    return sheet(rows, i => band[i], { wrap: true });
  };
  // Brush: repaint wherever f(angle from the front, y, x, z) > 0, cutting triangles along the edge so the line is clean.
  const dab = (g, hex, f) => {
    const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array, ix = g.index.array, H = ink(hex), F = (x, y, z) => f(abs(atan2(x, z)), y, x, z), nv = p.length / 3, val = new Float32Array(nv), op = [], on = [], oc = [], oi = [], seen = new Map();
    for (let i = 0; i < nv; i++) val[i] = F(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    const put = (key, P3, N3, C3) => { let q = seen.get(key); if (q === undefined) { seen.set(key, q = op.length / 3); op.push(...P3); on.push(...N3); oc.push(...C3); } return q; }, HC = [H.r, H.g, H.b], three = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
    const own = (i, s) => put(i * 2 + s, three(p, i), three(n, i), s ? HC : three(c, i));
    const cut = (a, b, s) => { if (a > b) [a, b] = [b, a]; const key = 'e' + a + '_' + b + '_' + s; if (seen.has(key)) return seen.get(key); let lo = 0, hi = 1; const A = three(p, a), B = three(p, b), up = val[a] > 0, m = t => A.map((e, i) => lerp(e, B[i], t)); for (let k = 0; k < 9; k++) { const t = (lo + hi) / 2; if (F(...m(t)) > 0 === up) lo = t; else hi = t; } const t = (lo + hi) / 2, N = three(n, a).map((e, i) => lerp(e, n[b * 3 + i], t)), l = hypot(...N) || 1; return put(key, m(t), N.map(e => e / l), s ? HC : three(c, a).map((e, i) => lerp(e, c[b * 3 + i], t))); };
    for (let i = 0; i < ix.length; i += 3) {
      let a = ix[i], b = ix[i + 1], d = ix[i + 2]; const k = (val[a] > 0) + (val[b] > 0) + (val[d] > 0);
      if (k === 0 || k === 3) { const s = k ? 1 : 0; oi.push(own(a, s), own(b, s), own(d, s)); continue; }
      const odd = k === 1 ? 1 : 0; while ((val[a] > 0 ? 1 : 0) !== odd) [a, b, d] = [b, d, a];
      const e = 1 - odd; oi.push(own(a, odd), cut(a, b, odd), cut(a, d, odd), cut(a, b, e), own(b, e), own(d, e), cut(a, b, e), own(d, e), cut(a, d, e));
    }
    return make(op, on, oc, oi);
  };
  // outlines
  const rr = (w, h, r, n = 2) => { const o = []; for (const [x, y, a] of [[1, -1, -PI / 2], [1, 1, 0], [-1, 1, PI / 2], [-1, -1, PI]]) for (let i = 0; i <= n; i++) { const t = a + i / n * PI / 2; o.push([x * (w / 2 - r) + r * cos(t), y * (h / 2 - r) + r * sin(t)]); } return o; };
  const cog = (r, n, d = .24) => seq(n * 4, i => { const k = i % 4, a = (floor(i / 4) + [-.33, -.17, .17, .33][k]) / n * TAU, q = r * (k === 1 || k === 2 ? 1 : 1 - d); return [q * cos(a), q * sin(a)]; });
  const waves = (w, h, amp, n, ph = 0, k = 5) => [[-w / 2, 0], [w / 2, 0], ...seq(n * k + 1, i => { const x = 1 - i / (n * k); return [(x - .5) * w, h + amp * pow(abs(sin(PI * (x * n + ph))), .8)]; })];
  // low painted button facing +z; the rim tucks into whatever is behind it
  const spot = (rx, ry, hex, o = {}) => { const d = o.d ?? .014, k = (o.seg || 12) * FINE; return sheet((o.dot ? [[1, -.003], [0, d]] : [[1.01, -(o.tuck ?? .012)], [1, 0], [.7, d * .8], [0, d]]).map(([s, z]) => seq(k, j => { const a = j / k * TAU; return [rx * s * cos(a), ry * s * sin(a), z]; })), hex, { wrap: true }); };
  const stroke = (pts, r, hex, len = 6) => pipe(pts.map(([x, y]) => [x, y, .004]), r, hex, { seg: 5, len, flat: .6 });

  /* ---------------------------------------------------------------- 2. birds */
  // b.on puts a part that faces +z onto the wood or cloth b, at angle a from the front, height y
  const seat = b => { b.on = (g, a, y, lift = 0, roll = 0) => { const R = b.r(y), [nr, ny] = b.n(y); at(g, 0, 0, 0, 0, 0, roll); at(g, 0, 0, 0, -atan2(ny, nr), 0, 0); return at(g, sin(a) * (R + lift * nr), y + lift * ny, b.z + cos(a) * (R + lift * nr), 0, a, 0); }; return b; };
  // Pear-shaped peg: belly B at yB, neck N at yN, head H at yH, crown at top. r(y) is exact, so paint, straps and hats can sit on it.
  const peg = o => {
    const { y0 = .075, B, yB, N, yN, H, yH, top, base = .64, sq = .9, z = 0 } = o, q = PI / 2, hill = (a, b, t) => a + (b - a) * (1 - cos(PI * t)) / 2;
    const r = y => y <= yB ? B * (base + (1 - base) * sin(acos(clamp((yB - y) / (yB - y0), 0, 1)))) : y <= yN ? hill(B, N, (y - yB) / (yN - yB)) : y <= yH ? hill(N, H, (y - yN) / (yH - yN)) : H * pow(max(cos(asin(min((y - yH) / (top - yH), 1))), 0), sq);
    const n = y => { const e = .004, d = (r(min(y + e, top)) - r(max(y - e, y0))) / (min(y + e, top) - max(y - e, y0)), l = hypot(1, d); return [1 / l, -d / l]; };
    const [e, f, g, h] = [3, 4, 3, 6].map(k => k * FINE), ys = [...seq(e, i => yB - (yB - y0) * cos(i / e * q)), ...seq(f, i => lerp(yB, yN, i / f)), ...seq(g, i => lerp(yN, yH, i / g)), ...seq(h, i => yH + (top - yH) * sin(i / h * q))];
    const b = { ...o, y0, z, r, n, geo: (hex, seg = 22) => at(turn([[0, y0], [r(y0) * .97, y0], ...ys.slice(1).map(y => [r(y), y]), [0, top]], hex, { seg }), 0, 0, z) };
    return seat(b);
  };
  // Cloth or leather patch hugging a peg. half(t): half width in radians, t 0 bottom .. 1 top. phi may slant with t.
  const patch = (b, { phi = 0, y0, y1, half, hex, trim, lift = .017, rows = 5, cols = 8, strap }) => {
    const V = strap ? seq(rows + 1, i => [i / rows, lift]) : [[0, -.004], [0, lift], ...seq(rows - 1, i => [(i + 1) / rows, lift]), [1, lift], [1, -.004]], U = strap ? [[-1, -.004], [-1, lift], [1, lift], [1, -.004]] : [[-1, -.004], [-1, lift], [-.86, lift], ...seq(cols - 1, i => [-.86 + 1.72 * (i + 1) / cols, lift]), [.86, lift], [1, lift], [1, -.004]], ph = typeof phi === 'function' ? phi : () => phi;
    return sheet(V.map(([t, l]) => { const y = lerp(y0, y1, t), h = max(half(t), .002), [nr, ny] = b.n(y); return U.map(([u, k]) => { const f = min(l, k), a = ph(t) + u * h, R = b.r(y) + f * nr; return [sin(a) * R, y + f * ny, b.z + cos(a) * R]; }); }), trim ? (i, j) => j < 2 || j > U.length - 4 || i < 1 ? trim : hex : hex);
  };
  const hoop = (b, y, h, lift, hex, seg = 20) => at(turn([[b.r(y - h / 2) + lift, y - h * .46], [b.r(y + h / 2) + lift, y + h * .34], [b.r(y + h / 2) - .006, y + h / 2]], hex, { seg }), 0, 0, b.z);
  const blob = (a, y, a0, ra, y0, ry) => 1 - ((a - a0) / ra) ** 2 - ((y - y0) / ry) ** 2;
  const wingGeo = (w, s) => { const L = w.len, k = w.w, h = w.th || .042, b = .05 * s; return loft([[0, .05, .012, .04, w.c], [0, .015, h * .9, k * .8, 0, 0], [0, -L * .3, h, k, 0, b * .5], [-.005, -L * .62, h * .85, k * .92, w.tip || 0, b * .9], [-.015, -L * .86, h * .6, k * .62, 0, b * 1.2], [-.02, -L, 0, 0, 0, b * 1.3]], w.c, { seg: 8 }); };
  const footGeo = (hex, leg) => [at(plate([[-.045, -.07], [.045, -.07], [.075, .06], [.108, .155], [.062, .15], [.036, .195], [-.036, .195], [-.062, .15], [-.108, .155], [-.075, .06]], .062, hex, { r: .02 }), 0, .031, 0, PI / 2, 0, 0), at(cy(.034, .04, leg + .16, hex, { seg: 6, r: 0, nb: true }), 0, .04 + (leg + .16) / 2, -.015)];
  const fan = (z, y, w, l, lift, hex, tip) => loft([[z + .05, y, w * .5, .045, hex], [z - l * .45, y + lift * .5, w, .034, tip || 0], [z - l * .85, y + lift * .95, w * .92, .024], [z - l, y + lift, 0, 0]], hex, { seg: 8 });

  // Each species: b body peg, hd head peg (if separate), s painted body, x extras, E eyes {a, y, rx, ry, ring}, wing, foot, hold [y, z], crest (left off under a hat), nk scarf seat.
  const BIRDS = {
    puffin() {
      const b = peg({ B: .39, yB: .36, N: .31, yN: .68, H: .34, yH: .87, top: 1.17 }); let s = b.geo(INK);
      s = dab(s, WHITE, (a, y) => blob(a, y, 0, 1.12, .26, .35)); s = dab(s, WHITE, (a, y) => blob(a, y, .64, .78, .865, .172));
      return { b, s, E: { a: .6, y: .915, rx: .054, ry: .08 }, x: [loft([[.24, .825, .108, .15, '#f7bd3b'], [.336, .832, .108, .156, '#f7bd3b'], [.352, .832, .116, .16, '#ee5a26'], [.43, .82, .1, .136, '#ffe3ae'], [.462, .814, .092, .124, '#ee5a26'], [.535, .788, .062, .082], [.578, .765, .028, .04], [.59, .756, 0, 0]], ORANGE, { seg: 12 }), fan(-.3, .22, .1, .13, .02, INK)], wing: { len: .43, w: .118, c: INK }, foot: ORANGE, hold: [.4, .72], tip: .59 };
    },
    gull() {
      const b = peg({ B: .395, yB: .36, N: .295, yN: .69, H: .325, yH: .87, top: 1.17 }); let s = b.geo(WHITE); s = dab(s, '#a5b6c4', (a, y) => blob(PI - a, y, 0, 1.45, .36, .3));
      return { b, s, E: { a: .6, y: .92, rx: .05, ry: .074 }, x: [loft([[.25, .82, .062, .07, P.yellow], [.38, .82, .056, .064], [.48, .812, .046, .054], [.55, .79, .03, .042], [.575, .762, 0, 0]], P.yellow), at(ball(.03, P.red, { seg: 6, rows: 4 }), 0, .765, .5), fan(-.3, .24, .11, .2, .02, WHITE, INK)], wing: { len: .46, w: .12, c: '#a5b6c4', tip: INK }, foot: '#f2a03a', hold: [.4, .7], tip: .57 };
    },
    duck() {
      const b = peg({ B: .4, yB: .35, N: .275, yN: .655, H: .32, yH: .85, top: 1.15 }); let s = b.geo('#2c8a5c'); s = dab(s, WHITE, (a, y) => .69 - y); s = dab(s, '#9a5936', (a, y) => .645 - y); s = dab(s, '#ecdcb8', (a, y) => .34 + .1 * cos(a * 2) - y);
      return { b, s, E: { a: .66, y: .92, rx: .05, ry: .074, ring: WHITE }, x: [loft([[.24, .805, .1, .062, P.yellow], [.35, .8, .115, .05], [.46, .782, .152, .036], [.54, .776, .156, .03], [.585, .782, .11, .022], [.6, .785, 0, 0]], P.yellow, { seg: 12 }), pipe([[0, .25, -.33], [0, .33, -.45], [0, .43, -.44], [0, .42, -.36]], [.055, .045, .03, .008], WHITE, { seg: 6, len: 6 })], wing: { len: .44, w: .125, c: '#7d5540', tip: '#3f6db0' }, foot: ORANGE, hold: [.39, .72], tip: .6 };
    },
    tern() {
      const b = peg({ B: .335, yB: .35, N: .25, yN: .69, H: .285, yH: .86, top: 1.12 }); let s = b.geo(WHITE); s = dab(s, '#1d2830', (a, y) => y - (.985 - .3 * pow(clamp((a - .45) / 1.7, 0, 1), .8)));
      const prong = k => loft([[-.2, .25, .05, .035, WHITE, k * .04], [-.38, .21, .042, .026, 0, k * .1], [-.53, .175, .026, .016, INK, k * .17], [-.65, .155, 0, 0, 0, k * .22]], WHITE, { seg: 6 });
      return { b, s, E: { a: .6, y: .895, rx: .046, ry: .066 }, x: [loft([[.2, .81, .04, .045, '#d8362a'], [.36, .803, .032, .036], [.52, .788, .016, .019], [.585, .78, 0, 0]], P.red, { seg: 8 }), prong(1), prong(-1)], wing: { len: .47, w: .095, c: '#b9c7d2', tip: '#1d2830' }, foot: '#d8362a', hold: [.4, .68], tip: .58 };
    },
    owl() {
      const b = peg({ B: .425, yB: .38, N: .4, yN: .62, H: .415, yH: .74, top: 1.1 }); let s = b.geo('#9c6238'); s = dab(s, '#f3dcae', (a, y) => blob(a, y, 0, .95, .33, .31));
      const E = { a: .4, y: .83, rx: .072, ry: .086, lift: .036 }, disc = k => b.on(spot(.17, .172, '#f6dca6', { seg: 16, d: .016, tuck: .05 }), k * .41, .82, .014), fleck = (a, y) => b.on(spot(.034, .02, '#9c6238', { seg: 6, d: .006 }), a, y, .003);
      const tuft = k => at(loft([[0, -.06, .05, .075, '#7d4b2b'], [.0, .06, .045, .055], [.0, .17, 0, 0]], '#7d4b2b', { seg: 6 }), k * .245, 1.03, .06, -.15, 0, -k * .42);
      return { b, s, E, x: [disc(1), disc(-1), loft([[.36, .83, .03, .03, P.yellow], [.43, .79, .046, .055], [.475, .735, .02, .03], [.475, .7, 0, 0]], P.yellow, { seg: 8 }), ...[[-.42, .5], [0, .5], [.42, .5], [-.22, .4], [.22, .4], [-.42, .3], [0, .3], [.42, .3]].map(p => fleck(...p)), fan(-.34, .2, .13, .13, 0, '#7d4b2b')], crest: [tuft(1), tuft(-1)], wing: { len: .44, w: .14, c: '#7d4b2b' }, foot: '#f2a03a', hold: [.36, .7], tip: .5, hatY: .985, hatTilt: .8 };
    },
    heron() {
      const b = peg({ y0: .16, B: .32, yB: .43, N: .1, yN: .98, H: .172, yH: 1.31, top: 1.5, sq: .8 }); let s = b.geo('#8ba3b8'); s = dab(s, WHITE, (a, y, x) => max(blob(a, y, 0, .5, .5, .34), y - .8 - .05 * cos(a))); s = dab(s, INK, (a, y) => blob(a, y, 2.2, 1.55, 1.4, .075));
      return { b, s, E: { a: .82, y: 1.325, rx: .036, ry: .05, ring: WHITE }, x: [loft([[.08, 1.3, .062, .062, '#f0a02c'], [.2, 1.295, .052, .054], [.42, 1.275, .024, .027], [.58, 1.258, 0, 0]], '#f0a02c', { seg: 8 }), fan(-.24, .3, .1, .2, -.04, '#5f7890')], crest: [pipe([[.0, 1.41, -.12], [.03, 1.39, -.26], [.05, 1.28, -.4]], [.034, .026, .004], INK, { seg: 5, len: 5 }), pipe([[0, 1.38, -.13], [-.03, 1.33, -.25], [-.05, 1.2, -.34]], [.03, .022, .004], INK, { seg: 5, len: 5 })], wing: { len: .46, w: .105, c: '#64809b', tip: INK, y: .68 }, foot: '#d58a2e', leg: .09, hold: [.42, .62], tip: .42, nk: .84, eyeK: .8 };
    },
    penguin() {
      const b = peg({ B: .405, yB: .36, N: .335, yN: .68, H: .335, yH: .86, top: 1.16 }); let s = b.geo(P.navy); s = dab(s, WHITE, (a, y) => max(blob(a, y, 0, 1.12, .3, .4), blob(a, y, .5, .66, .84, .165), blob(a, y, 0, .62, .66, .2)));
      return { b, s, E: { a: .52, y: .895, rx: .05, ry: .074 }, x: [loft([[.25, .82, .06, .052, ORANGE], [.38, .812, .046, .042], [.47, .79, .02, .022], [.495, .778, 0, 0]], ORANGE, { seg: 8 }), b.on(spot(.05, .034, '#f9b08d', { seg: 10, d: .006 }), .92, .79), b.on(spot(.05, .034, '#f9b08d', { seg: 10, d: .006 }), -.92, .79), fan(-.3, .16, .1, .1, -.02, P.navy)], wing: { len: .47, w: .1, c: P.navy }, foot: ORANGE, hold: [.39, .66], tip: .49 };
    },
    robin() {
      const b = peg({ B: .355, yB: .33, N: .325, yN: .53, H: .335, yH: .64, top: .95 }); let s = b.geo('#7e5a3c'); s = dab(s, '#f6e6c6', (a, y) => blob(a, y, 0, 1.35, .14, .22)); s = dab(s, '#e6502c', (a, y) => min(blob(a, y, 0, 1.08, .56, .3), y - .285));
      return { b, s, E: { a: .62, y: .69, rx: .05, ry: .072 }, x: [loft([[.27, .6, .038, .036, '#3c3330'], [.39, .592, .024, .024], [.44, .586, 0, 0]], '#3c3330', { seg: 7 }), loft([[-.24, .3, .06, .035, '#6b4a31'], [-.4, .42, .062, .024], [-.5, .52, .05, .018], [-.54, .555, 0, 0]], '#6b4a31', { seg: 7 })], wing: { len: .35, w: .108, c: '#6b4a31' }, foot: '#a8673c', hold: [.32, .6], tip: .43, small: .82 };
    },
    pelican() {
      const b = peg({ B: .41, yB: .37, N: .27, yN: .73, H: .305, yH: .93, top: 1.21 }); const s = b.geo(WHITE);
      return { b, s, E: { a: .74, y: .985, rx: .046, ry: .068 }, x: [loft([[.2, .93, .085, .05, '#f7c04a'], [.42, .9, .078, .04], [.66, .85, .07, .034], [.77, .815, .058, .03, '#e8552e'], [.82, .775, 0, 0]], P.yellow), loft([[.2, .84, .07, .06, '#ee7f3e'], [.29, .76, .15, .14], [.42, .72, .185, .175], [.56, .735, .15, .135], [.69, .785, .07, .06], [.76, .8, 0, 0]], '#ee7f3e', { seg: 12 }), fan(-.32, .22, .12, .15, 0, WHITE)], crest: [pipe([[0, 1.18, -.08], [0, 1.2, -.2], [0, 1.12, -.31]], [.05, .035, .006], P.yellow, { seg: 5, len: 5 })], wing: { len: .48, w: .125, c: '#efe3cc', tip: INK }, foot: '#ee7f3e', hold: [.3, .84], tip: .8 };
    },
    flamingo() {
      const C = '#fb9a8c', b = peg({ y0: .2, B: .33, yB: .45, N: .285, yN: .62, H: .265, yH: .66, top: .83, base: .5 }), z = .23, hd = peg({ y0: 1.4, B: .15, yB: 1.51, N: .149, yN: 1.53, H: .15, yH: 1.55, top: 1.695, base: .5, z });
      const s = K.merge([b.geo('#e85f5b'), hd.geo(C, 14), pipe([[0, .54, .1], [0, .72, .31], [0, .95, .37], [0, 1.17, .22], [0, 1.36, .08], [0, 1.5, .14]], [.16, .108, .09, .08, .08, .1], C, { seg: 10, len: 13 })]);
      return { b, hd, s, E: { a: .92, y: 1.565, rx: .032, ry: .046 }, x: [loft([[.3, 1.55, .078, .076, '#ffe9cf'], [.41, 1.54, .07, .07], [.485, 1.495, .06, .062, INK], [.525, 1.42, .048, .05], [.52, 1.345, 0, 0]], '#ffe9cf', { seg: 8 }), fan(-.22, .5, .15, .27, .08, '#dd5650', '#b93c40')], wing: { len: .44, w: .125, c: '#dd5650', tip: '#b93c40', y: .69 }, foot: '#dd5650', leg: .13, hold: [.4, .72], tip: .52, nk: { y: 1.06, z: .315, r: .092, tilt: -.5 }, eyeK: .75 };
    },
    kingfisher() {
      const b = peg({ B: .35, yB: .33, N: .315, yN: .56, H: .355, yH: .75, top: 1.07 }); let s = b.geo('#1c73b8'); s = dab(s, '#f08a35', (a, y) => max(blob(a, y, 0, 1.1, .3, .27), blob(a, y, .72, .72, .74, .105))); s = dab(s, WHITE, (a, y) => blob(a, y, 0, 1.25, .592, .058));
      return { b, s, E: { a: .66, y: .835, rx: .05, ry: .072, ring: '#cfeaf6' }, x: [loft([[.27, .725, .07, .064, INK], [.42, .715, .054, .05], [.6, .695, .03, .03], [.74, .682, 0, 0]], INK, { seg: 8 }), fan(-.27, .22, .08, .13, .04, '#155a94')], crest: [-.34, 0, .34].map((a, i) => at(loft([[-.05, 0, .035, .05, '#155a94'], [-.17, .05, .028, .034], [-.27, .06, 0, 0]], '#155a94', { seg: 6 }), 0, 1.03 - abs(a) * .1, -.06, .12, a, 0)), wing: { len: .4, w: .115, c: '#155a94', tip: '#53c0dc' }, foot: '#e2562f', hold: [.33, .84], tip: .73, small: .92 };
    },
    cormorant() {
      const C = '#1b4f57', b = peg({ B: .35, yB: .37, N: .205, yN: .78, H: .245, yH: .97, top: 1.24 }); let s = b.geo(C); s = dab(s, '#3a7f80', (a, y) => blob(a, y, 0, .85, .36, .27)); s = dab(s, '#f6b13c', (a, y) => blob(a, y, 0, .75, .925, .1));
      const spike = (z, y, l, r) => at(loft([[0, -.03, .02, .045, C], [0, l * .5, .018, .032], [-.03, l, 0, 0]], C, { seg: 5 }), 0, y, z, r, 0, 0);
      return { b, s, E: { a: .66, y: 1.02, rx: .041, ry: .06, ring: '#bfe7dc' }, x: [loft([[.14, .945, .06, .056, '#d9c08a'], [.3, .945, .048, .046], [.42, .945, .042, .042, '#7d6b4e'], [.49, .92, .034, .044], [.505, .855, .018, .026], [.49, .82, 0, 0]], '#d9c08a', { seg: 8 }), fan(-.27, .2, .09, .22, -.05, '#143d45')], crest: [spike(.04, 1.22, .17, -.2), spike(-.05, 1.21, .19, -.6), spike(-.13, 1.16, .17, -1.0)], wing: { len: .47, w: .11, c: '#143d45' }, foot: '#2c3a40', hold: [.41, .66], tip: .5, nk: .76, eyeK: .85 };
    },
  };

  // Accessory paints: [main, partner]. Index 1 is what the crew wear.
  const TINT = {
    scarf: [['#2f7f9e', CREAM], [P.red, CREAM], ['#e9a928', P.navy], ['#5f9a63', CREAM], ['#8c4f7e', '#f7c6b4']], beanie: [['#d8483a', CREAM], ['#eaa626', CREAM], ['#2a7c8c', '#f5b935'], ['#8c4f7e', '#f7c6b4'], ['#6a9d5e', CREAM]],
    sunhat: [[P.red, 0], ['#2a7c8c', 0], ['#8c4f7e', 0], [P.navy, 0], ['#5f9a63', 0]], souwester: [['#e8503a', '#b63526'], ['#f7bd2e', '#d8941a'], ['#2d7fa0', '#1f5d7a'], ['#6a9d5e', '#4a7a45'], ['#f08c6c', '#cc6549']],
    glasses: [['#2a7c8c', 0], [P.red, 0], [P.yellow, 0], ['#8c4f7e', 0], ['#5f9a63', 0]], bow: [['#8c4f7e', '#6b3a60'], ['#ee5a48', '#c23c30'], [P.yellow, '#d3921d'], ['#2f8f9d', '#1e6a77'], ['#f59ab0', '#d3708a']], cap: [[P.red, CREAM], ['#2a4a78', CREAM], ['#4f8f86', CREAM], [CREAM, P.navy], ['#e9a928', P.navy]],
  };
  const HATS = { beanie: .2, sunhat: .52, souwester: .4, cap: .4 }; // how far each hat is pushed back, so a high camera still sees the eyes
  const ACC = {
    beanie(q, [a, b]) { const r = q.r + .02, h = q.h + .035; return at(K.merge([turn([[r - .03, -.045, b], [r + .022, -.045], [r + .042, -.02], [r + .042, .035], [r + .018, .058, a], ...seq(4, i => { const t = (i + 1) / 5 * PI / 2; return [(r + .012) * cos(t), .058 + h * sin(t)]; }), [0, .058 + h]], a, { seg: 18 }), at(ball(.075 * q.k, b, { seg: 9, rows: 6 }), 0, .1 + h, 0)]), 0, 0, 0); },
    sunhat(q, [a]) { const r = q.r + .012, h = q.h + .03, W = '#f3cf86', w = .18 * q.k; return at(turn([[r - .02, -.03, '#d9ad60'], [r + w, -.05], [r + w + .012, -.036, W], [r + w * .9, -.022], [r + .02, .004, a], [r + .012, .062 * q.k, W], ...seq(4, i => { const t = (i + .5) / 4 * PI / 2; return [r * pow(cos(t), .6), .062 * q.k + h * sin(t)]; }), [0, .062 * q.k + h]], W, { seg: 20 }), 0, 0, 0); },
    souwester(q, [a, b]) {
      const r = q.r + .014, h = q.h + .05, n = 20, ring = f => seq(n, j => { const p = j / n * TAU, k = (1 - cos(p)) / 2; return f(sin(p), cos(p), k); }), ext = k => (.07 + .21 * pow(k, 1.4)) * q.k, dy = k => .05 - .1 * k;
      return at(sheet([ring((s, c, k) => [(r - .02) * s, -.03, (r - .02) * c]), ring((s, c, k) => [(r + ext(k)) * s, -.02 + dy(k), (r + ext(k)) * c]), ring((s, c, k) => [(r + ext(k) + .01) * s, .002 + dy(k), (r + ext(k) + .01) * c]), ring((s, c, k) => [(r + ext(k) * .5) * s, .012 + dy(k) * .35, (r + ext(k) * .5) * c]), ring((s, c) => [(r + .008) * s, .03, (r + .008) * c]), ring((s, c) => [(r + .006) * s, .06, (r + .006) * c]), ...seq(4, i => { const t = (i + .6) / 4.6 * PI / 2; return ring((s, c) => [r * pow(cos(t), .75) * s, .06 + h * sin(t), r * pow(cos(t), .75) * c]); }), ring(() => [0, .06 + h, 0])], i => i < 2 || i === 4 ? b : a, { wrap: true }), 0, 0, 0);
    },
    cap(q, [a, b]) {
      const r = q.r + .012, h = max(q.h + .03, .13 * q.k), v = .105 * q.k, V = [-1.02, -.7, -.36, 0, .36, .7, 1.02], row = (R, y, d = 0) => V.map(p => { const c = cos(p * 1.35), R2 = r + R * (.25 + .75 * max(c, 0)); return [sin(p) * R2, y + d * c, cos(p) * R2]; });
      return at(K.merge([turn([[r - .02, -.045, b], [r + .012, -.045], [r + .02, .035, a], [r + .062 * q.k, h * .62], [r + .058 * q.k, h * .8], [r * .62, h + .012], [0, h + .03]], a, { seg: 18 }), at(ball(.028, b, { seg: 7, rows: 4 }), 0, h + .035, 0), sheet([row(-.03, -.045), row(v, -.05, -.03), row(v + .012, -.036, -.03), row(v * .5, -.012, -.01), row(0, .004)], INK), at(spot(.04 * q.k, .04 * q.k, BRASS, { seg: 8, d: .014 }), 0, .0, r + .02)]), 0, 0, 0);
    },
    bow(q, [a, b]) { const lobe = k => at(loft([[0, 0, .03, .034, a], [.06, 0, .046, .072], [.135, .01, .05, .1], [.18, .012, .034, .08], [.195, .012, 0, 0]], a, { seg: 8 }), 0, 0, 0, 0, k * PI / 2, 0), tail = k => at(plate([[-.03, 0], [-.05, -.13], [0, -.1], [.05, -.13], [.03, 0]], .03, b, { r: .008 }), k * .05, -.03, -.012, .1, 0, k * .38); return at(K.merge([lobe(1), lobe(-1), at(ball(.046, b, { seg: 8, rows: 5 }), 0, 0, .012), tail(1), tail(-1)]), 0, 0, 0, 0, 0, 0, q.k); },
  };
  const scarf = (S, [a, b]) => {
    const n = S.nk && S.nk.y ? S.nk : { y: S.nk || S.b.yN + .015, z: 0, r: S.b.r(S.nk || S.b.yN + .015), tilt: 0 }, r = n.r - .012, k = S.nk ? .85 : 1, B = S.b, w = .1, yt = n.y - .05;
    const ring = at(turn([[r, -.075 * k], [r + .058, -.066 * k], [r + .082, -.012], [r + .07, .046 * k], [r + .018, .066 * k], [r - .01, .05 * k]], a, { seg: 20, paint: (i, j) => j % 5 < 2 ? b : a }), 0, n.y, n.z, -(n.tilt || 0), 0, 0);
    if (n.tilt) return [ring, at(plate([[-.05, 0], [-.055, -.24], [.055, -.24], [.05, 0]], .04, a), .1, n.y - .02, n.z + .03, 0, .5, .12), at(plate([[-.056, -.24], [-.056, -.29], [.056, -.29], [.056, -.24]], .045, b), .1, n.y - .02, n.z + .03, 0, .5, .12)];
    const tail = (phi, l, d) => [patch(B, { phi, y0: yt - l, y1: yt, half: () => w / .34, hex: a, lift: d, rows: 3, cols: 2 }), patch(B, { phi, y0: yt - l - .05, y1: yt - l + .01, half: () => w * 1.04 / .34, hex: b, lift: d + .004, rows: 1, cols: 2 })];
    return [ring, ...tail(.62, .27 * k, .036), ...tail(.98, .17 * k, .024)];
  };
  const glasses = (S, [a]) => {
    const h = S.hd || S.b, E = S.E, R = max(E.rx, E.ry) * 1.16 + .012, t = .019, rim = k => h.on(pipe(seq(14, i => { const q = i / 14 * TAU; return [cos(q) * R, sin(q) * R, 0]; }), t, a, { closed: true, len: 14, seg: 5 }), k * E.a, E.y, .024 + (E.lift || 0));
    const p = (ang, y, l) => { const q = h.r(y) + l; return [sin(ang) * q, y, h.z + cos(ang) * q]; }, da = R / h.r(E.y), y = E.y + .012;
    return [rim(1), rim(-1), pipe([p(-(E.a - da), y, .03), p(0, y + .02, .045), p(E.a - da, y, .03)], t, a, { seg: 5, len: 4 }), ...[1, -1].map(k => pipe([p(k * (E.a + da * .95), y, .03), p(k * (E.a + da + .35), y, .03), p(k * (E.a + da + .85), y - .01, .012)], t * .9, a, { seg: 5, len: 4 }))];
  };
  // Work aprons. Pim: mustard, pocket, leather belt with tools, crossed straps on the back. Crew: navy with cream piping.
  const knot = (k, a, c) => K.merge([...[1, -1].map(q => at(ball(.062 * k, a, { seg: 6, rows: 4 }), q * .072 * k, 0, 0, 0, 0, q * .35, 1.25, .95, .62)), at(ball(.034 * k, c, { seg: 5, rows: 4 }), 0, 0, .018 * k), ...[1, -1].map(q => at(plate([[-.024, 0], [-.036, -.12], [.036, -.12], [.024, 0]], .02, c, { r: 0, back: false }), q * .04 * k, -.02 * k, 0, 0, 0, q * .34, k))]);
  const apron = (S, pim, load) => {
    const b = S.b, A = pim ? MUSTARD : '#2f4d80', T = pim ? '#fff0c4' : CREAM, w = b.yB + .085, lo = b.y0 + .085, hi = b.yN - .015, g = [];
    g.push(patch(b, { y0: lo, y1: w, half: t => 1.16 * sqrt(1 - pow(1 - min(t / .5, 1), 2) * .72), hex: A, trim: T, lift: .02, rows: 4, cols: 6 }), patch(b, { y0: w - .02, y1: hi, half: t => lerp(.82, .56, t), hex: A, trim: T, lift: .02, rows: 2, cols: 4 }));
    for (const k of [1, -1]) g.push(patch(b, { phi: t => k * lerp(.5, .66, t), y0: hi - .03, y1: b.yN + .045, half: () => .08, hex: A, lift: .022, rows: 1, strap: true }), patch(b, { phi: t => PI + k * lerp(.62, -.42, t), y0: w, y1: b.yN + .045, half: () => .1, hex: A, lift: .016 + (k > 0 ? .006 : 0), rows: 4, strap: true }));
    g.push(hoop(b, b.yN + .05, .04, .02, A, 16));
    if (pim) {
      g.push(hoop(b, w, .075, .032, LEATHER, 20), b.on(bx(.09, .08, .03, BRASS, { r: .012 }), 0, w, .036), patch(b, { y0: lo + .05, y1: w - .062, half: () => .42, hex: '#d98a14', trim: T, lift: .034, rows: 1, cols: 3 }));
      g.push(b.on(bx(.13, .13, .07, '#96603a', { r: .02, tx: 1.1 }), 1.12, w - .05, .055), b.on(cy(.02, .02, .13, '#d8372a', { seg: 6, r: 0, nb: true }), 1.04, w + .055, .06), b.on(cy(.016, .016, .11, STEEL, { seg: 6, r: 0, nb: true }), 1.22, w + .05, .06));
      if (!load) g.push(b.on(bx(.13, .14, .07, '#96603a', { r: .02, tx: 1.1 }), -2.25, w - .05, .055), b.on(K.merge([cy(.02, .02, .2, '#e9c48b', { seg: 6, r: 0, nb: true }), at(bx(.13, .055, .055, STEEL, { r: .014 }), 0, .1, 0)]), -2.25, w + .07, .065), b.on(knot(1, MUSTARD, '#d98a14'), PI, w, .05));
    } else g.push(hoop(b, w, .048, .026, T, 18), b.on(knot(.85, T, '#d9c9a4'), PI, w, .045), patch(b, { y0: lo + .06, y1: w - .055, half: () => .36, hex: '#24406e', trim: T, lift: .034, rows: 1, cols: 2 }));
    return g;
  };
  /* ---- Pim's wardrobe. An outfit is cloth hung round the bird, trimmings, a hat and its own sleeves; belts, buttons, straps and packs sit on `c`, the outside of the cloth. Harbour light bleaches paint, so these are a step deeper than they look. ---- */
  const GOLD = '#e8a020', BRONZE = '#a3650f', CRIMSON = '#bf2a1e', NAVY = '#20437f', SNOW = '#fffaf0';
  // A garment seen as a body of its own. O is its outline [[radius, height, paint?], ...] from the hem up.
  const cloth = O => {
    const r = y => { let i = 1; while (i < O.length - 1 && y > O[i][1]) i++; const a = O[i - 1], b = O[i]; return lerp(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1]), 0, 1)); };
    return seat({ z: 0, r, n: y => { const d = (r(y + .04) - r(y - .04)) / .08, l = hypot(1, d); return [1 / l, -d / l]; } });
  };
  // Hangs that outline round the bird. o: gap(t) half angle left open in front at t 0 hem .. 1 neck, trim paint and width tw along the open edges, fold(a, t) extra radius, lining paint where the inside shows, deep: how far in from each edge
  const drape = (O, hex, o = {}) => {
    const n = (o.seg || 20) * FINE, k = O.length - 1, lo = O[0][1], hi = O[k][1], rows = [...(o.gap ? [] : [[0, lo + .03, INK]]), [O[0][0] - .05, lo + .02, o.under || INK], ...O.map((q, i) => i ? q : [q[0], q[1], q[2] || hex]), [O[k][0] - .05, hi + .012]], band = []; let c = hex; rows.forEach((q, i) => { if (q[2]) c = q[2]; band[i] = c; });
    const grid = l => rows.map(([r, y]) => {
      const t = clamp((y - lo) / (hi - lo), 0, 1), g = o.gap ? o.gap(t) : 0, e = (o.tw || .045) / max(r, .1), A = o.gap ? [g, g, ...(o.trim ? [g + e] : []), ...seq(n - 1, j => lerp(g + e, TAU - g - e, (j + 1) / n)), ...(o.trim ? [TAU - g - e] : []), TAU - g, TAU - g] : seq(n, j => j / n * TAU);
      return A.map((a, j) => { const R = r - l + (r && o.fold ? o.fold(a, t) : 0) - (o.gap && (j < 1 || j > A.length - 2) ? .035 : 0); return [sin(a) * R, y, cos(a) * R]; });
    }), G = grid(0), W = G[0].length;
    return [sheet(G, (i, j) => o.gap && o.trim && (j < 2 || j > W - 4) ? o.trim : band[i], { wrap: !o.gap }), o.lining && sheet(grid(.014).slice(1).reverse(), (i, j) => j > 0 && j < W - 2 && (j < n * (o.deep || .36) || j > W - n * (o.deep || .36)) ? o.lining : 0)];
  };
  // Strap, seam or trim laid over a body along [[angle, height], ...]: w wide, standing proud by lift.
  const tape = (b, path, w, hex, lift = .02, n = 12) => {
    const cv = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'catmullrom', .5), p = new THREE.Vector3(), less = (a, b) => a.map((e, i) => e - b[i]);
    const pt = b.pt || ((a, y, l) => { const [nr, ny] = b.n(y), R = b.r(y) + l * nr; return [sin(a) * R, y + l * ny, b.z + cos(a) * R]; }), on = t => { cv.getPoint(clamp(t, 0, 1), p); return pt(p.x, p.y, 0); };
    return sheet(seq(n + 3, i => { const t = clamp((i - 1) / n, 0, 1), h = i < 1 || i > n + 1 ? -.01 : lift, T = less(on(t + .02), on(t - .02)), P = on(t), N = less(pt(p.x, p.y, 1), P), S = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]], k = w / 2 / (hypot(...S) || 1); return [[-1, -.01], [-1, h], [1, h], [1, -.01]].map(([s, l]) => P.map((e, j) => e + S[j] * k * s + N[j] * l)); }), hex);
  };
  const stud = (r, hex, d = .02, seg = 7) => at(turn([[r, -.004], [r * .8, d], [0, d * 1.2]], hex, { seg }), 0, 0, 0, PI / 2, 0, 0), rivet = (r, hex) => spot(r, r, hex, { seg: 5, d: r * .8, dot: true }); // button and rivet facing +z
  const buckle = (w, h, hex = GOLD) => K.merge([bx(w, h, .028, hex, { r: .01 }), at(bx(w * .5, h * .5, .034, LEATHER, { r: 0 }), 0, 0, 0)]);
  const wear = (S, g, tilt, roll = 0, dy = 0) => at(at(K.merge([g, turn([[0, -.03, INK], [S.hat.r + .03, -.03]], INK, { seg: 10 })]), 0, S.hat.y - S.hat.c + dy, 0), 0, S.hat.c, S.hat.z, -tilt, 0, roll); // sits a hat on the head, pushed back by tilt; the disc inside keeps light out of its shadow
  const round = (n, f) => seq(n * FINE, j => { const a = j / n / FINE * TAU; return f(sin(a), cos(a), a, j / FINE); });
  // Head and beak alone, for outfits that hide the rest. A hat covers the crown; inside a helmet only the front (arc) shows.
  const bust = (S, arc) => [dab(turn([arc ? .55 : .64, .743, .807, .87, .948, 1.02, 1.082, ...(arc ? [1.13, 1.17] : [])].map(y => [S.b.r(y), y]), INK, arc ? { seg: 13, a0: -arc, a1: arc } : { seg: 22 }), WHITE, (a, y) => blob(a, y, .64, .78, .865, .172)), S.x[0].clone()];
  // Sleeve with a cuff, the wing tip peeping out like a hand. o: w, th sizes, bands [[t, paint], ...] rings of paint down the arm, tip
  const sleeve = (S, s, c, cuff, o = {}) => {
    const L = S.wing.len, k = S.wing.w * (o.w || 1.06), h = o.th || .05, b = .05 * s, bow = t => b * min(t * 1.6, 1.3);
    return loft([[0, .052, .016, k * .38, c], [0, .02, h * .92, k * .82], ...(o.bands || [[.3]]).map(([t, p]) => [-.006 * t, -L * t, h * lerp(1, .92, t), k * lerp(1, .95, abs(t - .3)), p || 0, bow(t)]), [-.004, -L * .6, h * .95, k * .96, cuff, bow(.6)], [-.005, -L * .61, h * 1.24, k * 1.1, 0, bow(.61)], [-.01, -L * .77, h * 1.26, k * 1.05, 0, bow(.77)], [-.01, -L * .78, h * .72, k * .74, o.tip || INK, bow(.78)], [-.015, -L * .91, h * .6, k * .56, 0, bow(.91)], [-.02, -L * 1.03, 0, 0, 0, b * 1.3]], c, { seg: 8 });
  };
  const sleeves = (S, ...a) => [1, -1].map(s => sleeve(S, s, ...a));
  // Peak of a cap, r the band it grows from
  const peak = (r, d, drop, edge) => sheet([[-.03, -.045, 0], [d, -.05, -drop], [d + .012, -.034, -drop], [d * .4, -.01, -drop * .3], [0, .006, 0]].map(([R, y, k]) => [-1.1, -.74, -.37, 0, .37, .74, 1.1].map(p => { const f = pow(max(cos(p * 1.42), 0), .8), z = r + .01 + (R < 0 ? R : R * f); return [sin(p) * z, lerp(-.024, y, min(f * 1.7, 1)) + k * f, cos(p) * z]; })), i => i === 1 && edge || INK);
  // The little storm lantern, hanging from its handle. The flame is painted far brighter than white, so it still glows at night.
  const lantern = k => { const F = '#8f5a16'; return at(K.merge([turn([[.05, 0, F], [.07, .01], [.07, .03], [.054, .036, '#ff6a08*4'], [.066, .078, '#ffac3c*5'], [.054, .122, F], [.074, .13], [.05, .165], [0, .182]], F, { seg: 8 }), pipe([[-.05, .145, 0], [-.034, .225, 0], [.034, .225, 0], [.05, .145, 0]], .01, GOLD, { seg: 4, len: 5, caps: false }), ...[.8, 2.4, 4, 5.5].map(a => pipe([[sin(a) * .068, .025, cos(a) * .068], [sin(a) * .068, .132, cos(a) * .068]], .008, F, { seg: 3, caps: false }))]), 0, 0, 0, 0, 0, 0, k); };

  const DRESS = {
    deckhand(S) {
      const b = S.b, J = '#fff1d8', N = '#1f3f80', r = S.hat.r + .02, W = '#fffdf6', O = [.19, .262, .33, .395, .46, .525, .59, .655, .71].map((y, i) => [b.r(y) + (i < 2 ? .038 : .026), y, i % 2 ? N : J]), c = cloth(O);
      const hat = turn([[r - .05, -.045, '#cfc5b0'], [r + .026, -.055, W], [r + .046, .01], [r + .06, .058, N], [r + .064, .08, W], [r + .062, .104], [r + .04, .112], [r + .012, .062, '#e2d8c4'], [r - .012, .07, W], [r * .86, .14], [r * .56, .195], [0, .216]], W, { seg: 18 });
      return { c, wings: sleeves(S, J, N, { bands: [[.12, N], [.24, J], [.36, N], [.48, J]] }), high: 1.26, parts: [bust(S), turn([[0, .085], [b.r(.08) + .012, .078], [b.r(.12) + .016, .12], [b.r(.2) + .016, .2]], '#182f58', { seg: 20 }), drape(O, J),
        turn([[.32, .655, '#96211a'], [.385, .66, CRIMSON], [.402, .695], [.372, .732], [.32, .738]], CRIMSON, { seg: 20 }), patch(c, { phi: PI, y0: .42, y1: .69, half: t => .82 * pow(t, .8), hex: CRIMSON, lift: .03, rows: 4, cols: 4 }),
        at(ball(.052, CRIMSON, { seg: 7, rows: 5 }), 0, .65, .394, 0, 0, 0, 1.1, .9, .8), [1, -1].map(k => at(plate([[-.03, .02], [-.058, -.15], [-.004, -.185], [.05, -.14], [.03, .02]], .026, '#cf3324', { r: .008 }), k * .038, .628, .398, -.08, k * .1, k * .36)), wear(S, hat, .34, -.16)] };
    },
    rain(S) {
      const Y = '#ffb300', D = '#d07f08', N = NAVY, O = [[.472, .165, D], [.472, .19, Y], [.448, .29], [.418, .43], [.388, .56], [.35, .7]], c = cloth(O), q = S.hat, flap = [[.442, .475, D], [.44, .492, Y], [.412, .6], [.352, .71]];
      return { c, wings: sleeves(S, Y, D, { w: 1.12 }), high: 1.25, parts: [bust(S), drape(O, Y, { fold: (a, t) => .012 * pow(1 - t, 2) * cos(a * 5) }), drape(flap, Y, { gap: t => lerp(.95, .7, t), seg: 14 }), tape(c, [[0, .185], [0, .42], [0, .69]], .13, '#ffbe1f', .014, 5), [.26, .375, .49, .605].map(y => c.on(stud(.032, N, .022, 8), 0, y, .014)),
        [1, -1].map(k => [c.on(plate(rr(.17, .12, .022, 1), .03, D, { face: '#ffbe1f', back: false }), k * .7, .295, .006), c.on(bx(.19, .05, .036, Y, { r: .012, f: { ny: D } }), k * .7, .352, .014)]), turn([[.34, .655, D], [.402, .662, Y], [.42, .7], [.408, .742, N], [.36, .745], [.335, .7]], Y, { seg: 20 }), wear(S, ACC.souwester({ ...q, r: q.r + .02, k: 1.06 }, [Y, D]), .4)] };
    },
    diver(S) {
      const C = '#cfae72', CD = '#8f6a3a', CU = '#93492e', CL = '#ad5f39', BR = GOLD, G = '#1c4d60', R = .468, O = [[.33, .1, CD], [.39, .16, C], [.428, .26], [.4, .335], [.432, .4], [.42, .54], [.385, .65], [.36, .7]], c = cloth(O), arc = t => [R * sin(t), -R * cos(t)];
      const port = r => turn([[r, -.03, BR], [r, .026], [r * .78, .04], [r * .7, .016, G], [0, .034, '#2f7488']], BR, { seg: 9 }), ring = turn([...[0, .4, .8, 1.2, 1.6, 2, 2.32].map(arc), [.352, .33, BR], [.402, .326], [.42, .35], [.408, .384], [.355, .39], [.322, .366], [.308, .31, '#46291c'], [.2, .06]], CU, { seg: 18 });
      const helm = K.merge([at(K.merge([ring, seq(8, i => { const a = (i + .5) / 8 * TAU; return at(rivet(.024, '#ffe2a0'), sin(a) * .382, .392, cos(a) * .382, -PI / 2, 0, 0); })]), 0, 0, 0, PI / 2, 0, 0), [1, -1].map(k => at(at(port(.145), 0, 0, 0, 0, 0, -k * PI / 2), k * (R - .012), .02, -.03)), at(at(port(.105), 0, 0, 0, .5, 0, 0), 0, (R - .008) * cos(.5), (R - .008) * sin(.5)),
        at(turn([[.05, -.03, BR], [.05, .03], [.036, .034], [.036, .052], [.066, .056, CRIMSON], [.066, .078], [0, .084]], BR, { seg: 7 }), 0, R * cos(.42), -R * sin(.42), -.42, 0, 0), at(turn([[.075, -.03, BR], [.075, .02], [.05, .03, '#46291c'], [0, .024]], BR, { seg: 8 }), 0, .06, -R + .01, -PI / 2 + .1, 0, 0)]);
      return { c, wings: sleeves(S, C, '#5b3a2a', { w: 1.12, th: .056 }), high: 1.4, hang: { d: .5 }, parts: [bust(S, 1.8), drape(O.slice(0, -1), C, { seg: 16 }), hoop(c, .325, .07, .026, LEATHER, 16), c.on(buckle(.1, .085), 0, .325, .024), [.46, -.46, .86, -.86].map(a => c.on(bx(.105, .12, .055, '#5d6b77', { r: .018 }), a, .318, .044)),
        turn([[.36, .59, CU], [.432, .588, BR], [.45, .608, CL], [.43, .645], [.36, .7]], CU, { seg: 16 }), seq(8, i => at(at(rivet(.024, '#ffe2a0'), 0, 0, 0, -.8, 0, 0), 0, .632, .44).rotateY((i + .5) / 8 * TAU)),
        c.on(plate(rr(.25, .135, .04, 1), .05, BR, { r: .012, face: '#f0ad34', back: false }), 0, .465, .02), [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => c.on(at(rivet(.015, BRONZE), x * .092, y * .038, 0), 0, .465, .047)), at(helm, 0, .905, -.005, -.1, 0, 0)] };
    },
    captain(S, load) {
      const N = NAVY, L = '#2a58a8', G = GOLD, O = [[.45, .19, G], [.448, .218, N], [.425, .32], [.405, .43], [.396, .54], [.37, .63], [.345, .7]], c = cloth(O), q = S.hat, r = q.r + .02, W = '#fffdf6';
      const hat = K.merge([turn([[r - .05, -.045, N], [r + .022, -.052], [r + .02, .036, G], [r + .024, .054, W], [r + .1, .13], [r + .112, .154, N], [r + .1, .172, W], [r * .8, .196, '#f3ead8'], [0, .214]], W, { seg: 20 }), peak(r, .13, .035, G), at(at(stud(.036, G, .02, 7), 0, 0, 0, -PI / 2, 0, 0), 0, .208, 0), at(stud(.056, G, .022, 9), 0, .008, r + .018), at(stud(.028, CRIMSON, .012, 6), 0, .008, r + .038)]);
      const board = k => at(turn([[.075, -.08, BRONZE], [.112, -.072], [.112, -.024, G], [.1, .014], [.06, .034], [0, .04]], G, { seg: 8 }), k * .36, .69, 0, 0, 0, -k * .3, 1, 1, 1.15);
      const lapel = k => [patch(c, { phi: t => k * lerp(.13, .37, t), y0: .47, y1: .69, half: t => lerp(.012, .27, t), hex: L, lift: .02, rows: 3, cols: 2 }), tape(c, [[k * .13, .465], [k * .38, .575], [k * .64, .67]], .022, G, .028, 5)];
      return { c, wings: sleeves(S, N, G, { bands: [[.3], [.44, G], [.51, N]] }), high: 1.25, parts: [bust(S), drape(O, N), patch(c, { y0: .47, y1: .7, half: t => lerp(.01, .16, t), hex: W, lift: .01, rows: 2, cols: 2 }), lapel(1), lapel(-1), c.on(plate([[0, -.14], [.034, -.03], [.02, .05], [-.02, .05], [-.034, -.03]], .02, '#1a2230', { r: 0, back: false }), 0, .6, .022),
        [1, -1].map(k => [.252, .322, .392, .462].map(y => c.on(stud(.028, '#f0a92c', .024, 8), k * .3, y, .004))), turn([[.32, .665, '#cfc5b0'], [.37, .67, W], [.374, .71], [.345, .738], [.31, .735]], W, { seg: 18 }), board(1), board(-1), !load && [tape(c, [[PI, .19], [PI, .3], [PI, .4]], .02, '#152c55', .006, 3), tape(c, [[PI - .7, .43], [PI, .43], [PI + .7, .43]], .06, L, .014, 5), [-.62, .62].map(k => c.on(stud(.024, '#f0a92c', .016, 6), PI + k, .43, .014))], wear(S, hat, .4)] };
    },
    pirate(S, load) {
      const C = '#b5241d', D = '#7d1716', G = GOLD, H = '#2b2438', b = S.b, r = S.hat.r + .018, O = [[.488, .145, G], [.484, .175, C], [.452, .28], [.42, .39], [.4, .5], [.374, .61], [.348, .7]], c = cloth(O), gap = t => t < .5 ? lerp(.62, .3, t * 2) : lerp(.3, .44, t * 2 - 1);
      const row = (x, y) => round(24, (s, k, a) => { const w = a > PI ? TAU - a : a, u = pow(w < 1.309 ? w / 1.309 : abs(w - 2.225) / .916, 2), R = r + x[0] + x[1] * u; return [R * s, y[0] + y[1] * u, R * k]; }); // the brim: folded up flat in front and at both sides, u is 1 at the three corners
      const hat = sheet([row([-.05, 0], [-.04, 0]), row([.03, .02], [-.05, 0]), row([.055, .12], [.07, -.075]), row([.07, .24], [.2, -.135]), row([.062, .245], [.226, -.135]), row([.03, .2], [.2, -.13]), row([-.002, .02], [.05, -.02]), row([-.018, 0], [.14, 0]), row([-.1, 0], [.225, 0]), round(24, () => [0, .25, 0])], i => i === 3 || i === 4 ? G : H, { wrap: true });
      const vane = [[.02, 0, .014, .014], [-.09, .05, .055, .024], [-.19, .085, .09, .028], [-.26, .1, .074, .026], [-.37, .1, .112, .026], [-.46, .075, .088, .022], [-.56, .02, .09, .018], [-.64, -.05, .03, .01], [-.66, -.07, 0, 0]]; // a wavy edge and a quill make it a feather
      const plume = K.merge([loft(vane, SNOW, { seg: 6 }), pipe([[0, .016, 0], [0, .11, -.19], [0, .125, -.37], [0, .04, -.55]], .012, '#cdbf9f', { seg: 3, len: 5, caps: false })]);
      return { c, wings: sleeves(S, C, D, { bands: [[.3], [.5, G], [.56, D]], w: 1.12 }), high: 1.44, oneEye: 1, parts: [bust(S), turn([[0, .09, H], [.28, .085], [.36, .17], [.395, .3], [.395, .385, CREAM], [.375, .47], [.33, .7]], CREAM, { seg: 12, a0: -1.1, a1: 1.1 }), turn([[0, .142, D], [.486, .142]], D, { seg: 16, a0: .64, a1: TAU - .64 }), drape(O, C, { gap, trim: G, tw: .05 }),
        hoop(c, .4, .1, .03, '#4a2c1f', 20), c.on(buckle(.15, .135), 0, .4, .03), [1, -1].map(k => [.25, .52, .6].map(y => c.on(stud(.026, G, .02, 6), k * (gap((y - .145) / .555) + .22), y, .002))), !load && [tape(c, [[PI, .15], [PI, .24], [PI, .34]], .022, D, .006, 3), [-.3, .3].map(k => c.on(stud(.026, G, .02, 6), PI + k, .4, .028))],
        turn([[.33, .64, '#d9ccb2'], [.39, .655, CREAM], [.395, .69], [.36, .735], [.32, .735]], CREAM, { seg: 16 }), at(plate([[-.05, .05], [-.085, -.1], [-.03, -.075], [0, -.13], [.03, -.075], [.085, -.1], [.05, .05]], .04, CREAM, { r: .012, back: false }), 0, .6, .385, -.1, 0, 0),
        tape(b, [[-.72, .97], [-.2, 1.03], [.5, 1.07], [1.2, 1.03]], .035, LEATHER, .012, 7), b.on(spot(.088, .098, '#241d2e', { seg: 10, d: .03, tuck: .02 }), -S.E.a, S.E.y, .022), wear(S, K.merge([hat, at(at(plume, 0, 0, 0, 0, 0, -.35, 1.2), .29, .19, .12, .4, -.16, 0)]), .3)] };
    },
    robot(S, load) {
      const T = '#86a3b3', TD = '#587384', E = '#138a86', n = 20 * FINE, sq = (v, p) => Math.sign(v) * pow(abs(v), p);
      // rounded-square rings: [half width, half depth, height, paint?]
      const pod = (rows, hex, p = .52) => { const band = []; let c = hex; rows.forEach((r, i) => { if (r[3]) c = r[3]; band[i] = c; }); return sheet(rows.map(r => seq(n, j => { const a = (j + .5) / n * TAU; return [r[0] * sq(sin(a), p), r[2], r[1] * sq(cos(a), p)]; })), i => band[i], { wrap: true }); };
      const c = cloth([[.36, .12], [.42, .16], [.43, .3], [.42, .5], [.41, .6], [.34, .68]]); c.pt = (a, y, l) => { const R = 1 / pow(pow(abs(sin(a)) / c.r(y), 3.6) + pow(abs(cos(a)) / (c.r(y) * .93), 3.6), 1 / 3.6) + l; return [sin(a) * R, y, cos(a) * R]; };
      c.on = (g, a, y, l = 0, roll = 0) => { const p = c.pt(a, y, 0), q = c.pt(a + .02, y, 0), h = atan2(p[2] - q[2], q[0] - p[0]); return at(at(g, 0, 0, 0, 0, 0, roll), p[0] + sin(h) * l, y, p[2] + cos(h) * l, 0, h, 0); }; // the tin is square with round corners
      const F = .392, front = (g, x, y, z = 0) => at(g, x, y, F + z), studs = [.2, .325, .45, .57], tin = '#cfdde3';
      const helm = K.merge([at(pod([[0, 0, -.375], [.32, .25, -.375, E], [.385, .305, -.34], [.405, .325, -.28, T], [.405, .325, .24], [.41, .33, .25, E], [.422, .342, .29], [.41, .33, .325], [.345, .27, .33], [.325, .25, .3, '#22303a'], [.24, .2, .06]], T, .46), 0, 0, 0, PI / 2, 0, 0), [1, -1].map(k => [at(cy(.1, .11, .07, CRIMSON, { seg: 10, nb: true, r: .02 }), k * .425, -.01, -.03, 0, 0, -k * PI / 2), at(cy(.045, .05, .05, GOLD, { seg: 7, nb: true }), k * .47, -.01, -.03, 0, 0, -k * PI / 2)]),
        pipe([[0, .3, -.1], [0, .5, -.13]], .016, GOLD, { seg: 5, caps: false }), at(cy(.05, .06, .035, E, { seg: 8, nb: true }), 0, .335, -.105), at(ball(.052, '#ff4a34*1.25', { seg: 8, rows: 5 }), 0, .53, -.135), [-1.42, -.9, -.42, .42, .9, 1.42].map(a => { const R = pow(pow(abs(sin(a)) / .405, 4.35) + pow(cos(a) / .325, 4.35), -1 / 4.35); return at(at(rivet(.02, tin), 0, 0, 0, -PI / 2, 0, 0), sin(a) * R, cos(a) * R, .16, 0, 0, -a); })]);
      const arm = s => { const g = turn([[0, -.455, '#9db6c3'], [.06, -.43], [.052, -.365, CRIMSON], [.078, -.35], [.078, -.31, E], [.064, -.3], [.064, -.23, TD], [.05, -.205, T], [.064, -.16, TD], [.05, -.115, T], [.072, -.03, E], [.06, .045], [0, .065]], T, { seg: 7 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * .95 + .055 * s * min(max(-p.getY(i), 0) * 3.4, 1.25), p.getY(i), p.getZ(i) * 1.3); return g; };
      return { c, wings: [1, -1].map(arm), high: 1.45, key: 1, hang: { d: .4 }, parts: [bust(S, 1.8), pod([[0, 0, .11, TD], [.36, .33, .11], [.405, .375, .135], [.42, .39, .17, T], [.43, .4, .32], [.41, .38, .59], [.34, .31, .65, E], [.3, .28, .7]], T), at(helm, 0, .92, .0, -.08, 0, 0),
        front(plate(rr(.5, .32, .05, 1), .03, E, { r: .01, face: '#e4ece6', back: false }), 0, .385, .006), front(at(turn([[.095, 0, GOLD], [.095, .03], [.078, .034, '#fff4de'], [0, .032]], GOLD, { seg: 12 }), 0, 0, 0, PI / 2, 0, 0), -.115, .4, .02), front(at(plate([[-.012, -.02], [.012, -.02], [0, .075]], .01, CRIMSON, { r: 0, back: false }), 0, 0, 0, 0, 0, -.6), -.115, .4, .058),
        [[CRIMSON, .45], ['#ffc860*1.4', .375]].map(([h, y]) => front(stud(.032, h, .03, 8), .07, y, .02)), [0, 1, 2].map(i => front(bx(.1, .018, .02, TD, { r: 0 }), .165, .345 + i * .042, .02)), front(bx(.4, .022, .02, TD, { r: 0 }), 0, .265, .018), [-1, 1].map(k => studs.map(y => [c.on(rivet(.019, tin), k * .74, y), !load && c.on(rivet(.019, tin), PI + k * .74, y)])), !load && [0, 1, 2].map(i => c.on(bx(.3, .02, .02, TD, { r: 0 }), PI, .2 + i * .045, .004))] };
    },
    royal(S, load) {
      const V = '#5f2a9c', W = SNOW, G = GOLD, b = S.b, r = S.hat.r + .024, O = load ? [[.62, .1, W], [.59, .175, V], [.49, .29], [.44, .44], [.39, .64], [.35, .7]] : [[.68, .1, W], [.65, .175, V], [.575, .3], [.49, .43], [.43, .55], [.39, .64], [.35, .7]], c = cloth([.1, .2, .3, .4, .5, .6, .7].map(y => [b.r(y) + .006, y])), back = cloth(O), gap = t => t < .62 ? 1.9 : lerp(1.9, .82, pow((t - .62) / .38, .8));
      c.pt = (a, y, l) => { const w = abs(atan2(sin(a), cos(a))), k = clamp((w - gap(clamp((y - .1) / .6, 0, 1)) + .32) / .24, 0, 1), R = lerp(c.r(y), back.r(y), k) + l; return [sin(a) * R, y, cos(a) * R]; }; // straps lie on the bird in front and on the cape behind
      const top = [.225, .135, .09, .135], crown = K.merge([sheet([[-.05, -.04, 0], [.03, -.045, 0], [.034, -.008, 0], [.016, .004, 0], [.016, 0, 1], [-.008, 0, 1], [-.014, .02, 0]].map(([d, y, k]) => round(20, (s, z, a, j) => { const h = lerp(top[floor(j) % 4], top[(floor(j) + 1) % 4], j % 1) * k, R = r + d + h * .32; return [R * s, y + h, R * z]; })), i => i < 2 ? BRONZE : G, { wrap: true }), turn([[r - .008, .0, '#6d32ad'], [r * .92, .075], [r * .55, .14], [0, .155]], '#6d32ad', { seg: 10 }),
        seq(5, i => [at(ball(.036, W, { seg: 5, rows: 3 }), 0, .243, r + .09).rotateY(i / 5 * TAU), at(at(stud(.038, [CRIMSON, '#1d8f8a', '#2f62c4', '#3f9a48', '#e06a1c'][i], .03, 5), 0, 0, 0, -.3, 0, 0), 0, .04, r + .028).rotateY((i + .5) / 5 * TAU)])]);
      const trunk = dab(turn([[0, .075], [b.r(.075), .075], ...[.1, .17, .26, .36, .46, .56, .64].map(y => [b.r(y), y])], INK, { seg: 15, a0: -2.2, a1: 2.2 }), WHITE, (a, y) => blob(a, y, 0, 1.12, .26, .35)), link = [-1.05, -.8, -.55, -.28, 0, .28, .55, .8, 1.05].map(a => { const y = .47 + .15 * pow(abs(a) / 1.05, 1.7), R = b.r(y) + .03; return [sin(a) * R, y, cos(a) * R]; });
      const anchor = load ? 0 : [tape(back, [[PI, .24], [PI, .36], [PI, .49]], .032, G, .02, 4), tape(back, [[PI - .17, .43], [PI, .43], [PI + .17, .43]], .03, G, .022, 2), tape(back, [[PI - .3, .345], [PI - .22, .27], [PI, .235], [PI + .22, .27], [PI + .3, .345]], .034, G, .022, 8), back.on(pipe(round(7, (s, k) => [s * .034, k * .034, 0]), .013, G, { closed: true, len: 7, seg: 4 }), PI, .525, .018)];
      return { c, wings: sleeves(S, V, W, { w: 1.1 }), high: 1.33, sway: .5, hang: { d: .43 }, parts: [trunk, bust(S), turn([[0, .13, V], [.56, .13]], V, { seg: 10, a0: 1.95, a1: TAU - 1.95 }), drape(O, V, { gap, trim: W, tw: .06, lining: '#8a3fb0', deep: load ? .24 : .36, seg: 18, fold: (a, t) => .024 * pow(1 - t, 1.5) * cos((a - PI) * 7) }), anchor, seq(9, i => !(load && abs(i - 4) < 2) && back.on(spot(.02, .032, INK, { seg: 5, dot: true, d: .004 }), 2 + i * (TAU - 4) / 8, .137, .026)),
        turn([[.33, .64, '#cfc5b0'], [.425, .636, W], [.452, .675], [.425, .72], [.33, .742]], W, { seg: 16 }), seq(12, i => at(at(spot(.017, .028, INK, { seg: 5, dot: true, d: .006 }), 0, 0, 0, -.5, 0, 0), 0, i % 2 ? .697 : .67, i % 2 ? .443 : .452).rotateY((i + .5) / 12 * TAU)),
        pipe(link, .021, G, { seg: 4, len: 14, caps: false, paint: i => i % 2 ? G : BRONZE }), b.on(at(turn([[.078, -.01, BRONZE], [.076, .018, G], [.05, .03], [.044, .022, CRIMSON], [0, .038]], G, { seg: 8 }), 0, 0, 0, PI / 2, 0, 0), 0, .44, .012), wear(S, crown, .16, -.1, .012)] };
    },
    keeper(S) {
      const C = '#f7ead0', N = NAVY, G = GOLD, r = S.hat.r + .02, O = [[.478, .13, N], [.474, .168, C], [.45, .27], [.42, .4], [.396, .53], [.345, .7]], c = cloth(O), cape = [[.5, .465, N], [.496, .49, C], [.45, .605], [.39, .68], [.35, .715]];
      const hat = K.merge([turn([[r - .05, -.045, C], [r + .022, -.052], [r + .022, .012, N], [r + .06, .075], [r + .056, .115], [r * .8, .168], [r * .4, .19], [0, .194]], N, { seg: 20 }), peak(r, .11, .03), at(stud(.058, G, .02, 9), 0, .04, r + .034), at(stud(.03, '#ffd98a*1.5', .016, 7), 0, .04, r + .052)]);
      return { c, wings: sleeves(S, C, N, { w: 1.1 }), high: 1.22, parts: [bust(S), drape(O, C, { fold: (a, t) => .01 * pow(1 - t, 2) * cos(a * 5) }), tape(c, [[0, .14], [0, .4], [0, .7]], .028, N, .012, 5), [1, -1].map(k => [.225, .325, .5].map(y => c.on(stud(.03, G, .024, 8), k * .22, y, .004))), hoop(c, .405, .075, .024, LEATHER, 20), c.on(buckle(.11, .1), 0, .405, .026), c.on(lantern(1.35), .8, .15, .09), drape(cape, C, { gap: () => 1.05, trim: N, tw: .03, seg: 14 }),
        turn([[.33, .655, N], [.392, .66], [.408, .7], [.372, .74], [.32, .74]], N, { seg: 18 }), wear(S, hat, .38)] };
    },
  };
  // Wellies, by D.GEAR.boots: [boot, sole, band, toe]. s 1 is the left foot, -1 the right: the golden pair has a wing on the outside of each heel.
  const WELLY = [0, ['#ffbf00', '#4a4550', '#ffd65c'], ['#c42a1c', '#3a3640', SNOW], ['#a5680a', SNOW, '#ffc93c', '#d9951a']], pairs = [];
  const welly = (lvl, s) => {
    const [c, sole, band, toe] = WELLY[lvl], up = loft([[-.105, .07, 0, 0], [-.092, .076, .068, .068], [-.02, .09, .086, .09], [.09, .083, .096, .08], [.2, .07, .1, .068, toe], [.268, .058, .064, .046], [.29, .054, 0, 0]], c, { seg: 8 }), p = up.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, max(p.getY(i), .03)); // a flat sole
    const wing = [[0, 0], [.09, -.035], [.19, -.012], [.166, .02], [.255, .065], [.222, .094], [.29, .175], [.16, .185], [.03, .12]].map(([x, y]) => [x * s, y]); if (s < 0) wing.reverse();
    return K.merge([up, at(plate([[-.066, -.115], [.066, -.115], [.093, -.05], [.096, .05], [.113, .15], [.056, .3], [-.056, .3], [-.113, .15], [-.096, .05], [-.093, -.05]], .036, sole, { r: 0 }), 0, .018, 0, PI / 2, 0, 0), at(turn([[.086, .1], [.085, .13, band], [.1, .136], [.101, .176], [.07, .186]], c, { seg: 8 }), 0, 0, -.02), lvl > 2 && at(plate(wing, .03, '#fffdf7', { r: 0 }), s * .07, .07, -.045, 0, s * .6, 0, 1.12)]);
  };
  const boot = lvl => pairs[lvl] || (pairs[lvl] = [1, -1].map(s => welly(lvl, s)));
  // What Pim wears on the back, by D.GEAR.pack. c: the cloth it is strapped over, d: how far back it hangs, y its middle, lift of the straps
  const pack = (lvl, c, { d = c.r(.5), y = .47, lean = 0, lift = .024 } = {}) => {
    if (!lvl) return []; const A = '#7a4527', AD = '#552f1b', R0 = { r: 0 }, g = [], put = (p, x, py, z, rx = 0, ry = 0, rz = 0) => { g.push(at(p, x, py, z, rx, ry, rz)); }, strap = (x, y0, y1, z) => put(bx(.045, y1 - y0, .02, AD, R0), x, (y0 + y1) / 2, z), clip = (x, py, z) => put(bx(.062, .05, .022, GOLD, R0), x, py, z), hang = roll => g.map(p => at(at(p, 0, 0, 0, 0, PI, roll), 0, y, -d, lean, 0, 0));
    const roll = (l, R, a, b) => turn([[0, -l, b], [R * .45, -l, a], [R * .78, -l, b], [R, -l + .014, a], [R, -l * .62, AD], [R, -l * .5, a], [R, l * .5, AD], [R, l * .62, a], [R, l - .014], [R * .78, l, b], [R * .45, l, a], [0, l, b]].map((q, i, all) => q[2] || i < 1 ? q : [q[0], q[1], all[i - 1][2]]), a, { seg: 8 }).rotateZ(PI / 2);
    if (lvl === 1) {
      const B = '#b5945a', F = '#96733c'; y -= .05; put(bx(.42, .27, .21, B, { r: .045, tx: .93 }), 0, 0, .045); put(plate([[-.212, -.01], [-.15, -.075], [.15, -.075], [.212, -.01], [.204, .135], [-.204, .135]], .03, A, { r: .012, face: F, back: false }), 0, .01, .158); put(bx(.41, .035, .2, F, { r: .012 }), 0, .138, .062); for (const x of [-.1, .1]) { strap(x, -.1, .02, .178); clip(x, -.045, .186); }
      return [hang(.09), tape(c, [[2.75, .58], [2.1, .67], [1.5, .7], [1.0, .675], [.45, .6], [-.1, .52], [-.7, .435], [-1.4, .37], [-2.1, .35], [-2.75, .37]], .062, A, lift, 18), c.on(buckle(.09, .08), .22, .567, lift)];
    }
    const big = lvl > 2, B = big ? '#1f6f8a' : '#5c8745', BD = big ? '#154f66' : '#436a33', w = big ? .52 : .47, h = big ? .52 : .43;
    put(bx(w, h, .34, B, { r: .07, tx: .92 }), 0, 0, .07); put(bx(w * .98, .13, .36, BD, { r: .045, tx: .9, tz: .92 }), 0, h / 2 - .02, .075); put(bx(w * .68, h * .42, .1, B, { r: .035 }), 0, -h * .2, .25); put(bx(w * .7, .07, .115, BD, R0), 0, h * .02, .255);
    for (const k of [-1, 1]) { put(bx(.09, h * .42, .2, BD, { r: .035 }), k * (w / 2 + .01), -h * .16, .07); strap(k * w * .22, -h * .1, h * .46, .262); clip(k * w * .22, h * .16, .268); }
    if (big) {
      put(pipe([[-.28, -.3, .02], [-.28, .1, .02], [-.28, .44, .02], [-.2, .53, .02], [0, .55, .02], [.2, .53, .02], [.28, .44, .02], [.28, .1, .02], [.28, -.3, .02]], .024, GOLD, { seg: 4, len: 11 }), 0, 0, 0); put(roll(.33, .082, '#c9402c', SNOW), 0, h / 2 + .115, .1);
      put(pipe([[-.28, .4, .02], [-.38, .47, .02], [-.47, .45, .02], [-.475, .4, .02]], .015, GOLD, { seg: 4, len: 4 }), 0, 0, 0); put(lantern(1.25), -.475, .14, .02); put(pipe([[.28, .1, .06], [.28, 1.0, .06]], .014, CREAM, { seg: 4 }), 0, 0, 0); put(ball(.03, GOLD, { seg: 5, rows: 4 }), .28, 1.01, .06);
      put(plate([[0, 0], [0, -.22], [.4, -.11]], .022, '#d8452f', R0), .285, .97, .06, 0, 0, -.06); put(plate([[.06, -.0165], [.06, -.2035], [.13, -.184], [.13, -.036]], .028, SNOW, R0), .285, .97, .06, 0, 0, -.06);
    } else put(roll(.37, .088, '#c9402c', SNOW), 0, h / 2 + .125, .07);
    const path = k => [[k * 2.7, .62], [k * 2.0, .69], [k * 1.5, .7], [k * 1.1, .67], [k * .86, .59], [k * .8, .48], [k * .95, .37], [k * 1.35, .32], [k * 2.0, .3], [k * 2.7, .3]];
    return [hang(0), [1, -1].map(k => [tape(c, path(k), .065, A, lift, 11), c.on(bx(.08, .07, .028, GOLD, R0), k * .8, .48, lift)])];
  };
  // The tin robot's key turns by itself, so it is a mesh of its own
  let keyGeo = null; const windup = () => keyGeo || (keyGeo = K.merge([at(cy(.036, .036, .2, BRONZE, { seg: 7, r: 0 }), 0, 0, -.06, PI / 2, 0, 0), at(cy(.06, .085, .07, GOLD, { seg: 9, r: .02 }), 0, 0, -.18, -PI / 2, 0, 0), ...[1, -1].map(k => at(pipe(round(10, (s, c) => [c * .1, s * .1, 0]), .04, GOLD, { closed: true, len: 10, seg: 5 }), k * .155, 0, -.18))]));
  // Five painted faces share one vertex buffer; blinking swaps the index only.
  const faces = S => {
    const h = S.hd || S.b, E = S.E, { a, y, rx, ry, ring } = E, k = rx / .052, line = ring || INK, both = f => [1, -1].flatMap(s => S.oneEye && s < 0 ? [] : f(s)), L = E.lift || .008;
    const pip = (s, dx, dy, r, l) => h.on(at(spot(r, r, '#ffffff*1.15', { seg: 8, d: .006, dot: true }), dx, dy, FINE > 1 ? l + .007 : l), s * a, y, L);
    const bed = s => ring ? [h.on(spot(rx * 1.42, ry * 1.32, ring, { d: .008, tuck: .016 }), s * a, y, .002)] : [];
    const open = both(s => [...bed(s), h.on(spot(rx, ry, '#141f28', { d: .016 }), s * a, y, L), pip(s, rx * .3, ry * .4, rx * .36, .014), pip(s, -rx * .34, -ry * .36, rx * .17, .013)]);
    const blink = both(s => [h.on(stroke([[-rx * 1.05, ry * .12], [0, -ry * .3], [rx * 1.05, ry * .12]], .0145 * k, line), s * a, y, L)]);
    const happy = both(s => [h.on(stroke([[-rx * 1.12, -ry * .3], [-rx * .55, ry * .32], [rx * .55, ry * .32], [rx * 1.12, -ry * .3]], .0165 * k, line), s * a, y, L)]);
    // big damp eyes looking down, and a tear. (No brows: a steep camera turns drooping brows into cross ones.)
    const tear = k => sheet([[0, -1, 0], [.62, -.74, .5], [.9, -.2, .8], [.55, .5, .6], [0, 1.25, .1]].map(([r, v, z]) => seq(8, i => { const q = i / 8 * TAU; return [cos(q) * r * k, v * k, sin(q) * r * k * .55 + z * k * .35]; })), '#5cc3ea*1.15', { wrap: true });
    const sad = both(s => [...bed(s), h.on(at(spot(rx * .98, ry * .9, '#141f28', { d: .016 }), 0, -ry * .1, 0), s * a, y, L), pip(s, 0, ry * .3, rx * .44, .015), pip(s, s * rx * .3, -ry * .52, rx * .26, .013), h.on(at(tear(.03 * max(k, .8)), s * rx * .75, -ry * 1.35, .012), s * a, y, L)]);
    // The same steep camera makes this one easy: brows that drop towards the beak, over eyes cut short.
    const cross = both(s => [...bed(s), h.on(at(spot(rx, ry * .86, '#141f28', { d: .016 }), 0, -ry * .1, 0), s * a, y, L), pip(s, rx * .3, ry * .1, rx * .3, .014), h.on(stroke([[s * rx * 1.45, ry * 1.42], [s * rx * .1, ry * .98], [-s * rx * 1.25, ry * .42]], .026 * k, E.brow || INK, 3), s * a, y, L + .016)]);
    return [open, blink, happy, sad, cross];
  };

  const breeds = {}, looks = {};
  const breed = id => breeds[id] || (breeds[id] = (() => {
    const S = (BIRDS[id] || BIRDS.gull)(), h = S.hd || S.b, y = S.hatY || S.E.y + S.E.ry + .03, w = S.wing, ys = w.y || S.b.yN - .075, xs = S.b.r(ys) - .02;
    S.k = S.eyeK || S.small || 1; S.hat = { y, z: h.z, r: h.r(y), h: h.top - y, k: clamp(h.r(y) / .3, .62, 1.08), c: h.yH };
    S.body = K.merge([S.s, ...S.x]); S.wings = [1, -1].map(k => wingGeo(w, k)); S.shoulder = [xs, ys, S.b.z]; S.flare = clamp(atan2(S.b.B + .035 - xs, ys - S.b.yB), .16, .5); S.foot = K.merge(footGeo(S.foot, S.leg || 0)); S.stance = S.b.B * .4; S.height = h.top;
    S.reach = clamp((S.hold[1] - .06) / w.len / .95, 1, 1.62); return S;
  })());
  const look = (species, acc, tint, role, outfit, load) => {
    if (DRESS[outfit]) acc = 'none'; // clothes bring their own hat
    const key = species + '|' + acc + '|' + (acc === 'none' ? 0 : tint) + '|' + (role || '') + (outfit ? '|' + outfit + '|' + load : ''); if (looks[key]) return looks[key];
    let S = breed(species); const q = S.hat, c = TINT[acc] && TINT[acc][tint % 5], fit = DRESS[outfit] && DRESS[outfit](S, load), parts = fit ? fit.parts : [S.body.clone()];
    if (S.crest && !HATS[acc]) parts.push(...S.crest.map(g => g.clone()));
    if (fit) { // clothes come with their own arms, which start further out and hang clear of the hem
      const xs = fit.c.r(S.shoulder[1]) - .02; S = { ...S, wings: fit.wings, shoulder: [xs, S.shoulder[1], 0], flare: fit.flare || clamp(atan2(max(fit.c.r(.22), fit.c.r(.36)) + .05 - xs, S.shoulder[1] - .3), .3, .6), height: fit.high || S.height, oneEye: fit.oneEye };
      parts.push(...pack(load, fit.back || fit.c, fit.hang)); if (fit.key) S.key = [windup(), ...[[.52, .4], [.41, .6], [.42, .72], [.42, .76]][load]];
    } else if (role) parts.push(...apron(S, role === 'player', load));
    if (!fit && load) parts.push(...pack(load, S.b, { lift: .045 }));
    if (HATS[acc]) parts.push(at(at(ACC[acc](q, c), 0, q.y - q.c, 0), 0, q.c, q.z, -HATS[acc] * (S.hatTilt ?? 1), 0, 0));
    else if (acc === 'scarf') parts.push(...scarf(S, c)); else if (acc === 'glasses') parts.push(...glasses(S, c));
    else if (acc === 'bow') { const h = S.hd || S.b; parts.push(h.on(ACC.bow({ k: clamp(q.k, .7, 1) }, c), .85, lerp(q.y, h.top, .62), .035, -.4)); }
    const wood = K.merge(parts), sets = faces(S).map(l => K.merge(l)), n0 = wood.index.count, counts = sets.map(g => g.index.count), all = K.merge([wood, ...sets]), src = all.index.array; let from = n0;
    const face = counts.map(n => { const ix = new src.constructor(n0 + n); ix.set(src.subarray(0, n0)); ix.set(src.subarray(from, from + n), n0); from += n; const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, all.attributes[k]); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; });
    return looks[key] = { key, S, face, worn: 0 };
  };
  // Outfits are shared, and the ones nobody is wearing are let go after a while: all 396 together would hold 47 MB.
  const SPARE = 24, spare = [];
  M.release = g => {
    const a = g.userData.a; if (!a || !a.look) return; const l = a.look; a.look = null; if (--l.worn > 0) return; spare.push(l);
    while (spare.length > SPARE) { const o = spare.shift(); delete looks[o.key]; for (const q of o.face) q.dispose(); }
  };

  let born = 0;
  // The player also has an outfit (an id in D.OUTFITS), boots and a pack (0 to 3, the names in D.GEAR). Boots lift Pim a little, so they show under every hem.
  M.bird = ({ species = 'gull', acc = 'none', tint = 0, role, outfit, boots, pack } = {}) => {
    const own = role === 'player' && species === 'puffin', shoes = own ? clamp(boots | 0, 0, 3) : 0, up = shoes ? .05 : 0;
    const L = look(species, acc || 'none', tint || 0, role, own ? DRESS[outfit] ? outfit : 'mender' : '', own ? clamp(pack | 0, 0, 3) : 0), { S, face } = L, g = new THREE.Group(), rig = new THREE.Group(), body = K.mesh(face[0]), w = S.wings.map(x => K.mesh(x, { cast: false })), f = [0, 1].map(i => K.mesh(shoes ? boot(shoes)[i] : S.foot, { cast: false })), [xs, ys, zs] = S.shoulder;
    rig.add(body, w[0], w[1]); g.add(rig, f[0], f[1]); w[0].position.set(xs, ys, zs); w[1].position.set(-xs, ys, zs); const wide = S.stance + (shoes ? .02 : 0); f[0].position.set(wide, 0, .1); f[1].position.set(-wide, 0, .1); f[0].rotation.y = .16; f[1].rotation.y = -.16;
    let key = null; if (S.key) { key = K.mesh(S.key[0], { cast: false }); key.position.set(0, S.key[1], -S.key[2]); rig.add(key); }
    g.userData = { species, hold: { y: S.hold[0] + up, z: S.hold[1] }, height: S.height + up, tall: max(0, S.height + up - 1.17), bob: 0, a: { rig, body, w, f, face, S, key, up, m: 0, x: 0, ph: born++ * 2.399 % TAU, t: 0, step: 0, s: 0, c: 0, h: 0, d: 0, w8: 0, jump: 0, wait: 1 + born * .73 % 3, shut: 0, mood: '' } };
    g.userData.a.look = L; L.worn++; const i = spare.indexOf(L); if (i >= 0) spare.splice(i, 1);
    M.animate(g, { t: 0, dt: 0, speed: 0 }); return g;
  };
  // Toy waddle. All poses are weights that ease in and out; nothing is allocated here.
  M.animate = (g, o) => {
    const u = g.userData, a = u.a; if (!a) return; const S = a.S, dt = min(o.dt || 0, .1), k = 1 - exp(-dt * 12), k2 = 1 - exp(-dt * 7), sp = clamp(o.speed || 0, 0, 1.2), mood = o.mood || 'ok'; a.t += dt; const t = a.t + a.ph;
    if (mood !== a.mood) { a.mood = mood; if (mood === 'happy') a.jump = 0; }
    a.s += (sp - a.s) * k; a.c += ((o.carrying ? 1 : 0) - a.c) * k; a.h += ((mood === 'happy' ? 1 : 0) - a.h) * k; a.d += ((mood === 'sad' ? 1 : 0) - a.d) * k2; a.m += ((mood === 'fed' ? 1 : 0) - a.m) * k2; a.x += ((mood === 'cross' ? 1 : 0) - a.x) * k; a.w8 += ((o.work ? 1 : 0) - a.w8) * k;
    if (a.s > .02) a.step += dt * (6.5 + 8.5 * a.s); if (a.h > .01) a.jump += dt;
    const s = min(a.s * 1.15, 1), c = a.c, h = a.h, d = a.d, w = a.w8 * (1 - c), idle = 1 - s, sn = sin(a.step), cs = cos(a.step), up = abs(sn), land = pow(1 - up, 3);
    // tired of waiting (m): looks left and right, and taps a foot now and then. Cross (x): leans in, wings on hips, and taps without end
    const m = a.m * idle, x = a.x * idle, gaze = sin(t * .95), look = m * gaze * (1.5 - .5 * gaze * gaze) * .5, tap = m * clamp(sin(t * .8 + 1) * 5 - 2.4, 0, 1) * max(0, sin(t * 11)) + x * max(0, sin(t * 17)), lead = a.ph > PI ? 1 : 0;
    // two glad jumps, a breath, again; smaller while walking off
    const j = a.jump % 1.5, air = j < .84 ? abs(sin(j / .42 * PI)) : 0, thump = j < .84 ? pow(1 - air, 4) : max(0, 1 - (j - .84) * 5), hop = air * h * (.25 - .13 * s) * (1 - c * .6);
    const breathe = sin(t * 2.1), y = up * .085 * s + hop, squash = land * .085 * s + thump * .1 * h * (1 - s * .6) + d * .05 - air * h * .05 + w * .03 * sin(t * 15) - breathe * .013 * idle + m * .03 + x * .022 * sin(t * 5);
    a.rig.position.y = y + a.up; u.bob = y;
    a.rig.rotation.set(.07 * s * (1 - c) - .1 * c + .17 * d + (.05 * m + .12 * x) * (1 - c) + idle * (1 - c) * (max(0, sin(t * .83)) * sin(t * 5.2) * .028) + w * (.1 + .035 * sin(t * 15)), (sn * .1 * s + idle * (1 - w) * sin(t * .47) * sin(t * 1.21) * .22 * (1 - d) * (1 - m) * (1 - x) + look) * (1 - c * .75), sn * .15 * s * (1 - c * .3) + idle * sin(t * 1.05) * .018 + h * sin(a.jump * 7.5) * .06 * idle + (lead ? -1 : 1) * (.02 * m + .03 * x));
    a.rig.scale.set(1 + squash * .55, 1 - squash, 1 + squash * .55);
    const flap = h * (1 - c), rest = S.flare + .16 * s + up * .16 * s + breathe * .02 * idle - d * .1 - m * .06 + x * .5, reach = 1 + (S.reach - 1) * c;
    for (let i = 0; i < 2; i++) {
      const q = i ? -1 : 1, W = a.w[i], F = a.f[i], A = q * sn, lift = max(0, A), beat = sin(t * 15 + i * PI);
      W.rotation.set((A * .38 * s + .14 * d + .1 * m + .34 * x) * (1 - c) * (1 - w) - 1.42 * c - w * (1.02 + .5 * beat), 0, q * (lerp(rest, .03, max(c, w * .8)) + flap * (1.15 + .55 * sin(a.jump * 24))));
      W.scale.y = reach; const toe = i === lead ? tap : 0; F.position.y = lift * .1 * s + hop * .82 + toe * .03; F.position.z = .1 - q * cs * .12 * s; F.rotation.x = -lift * .45 * s + air * h * .5 - toe * .42;
    }
    if (a.key) a.key.rotation.z -= dt * (.8 + 2.6 * a.s);
    // eyelids
    a.wait -= dt; if (a.wait < 0) { a.wait = 1.6 + Math.random() * 3.6; a.shut = .13; } a.shut -= dt; const f = a.face[h > .5 ? 2 : a.x > .5 ? 4 : a.shut > 0 ? 1 : d > .4 ? 3 : 0]; if (a.body.geometry !== f) a.body.geometry = f;
  };

  /* ---------------------------------------------------------------- 3. goods */
  // Fronts lean back a little so a high camera sees their faces. on(g, x, y, lift) seats a part that faces +z on such a front.
  const block = (w, h, d, y0, slope, hex, o = {}) => {
    const tz = 1 - slope / d, e = atan2(slope, h), g = at(bx(w, h, d, hex, { ...o, tz, sz: -slope / 2 }), 0, y0 + h / 2, 0);
    return { g, on: (p, x, y, lift = 0) => at(at(p, 0, 0, lift, 0, 0, 0), 0, 0, 0, -e, 0, 0) && at(p, x, y, d / 2 - slope * (y - y0) / h) };
  };
  const dial = (r, d, hex, o = {}) => at(cy(r, r, d, hex, { seg: o.seg || 12, r: o.r ?? .01, top: o.top, nb: true }), 0, 0, 0, PI / 2, 0, 0); // disc facing +z
  const GOODS = {
    // a neat parcel of broken bits: cracked casing, coil, loose dial, two stray wires, tied with string
    salvage() {
      const G = '#8f948a', S = '#f3dfb0', body = at(bx(.4, .23, .33, G, { r: .03, tx: .94, tz: .94, f: { py: '#a3a79c' } }), -.045, .125, -.015, 0, .1, .03), str = (w, h, d, x, y, z, ry = .1) => at(bx(w, h, d, S, { r: 0 }), x, y, z, 0, ry, 0);
      return [body, at(plate([[-.13, -.012], [-.05, .012], [0, -.022], [.06, .018], [.13, -.004], [.06, .044], [.005, .012], [-.05, .04]], .012, '#39424a', { r: 0, back: false }), -.085, .245, .05, -PI / 2, 0, .35), at(bx(.13, .1, .02, '#39424a', { r: 0 }), -.13, .12, .157, 0, .1, 0),
        at(turn([[.05, -.115, '#5b3a28'], [.05, -.1], ...seq(9, i => [i % 2 ? .074 : .098, -.09 + i * .0225, '#d67a34']), [.05, .1, '#5b3a28'], [.05, .115], [0, .115, '#efc08a']], '#d67a34', { seg: 9 }), .16, .105, .1, 0, 0, PI / 2 - .12, 1), at(dial(.105, .035, BRASS, { top: CREAM, seg: 11 }), -.03, .285, -.07, -1.25, .3, 0), at(plate([[-.012, -.02], [.012, -.02], [0, .078]], .01, P.red, { r: 0, back: false }), -.03, .307, -.07, -1.25, .3, .5),
        pipe([[.1, .17, -.13], [.17, .27, -.15], [.24, .22, -.1], [.27, .09, -.06]], .014, P.red, { seg: 4, len: 6 }), pipe([[-.2, .16, .12], [-.27, .21, .17], [-.29, .1, .2], [-.25, .03, .22]], .014, '#2f8f9d', { seg: 4, len: 6 }), at(plate(cog(.075, 7, .3), .03, BRASS, { r: 0 }), .17, .235, -.02, -PI / 2 + .1, 0, 0),
        str(.03, .012, .37, -.17, .252, -.02), str(.03, .23, .012, -.155, .128, .158), str(.45, .012, .03, -.03, .256, -.1), str(.03, .23, .012, -.19, .128, -.185)];
    },
    radio() {
      const R = '#cf2a20', b = block(.54, .3, .3, .025, .1, R, { r: .05 }), g = [b.g, at(bx(.44, .03, .2, '#6d1c15', { r: 0 }), 0, .015, 0)];
      g.push(b.on(dial(.108, .03, CREAM), -.12, .175), ...[-1, 0, 1].map(i => b.on(bx(i ? .12 : .16, .02, .012, '#5b2a22', { r: 0 }), -.12, .175 + i * .046, .016)), b.on(plate(rr(.2, .1, .022, 1), .024, BRASS, { r: 0, face: CREAM, back: false }), .125, .225, .004), b.on(bx(.014, .076, .01, R, { r: 0 }), .155, .225, .02), b.on(dial(.034, .05, BRASS, { seg: 8 }), .075, .105, .01), b.on(dial(.034, .05, BRASS, { seg: 8 }), .175, .105, .01));
      g.push(pipe([[-.17, .315, -.06], [-.16, .385, -.06], [0, .395, -.06], [.16, .385, -.06], [.17, .315, -.06]], .02, CREAM, { seg: 5, len: 8 }), rod([.2, .3, -.1], [.29, .5, -.13], .012, BRASS, 5), at(ball(.03, BRASS, { seg: 6, rows: 4 }), .294, .512, -.131)); return g;
    },
    lamp() {
      const Y = P.yellow, D2 = '#c98412', g = [turn([[.17, 0, D2], [.203, .014, Y], [.203, .05], [.15, .085], [.105, .102], [.1, .125, D2], [.12, .14, '#ff9b38*1.5'], [.152, .195], [.166, .25, '#ffd27a*1.6'], [.156, .32, '#fff0c4*1.45'], [.122, .372, D2], [.13, .395, Y], [.155, .41], [.145, .435], [.08, .48], [.075, .52], [.045, .55], [0, .552]], Y, { seg: 12 })];
      for (const a of [.6, 2.17, 3.74, 5.31]) { const s = sin(a), c = cos(a); g.push(pipe([[s * .13, .11, c * .13], [s * .192, .25, c * .192], [s * .135, .405, c * .135]], .0125, D2, { seg: 3, len: 4, caps: false })); }
      g.push(pipe([[-.165, .41, 0], [-.19, .54, 0], [0, .655, 0], [.19, .54, 0], [.165, .41, 0]], .015, '#7a4a2a', { seg: 4, len: 9, caps: false }), at(cy(.03, .03, .05, P.red, { seg: 6, r: 0, nb: true }), .135, .12, .03, 0, 0, -PI / 2)); return g;
    },
    camera() {
      const T = '#23878f', N = P.navy, b = block(.5, .33, .27, 0, .045, T, { r: .035 }), g = [b.g, at(bx(.51, .15, .285, N, { r: .02 }), 0, .125, .006), b.on(at(turn([[.15, 0, BRASS], [.15, .035], [.128, .05, '#33506f'], [.122, .13], [.112, .142, CREAM], [.092, .142, '#0f2230'], [.092, .118], [.06, .13, '#2f5a78'], [0, .138]], N, { seg: 14 }), 0, 0, 0, PI / 2, 0, 0), -.035, .165), b.on(spot(.022, .03, '#ffffff*1.2', { seg: 6, d: .006 }), -.075, .205, .135)];
      g.push(at(bx(.19, .085, .2, T, { r: .025, tx: .8, f: { py: '#3aa3a8' } }), -.035, .365, -.03), at(bx(.1, .05, .02, '#d6f0f2', { r: 0 }), -.035, .365, .072), at(cy(.036, .036, .045, P.red, { seg: 8, nb: true }), .16, .345, -.01), at(cy(.045, .045, .036, BRASS, { seg: 9, nb: true }), -.19, .342, -.03), b.on(plate(rr(.09, .06, .015, 1), .02, CREAM, { r: 0, back: false }), .175, .265, .004)); return g;
    },
    gram() {
      const C = '#f0745a', g = [at(bx(.5, .13, .44, C, { r: .03, f: { py: '#ff9a7e' } }), 0, .085, 0), at(bx(.52, .035, .46, CREAM, { r: .012 }), 0, .035, 0), at(cy(.175, .18, .022, '#22303b', { seg: 16, r: .006, nb: true }), -.045, .162, .03), at(cy(.066, .066, .008, P.yellow, { seg: 10, r: 0, nb: true }), -.045, .177, .03), at(cy(.012, .012, .03, CREAM, { seg: 5, r: 0, nb: true }), -.045, .19, .03)];
      const path = [[.2, .15, -.15], [.21, .3, -.17], [.15, .41, -.11], [.055, .465, .02]], H = '#fff0d2';
      g.push(pipe(path, [.03, .026, .032, .05, .09, .165, .178, .172, .12, .06, .02], H, { seg: 12, ts: [0, .25, .5, .68, .84, .98, 1, 1, .88, .76, .72], caps: false, paint: i => i < 1 ? BRASS : i < 5 ? H : i < 7 ? BRASS : i < 8 ? '#f58a70' : '#b8463a' }), pipe([[.17, .16, .13], [.19, .22, .12], [.06, .21, .06]], .013, BRASS, { seg: 4, len: 5 }), at(cy(.03, .034, .04, BRASS, { seg: 7, nb: true }), .17, .165, .13), pipe([[-.25, .09, .02], [-.3, .09, .02], [-.3, .16, .02]], .013, BRASS, { seg: 4, len: 4 }), at(ball(.026, P.navy, { seg: 6, rows: 4 }), -.3, .17, .02)); return g;
    },
    telly() {
      const T = '#7ccaa4', b = block(.52, .34, .31, .075, .06, T, { r: .065 }), W = '#7a4a2e', g = [b.g];
      g.push(b.on(plate(rr(.35, .255, .07, 3), .035, CREAM, { r: .012 }), -.055, .25, .004), b.on(plate(rr(.29, .195, .055, 3), .02, '#24465c', { r: .006, face: '#a9dcea*1.12', back: false }), -.055, .25, .02), b.on(plate([[-.1, -.06], [-.06, -.06], [.02, .07], [-.02, .07]], .006, '#eefaf8*1.15', { r: 0, back: false }), -.06, .25, .034), b.on(plate([[-.035, -.06], [-.018, -.06], [.062, .07], [.045, .07]], .006, '#eefaf8*1.15', { r: 0, back: false }), -.06, .25, .034));
      g.push(...[[.185, .325, BRASS], [.185, .245, P.red]].map(([x, y, c]) => b.on(dial(.034, .045, c, { seg: 8 }), x, y, .008)), ...[.175, .145].map(y => b.on(bx(.075, .014, .01, '#3d8c71', { r: 0 }), .185, y, .004)));
      for (const x of [-1, 1]) for (const z of [-1, 1]) g.push(rod([x * .2, 0, z * .12], [x * .165, .1, z * .09], .026, W, 5)); g.push(at(ball(.05, W, { seg: 8, rows: 4, sy: .6 }), 0, .42, -.08), ...[1, -1].flatMap(k => [rod([0, .43, -.08], [k * .17, .6, -.11], .012, W, 4), at(ball(.026, BRASS, { seg: 6, rows: 4 }), k * .172, .605, -.111)])); return g;
    },
    robot() {
      const S = '#5db4d8', L = '#a4dcee', g = [], b = block(.32, .24, .23, .07, .03, S, { r: .035 });
      g.push(b.g, ...[-1, 1].map(k => at(bx(.115, .075, .19, BRASS, { r: .025, tx: .85, tz: .8 }), k * .082, .038, .015)), b.on(dial(.068, .025, BRASS, { top: CREAM, seg: 10 }), 0, .2, .002), b.on(plate([[-.01, -.012], [.01, -.012], [0, .05]], .008, P.red, { r: 0, back: false }), 0, .2, .02));
      const arch = [[-.145, 0], [.145, 0], [.145, .1], [.115, .165], [.05, .195], [-.05, .195], [-.115, .165], [-.145, .1]];
      g.push(at(plate(arch, .21, L, { r: .02 }), 0, .318, -.01, -.1, 0, 0), at(plate(arch.map(([x, y]) => [x * .76, y * .7 + .022]), .02, CREAM, { r: .005, back: false }), 0, .318, .098, -.1, 0, 0), ...[-1, 1].map(k => at(spot(.026, .034, '#1b2a36', { seg: 7 }), k * .052, .412, .101, -.1, 0, 0)), at(stroke([[-.03, .008], [0, -.006], [.03, .008]], .007, '#1b2a36', 3), 0, .362, .108, -.1, 0, 0));
      g.push(...[-1, 1].flatMap(k => [pipe([[k * .15, .265, 0], [k * .22, .235, .02], [k * .225, .16, .09]], .027, S, { seg: 5, len: 3, caps: false }), at(ball(.044, BRASS, { seg: 6, rows: 4 }), k * .225, .145, .105)]), rod([0, .5, -.02], [0, .555, -.03], .015, BRASS, 4), at(ball(.036, P.red, { seg: 6, rows: 4 }), 0, .572, -.032));
      g.push(rod([0, .21, -.1], [0, .24, -.21], .018, BRASS, 5), ...[-1, 1].map(k => at(pipe(seq(7, i => { const a = i / 7 * TAU; return [cos(a) * .062, sin(a) * .05, 0]; }), .019, BRASS, { closed: true, len: 7, seg: 3 }), k * .066, .245, -.215, -.2, 0, 0))); return g;
    },
    bag() {
      const B = '#d8a869', g = [at(bx(.4, .36, .23, B, { r: .012, tx: 1.06, tz: 1.12, f: { py: '#8f6238', px: '#c99656', nx: '#c99656' } }), 0, .18, 0), at(bx(.436, .03, .27, '#e9c48b', { r: .006 }), 0, .345, 0), at(bx(.39, .012, .225, '#7f5530', { r: 0 }), 0, .358, 0)];
      g.push(at(plate(waves(.34, .05, .05, 3, 0, 4), .012, P.sea, { r: 0, back: false }), 0, .09, .122, -.02, 0, 0), at(dial(.05, .012, P.red, { r: 0, seg: 10 }), .06, .235, .125, -.02, 0, 0), at(plate([[-.15, 0], [.15, 0], [.11, .075], [.05, .03], [0, .095], [-.06, .035], [-.11, .08]], .05, '#aee3cb', { r: .01 }), 0, .35, -.02, .08, 0, 0));
      g.push(...[-1, 1].map(k => pipe([[-.1, .34, k * .115], [-.085, .46, k * .1], [.085, .46, k * .1], [.1, .34, k * .115]], .013, '#8a4b2d', { seg: 4, len: 7 }))); return g;
    },
    coin() {
      const mark = (lo, hi, wrap) => sheet([lo, hi].map(r => r.map(([x, v]) => [x, .059, -v])), '#94591f', { wrap }), arc = (n, r, y, a0, a1) => seq(n, i => { const a = lerp(a0, a1, i / (n - 1)); return [r * sin(a), y - r * cos(a)]; });
      return [turn([[.158, 0, '#b97f1f'], [.17, .014, BRASS], [.17, .05], [.156, .066, '#f3bf4d'], [.134, .066, '#c98a22'], [.126, .055, '#edb23c'], [0, .055]], BRASS, { seg: 16 }),
        mark([[-.013, -.085], [.013, -.085]], [[-.013, .05], [.013, .05]]), mark([[-.05, .008], [.05, .008]], [[-.05, .033], [.05, .033]]), mark(arc(7, .101, .006, -1.32, 1.32), arc(7, .073, .006, -1.32, 1.32)), mark(arc(9, .034, .07, 0, TAU).slice(0, 8), arc(9, .014, .07, 0, TAU).slice(0, 8), true)];
    },
  };
  const shelf = {}, icon3 = kind => K.merge((GOODS[kind] || GOODS.salvage)());
  M.item = kind => shelf[kind] || (shelf[kind] = icon3(kind));
  M.itemH = { salvage: .34, radio: .37, lamp: .56, camera: .41, gram: .44, telly: .46, robot: .56, bag: .42, coin: .07 };

  /* ---------------------------------------------------------------- 4. stations */
  // Self-lit parts of a bench in one draw call: lamp globe (kind 0), progress strip (1), pool of light on the mat (2).
  const GLOW_V = 'attribute vec3 color; attribute vec2 kind; varying vec3 vC; varying vec2 vK; void main(){ vC = color; vK = kind; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
  const GLOW_F = 'uniform float uP, uLit; varying vec3 vC; varying vec2 vK; void main(){ if (vK.x < .5) gl_FragColor = vec4(vC * (.62 + .6 * uLit), 1.); else if (vK.x < 1.5) { if (vK.y > uP) discard; gl_FragColor = vec4(vC * (.9 + .25 * smoothstep(uP - .06, uP, vK.y)), 1.); } else { float f = 1. - vK.y; gl_FragColor = vec4(vC * uLit * f * f * .34, 0.); }\n#include <encodings_fragment>\n}';
  const glowMesh = list => { // [[geometry, kind, fn(x, y, z) -> 0..1], ...]
    const kinds = []; for (const [g, k, f] of list) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) kinds.push(k, f ? f(p.getX(i), p.getY(i), p.getZ(i)) : 0); }
    const geo = K.merge(list.map(l => l[0])); geo.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(kinds), 2));
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uP: { value: 0 }, uLit: { value: .3 } }, vertexShader: GLOW_V, fragmentShader: GLOW_F, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.renderOrder = 2; return m;
  };
  const emblem = (kind, x, y, z, s, rx = 0) => at(at(icon3(kind), 0, 0, 0, rx, 0, 0, s), x, y, z);
  const board = (w, h, hue, x, y, z, rx) => [at(plate(rr(w, h, .1, 3), .07, hue.a, { r: .02 }), x, y, z, rx, 0, 0), at(plate(rr(w - .1, h - .1, .07, 3), .02, hue.b, { r: .004, back: false }), x, y + sin(-rx) * .04, z + .042, rx, 0, 0)];
  const planks = (w, d, h, y, n, tones, o = {}) => seq(n, i => at(bx(w, h, d / n - .012, tones[i % tones.length], { r: .016, ...o }), 0, y - h / 2, (i + .5) * d / n - d / 2)); // running along x, top at y
  const twist = (pts, r, o = {}) => pipe(pts, r, 0, { seg: 5, len: 16, paint: (i, j) => (i + j) % 5 < 2 ? '#c79a5e' : '#ecd2a0', ...o }); // laid rope
  const float = (r, a, b) => turn([[0, -r * 1.1], [r * .6, -r * .95, b], [r, -r * .3, a], [r, r * .3, b], [r * .72, r * .85, a], [r * .3, r * 1.15, INK], [r * .22, r * 1.45], [0, r * 1.45]], a, { seg: 12 });
  const lay = (cols, rows, dx, dz, x, z, y, h, s, n, wob = 0) => seq(n, i => { const k = i % (cols * rows), l = floor(i / (cols * rows)), c = k % cols, r = floor(k / cols), j = sin(i * 12.99 + x * 3) * wob; return { x: x + (c - (cols - 1) / 2) * dx, y: y + l * h, z: z + (r - (rows - 1) / 2) * dz, ry: j, s }; });
  const slots = (g, t) => { g.userData.slots = t; g.userData.slot = (w, i) => { const l = t[w] || t.stock || t.in; return l[min(i, l.length - 1)]; }; return g; };

  const BUILD = {
    bench(id, d) {
      const h = HUE[d.item], Y = .74, g = new THREE.Group(), a = [], T = [P.plank, '#d9a468', '#e7ba84'];
      for (const x of [-1, 1]) for (const z of [-1, 1]) a.push(at(bx(.15, .66, .15, P.plankDark, { tx: 1.15, tz: 1.15 }), x * 1.13, .33, z * .47));
      a.push(at(bx(2.24, .05, .86, P.plankMid, { r: 0 }), 0, .17, 0), at(bx(.62, .34, .5, '#c08a55', { r: .02, f: { pz: '#d49f68' } }), -.66, .37, .12), at(bx(.64, .05, .52, P.plankDark, { r: 0 }), -.66, .4, .12), at(cy(.17, .17, .3, h.a, { top: h.b, nb: true }), .55, .34, .14), at(cy(.13, .13, .22, P.navy, { top: BRASS, nb: true }), .9, .3, .2));
      a.push(at(bx(2.44, .2, .07, h.a, { r: .02 }), 0, .575, .55), ...[-1, 1].map(x => at(bx(.07, .2, 1.05, h.a, { r: .02 }), x * 1.2, .575, 0)), at(bx(.72, .13, .05, h.b, { r: .02 }), 0, .575, .585), at(ball(.034, BRASS, { seg: 8, rows: 4 }), 0, .575, .622), ...planks(2.6, 1.3, .09, Y, 3, T));
      // groove for the progress strip
      a.push(at(bx(2.3, .02, .1, h.b, { r: .008 }), 0, Y + .004, .575), at(bx(2.2, .012, .056, '#3a4a55', { r: 0 }), 0, Y + .012, .575));
      // trays: salvage in on the left, mended goods out on the right
      const tray = (x, rim, floorHex) => [at(bx(.92, .03, 1.02, floorHex, { r: .01 }), x, Y + .015, -.03), ...[-1, 1].flatMap(k => [at(bx(.92, .085, .045, rim, { r: .014 }), x, Y + .042, -.03 + k * .5), at(bx(.045, .085, 1.02, rim, { r: .014 }), x + k * .448, Y + .042, -.03)])];
      a.push(...tray(-.83, '#6d8794', '#8fa5ae'), ...tray(.83, h.a, h.b));
      // mat with the job on it
      a.push(at(bx(.66, .016, .62, '#263f5e', { r: .006 }), 0, Y + .008, .1), at(bx(.6, .008, .56, '#3a5878', { r: 0 }), 0, Y + .018, .1), at(bx(.22, .1, .17, h.a, { r: .02, f: { py: h.d } }), -.02, Y + .07, .1), at(cy(.034, .034, .06, '#d67a34', { seg: 7, r: .008, nb: true }), -.06, Y + .15, .1), at(bx(.06, .03, .05, '#7ccaa4', { r: 0 }), .04, Y + .134, .09));
      for (const [x, z, c] of [[-.24, .28, BRASS], [-.17, .32, STEEL], [.2, -.1, BRASS]]) a.push(at(cy(.024, .024, .02, c, { seg: 6, r: 0, nb: true }), x, Y + .03, z));
      // vice
      a.push(at(bx(.17, .05, .2, P.navy, { r: .012 }), -.22, Y + .03, -.22), at(bx(.17, .13, .055, '#3d5f8a', { r: .014 }), -.22, Y + .115, -.28), at(bx(.17, .13, .05, '#3d5f8a', { r: .014 }), -.22, Y + .115, -.17), rod([-.22, Y + .09, -.3], [-.22, Y + .09, -.03], .02, STEEL, 6), rod([-.3, Y + .09, -.045], [-.14, Y + .09, -.045], .013, P.red, 5));
      // coiled iron stand
      a.push(at(bx(.14, .03, .2, P.navy, { r: .01 }), .25, Y + .03, .24), at(turn([[.034, -.1, BRASS], ...seq(8, i => [(i % 2 ? .036 : .052) + i * .0025, -.09 + i * .026]), [.05, .115], [.04, .115, '#8a5c14'], [.03, .0]], BRASS, { seg: 8 }), .25, Y + .13, .23, .95, 0, 0));
      // lamp arm; the globe itself is in the glow mesh
      a.push(at(cy(.075, .095, .045, h.a, { seg: 12, nb: true }), .28, Y + .022, -.38), pipe([[.28, Y + .03, -.38], [.31, 1.16, -.44], [.25, 1.5, -.38], [.13, 1.6, -.24], [.09, 1.52, -.17]], .022, h.d, { seg: 6, len: 10 }), at(turn([[.03, -.02], [.118, -.035, h.d], [.125, -.02, h.a], [.105, .035], [.055, .07, h.d], [.04, .1], [0, .105]], h.a, { seg: 14 }), .09, 1.44, -.17, .22, 0, -.1));
      // peg-board and painted tools
      a.push(...[-1, 1].map(x => at(bx(.09, 1.2, .09, P.plankDark, { r: .02 }), x * 1.12, 1.32, -.6)), at(plate(rr(2.2, .98, .06, 2), .05, h.a, { r: .015, face: h.a }), 0, 1.36, -.6), at(plate(rr(2.08, .86, .04, 2), .02, '#f7e3b6', { r: .004, back: false }), 0, 1.36, -.572));
      const Z = -.55; a.push(rod([-.86, 1.05, Z], [-.86, 1.44, Z], .026, P.red, 6), at(bx(.24, .09, .075, STEEL, { r: .02 }), -.86, 1.49, Z), at(plate([[-.05, -.2], [.05, -.2], [.05, .1], [.1, .17], [.085, .25], [.03, .2], [-.03, .2], [-.085, .25], [-.1, .17], [-.05, .1]], .035, '#2f8f9d', { r: .01, back: false }), -.6, 1.27, Z, 0, 0, .1), at(plate([[-.15, -.055], [.24, -.02], [.24, .03], [-.15, .055]], .022, STEEL, { r: 0, back: false }), -.2, 1.32, Z, 0, 0, .06), at(plate(rr(.13, .17, .045, 2), .05, P.yellow, { r: .014, back: false }), -.38, 1.31, Z), rod([.2, 1.05, Z], [.2, 1.22, Z], .03, '#5f9a63', 6), rod([.2, 1.22, Z], [.2, 1.46, Z], .012, STEEL, 5), rod([.36, 1.12, Z], [.36, 1.27, Z], .03, h.d, 6), rod([.36, 1.27, Z], [.36, 1.46, Z], .012, STEEL, 5), at(cy(.034, .034, .06, BRASS, { seg: 8 }), .62, 1.36, Z - .005, PI / 2, 0, 0), at(plate(cog(.1, 7), .035, STEEL, { r: 0, back: false }), .9, 1.24, Z, 0, 0, .2));
      a.push(...board(1.0, .56, h, 0, 1.92, -.56, -.24), emblem(d.item, 0, d.item === 'lamp' || d.item === 'robot' ? 1.69 : 1.735, -.44, d.item === 'lamp' || d.item === 'robot' ? .7 : d.item === 'gram' || d.item === 'telly' ? .76 : .84, -.12));
      const still = K.mesh(a), gear = K.mesh([plate(cog(.17, 9), .045, BRASS, { r: .008, back: false }), at(dial(.05, .02, P.red, { seg: 8 }), 0, 0, .025)], { cast: false }); gear.position.set(.65, 1.38, -.53);
      const iron = K.mesh([rod([0, .15, 0], [0, .4, 0], .042, '#e2542f', 8), at(cy(.054, .054, .035, CREAM, { seg: 9 }), 0, .15, 0), rod([0, .03, 0], [0, .15, 0], .022, STEEL, 6), at(cy(.022, .004, .07, BRASS, { seg: 6, r: 0 }), 0, 0, 0)]);
      const bar = at(bx(2.2, .014, .056, '#ffd24a*1.05', { r: 0 }), 0, Y + .02, .575), light = glowMesh([[at(ball(.1, '#ffdf98', { seg: 14, rows: 8 }), .095, 1.36, -.15), 0], [bar, 1, x => (x + 1.1) / 2.2], [at(turn([[.42, 0], [0, 0]], '#ffb14a', { seg: 20 }), 0, Y + .026, .06), 2, (x, y, z) => hypot(x, z - .06) / .42]]);
      g.add(still, gear, iron, light); const U = light.material.uniforms, m = { b: 0, p: 0 }; U.uP.value = 0;
      // iron: from its stand to the job and back
      const rest = [.25, Y + .16, .2, .95, 0], work = [.06, Y + .17, .13, .45, -.62];
      g.userData.update = (t, dt, st) => {
        const k = 1 - exp(-min(dt, .1) * 8); m.b += ((st.busy ? 1 : 0) - m.b) * k; const q = st.progress || 0; m.p = q < m.p - .02 ? q : m.p + (q - m.p) * min(1, k * 2); const b = m.b, dip = abs(sin(t * 6.3)) * .055 * b;
        gear.rotation.z -= dt * 3.4 * b; U.uP.value = m.p; U.uLit.value = .25 + b * (.75 + .08 * sin(t * 13) * sin(t * 7.1));
        iron.position.set(lerp(rest[0], work[0] + sin(t * 1.7) * .05, b), lerp(rest[1], work[1], b) + dip + sin(b * PI) * .12, lerp(rest[2], work[2] + cos(t * 2.3) * .025, b)); iron.rotation.set(lerp(rest[3], work[3], b) + dip, 0, lerp(rest[4], work[4], b));
      };
      g.userData.update(0, 0, { busy: false, progress: 0 }); const sS = .8, sP = .78, H = M.itemH;
      return slots(g, { in: lay(2, 2, .43, .47, -.83, -.04, Y + .03, H.salvage * sS + .005, sS, d.capIn || 8, .1), out: lay(2, 2, .43, .47, .83, -.04, Y + .03, H[d.item] * sP + .01, sP, d.capOut || 8, .07) });
    },
    display(id, d) {
      const h = HUE[d.item], g = new THREE.Group(), a = [], W = 2.8, H = [.3, .57, .84], Z = [.5, 0, -.5], T = [P.plank, '#dca76c', '#e7ba84'];
      H.forEach((y, i) => { a.push(at(bx(W - .08, .06, .5, T[i], { r: .016 }), 0, y - .03, Z[i]), at(bx(W - .12, y - .05, .05, i ? h.d : h.a, { r: 0 }), 0, (y - .05) / 2, Z[i] + .2), at(bx(W - .08, .045, .035, i ? h.b : h.b, { r: .012 }), 0, y + .012, Z[i] + .235)); });
      a.push(at(bx(W - .1, .8, .05, P.plankMid, { r: .012 }), 0, .42, -.71));
      // stepped ends
      const end = [[-.75, 0], [.75, 0], [.75, .34], [.7, .39], [.28, .39], [.25, .42], [.25, .61], [.2, .66], [-.22, .66], [-.25, .69], [-.25, .9], [-.3, .95], [-.7, .95], [-.75, .9]];
      for (const x of [-1, 1]) a.push(at(plate(end, .07, h.a, { r: .018 }), x * (W / 2 - .035), 0, 0, 0, -PI / 2, 0));
      // striped cloth along the front with scalloped hem
      const n = 10, w = (W - .16) / n; for (let i = 0; i < n; i++) { const c = i % 2 ? h.b : h.a, x0 = -(W - .16) / 2 + i * w, r = (z, y, k = 1) => [-1, 0, 1].map(u => [x0 + w / 2 + u * w / 2 * k, y, z]); a.push(sheet([r(.775, .07, .3), r(.777, .085, .74), r(.779, .125, 1), r(.772, .27), r(.758, .312), r(.72, .32), r(.58, .312)], c)); }
      // High enough to read over the back row even with every shelf upgrade.
      for (const x of [-1.29, 1.29]) a.push(rod([x, .76, -.69], [x, 1.77, -.78], .042, P.plankDark, 7));
      g.userData.banner = nameBoard(d.item, h.a, 2.86, .66, 1.76, -.74);
      g.add(g.userData.banner);
      g.add(K.mesh(a)); const s = .9, X = .56, spots = [], add = (r, x) => spots.push({ x, y: H[r], z: Z[r] - .015, ry: sin(spots.length * 7.3) * .07, s });
      for (const [r, c] of [[0, 0], [0, -2], [0, 2], [1, 0], [1, -2], [1, 2], [2, -1], [2, 1], [2, -2], [2, 2], [0, -1], [0, 1], [1, -1], [1, 1]]) add(r, r === 2 ? (abs(c) === 1 ? sign(c) * .42 : sign(c) * 1.02) : c * X - 0);
      return slots(g, { stock: spots });
    },
    dock(id, d) {
      const o = d.x < (D.ZONES[d.zone].x0 + D.ZONES[d.zone].x1) / 2 ? -1 : 1, g = new THREE.Group(), a = [], wet = ['#8a6248', '#7a543d', '#94694c'];
      a.push(...seq(8, i => at(bx(1.4, .1, .412, wet[i % 3], { r: .018 }), 0, .06, (i + .5) * .425 - 1.7)));
      // Only the outer docks have a slipway. The ones on the walkways are cargo pallets.
      if (!d.local) {
        const L = 1.42, an = o * -.72, cx = o * (.66 + cos(.72) * L / 2), cyy = .05 - sin(.72) * L / 2;
        for (const z of [-.72, 0, .72]) a.push(at(dab(turnPlank(L, .08, .68, z ? '#7a543d' : '#8a6248'), '#54684a', (q, y, x) => o * x - .42 + .05 * sin(x * 9 + z * 5)), cx, cyy, z + .3, 0, 0, an));
        for (const z of [-1.1, 1.1]) a.push(at(bx(L, .1, .08, P.bark, { r: .02 }), cx, cyy + .05, z + .3, 0, 0, an));
      }
      // painted frame where the bundles are stacked
      const cxp = -o * .02, zp = .36; for (const k of [-1, 1]) a.push(at(bx(1.24, .05, .06, P.yellow, { r: .014 }), cxp, .13, zp + k * .9), at(bx(.06, .05, 1.86, P.yellow, { r: .014 }), cxp + k * .6, .13, zp));
      // toy crane at the north end: post, boom reaching over the water, winch
      const px = o * .12, pz = -1.28; a.push(at(bx(.5, .12, .46, P.plankDark, { r: .03 }), px, .16, pz), at(cy(.075, .095, 1.36, P.red, { seg: 9, nb: true }), px, .88, pz), at(cy(.1, .1, .07, CREAM, { seg: 9 }), px, 1.18, pz), at(cy(.11, .08, .07, P.yellow, { seg: 9 }), px, 1.57, pz), rod([px, 1.5, pz], [o * .98, 1.72, -.72], .055, P.yellow, 6), rod([px, 1.0, pz], [o * .62, 1.6, -.96], .036, P.plankDark, 5), at(ball(.075, P.red, { seg: 8, rows: 5 }), o * .98, 1.72, -.72), at(cy(.1, .1, .2, '#ecd2a0', { seg: 9 }), px, .66, pz + .16, 0, 0, PI / 2), at(cy(.13, .13, .025, P.plankDark, { seg: 9 }), px + .11, .66, pz + .16, 0, 0, PI / 2), at(cy(.13, .13, .025, P.plankDark, { seg: 9 }), px - .11, .66, pz + .16, 0, 0, PI / 2), rod([px + .12, .66, pz + .16], [px + .24, .66, pz + .16], .018, BRASS, 5), rod([px + .24, .66, pz + .16], [px + .24, .8, pz + .16], .018, BRASS, 5));
      // bollard, rope, buoys
      const bz = 1.5; a.push(at(cy(.095, .08, .42, P.navy, { seg: 10, nb: true, top: CREAM }), o * .52, .31, bz), ...[0, 1, 2].map(i => at(pipe(seq(10, k => { const q = k / 10 * TAU; return [cos(q) * .115, 0, sin(q) * .115]; }), .028, 0, { closed: true, len: 12, seg: 5, paint: (u, v) => (u + v) % 4 < 2 ? '#c79a5e' : '#ecd2a0' }), o * .52, .2 + i * .052, bz)), ...[0, 1].map(i => at(pipe(seq(10, k => { const q = k / 10 * TAU; return [cos(q) * (.19 - i * .05), 0, sin(q) * (.19 - i * .05)]; }), .034, 0, { closed: true, len: 14, seg: 5, paint: (u, v) => (u + v) % 4 < 2 ? '#c79a5e' : '#ecd2a0' }), o * .08, .14 + i * .05, bz)));
      a.push(at(float(.17, '#d8372a', CREAM), -o * .47, .29, 1.47, .2, 0, o * .28), at(float(.13, P.yellow, P.navy), px - o * .14, .92, pz + .17, .12, 0, o * .12), twist([[px, 1.21, pz + .1], [px - o * .1, 1.2, pz + .15], [px - o * .15, 1.1, pz + .17]], .018, { len: 5 }));
      for (const x of [-.35, .35]) a.push(rod([x, .1, 1.5], [x, .57, 1.5], .045, P.plankDark, 7));
      g.add(nameBoard('salvage', P.seaDeep, 1.83, .56, .6, 1.55));
      const still = K.mesh(a), swing = K.mesh([rod([0, 0, 0], [0, -.42, 0], .016, '#e2c48f', 4), ...netBag()]); swing.position.set(o * .98, 1.68, -.72); g.add(still, swing);
      const m = { v: 0, n: 0 }; g.userData.update = (t, dt, st) => { const s = st.stock || 0; if (s > m.n) m.v = 1; m.n = s; m.v *= exp(-min(dt, .1) * 1.6); swing.rotation.set(sin(t * 1.3 + o) * .06 + sin(t * 5) * .3 * m.v, t * .3 * o, cos(t * 1.1) * .06); swing.scale.y = 1 + .1 * m.v * sin(t * 9); };
      return slots(g, { stock: lay(2, 3, .555, .58, cxp, zp, .115, M.itemH.salvage + .005, .98, d.cap || 12, .3) });
    },
    till(id, d) {
      const alt = id !== 'tillA', C = alt ? '#2a8f95' : '#d2342a', C2 = alt ? '#1d6d74' : '#97251d', Y = .78, g = new THREE.Group(), a = [];
      a.push(at(bx(2.12, .1, .92, P.bark, { r: .02 }), 0, .05, 0), at(bx(2.06, .6, .84, '#d79f62', { r: .03, f: { px: '#c98f55', nx: '#c98f55' } }), 0, .38, 0), at(bx(2.24, .09, .52, P.plank, { r: .025 }), 0, Y - .045, -.262), at(bx(2.24, .09, .52, '#e7ba84', { r: .025 }), 0, Y - .045, .262));
      // painted front: evening sky, brass sun, two rows of waves
      a.push(at(plate(rr(1.92, .5, .06, 2), .03, '#f6c98a', { r: .008, back: false }), 0, .4, .425), at(cy(.17, .17, .02, '#f7bd3b', { seg: 16, r: .004, nb: true }), .42, .4, .446, PI / 2, 0, 0), at(plate(waves(1.92, .16, .075, 6, .25), .03, P.seaLight, { r: 0, back: false }), 0, .15, .45), at(plate(waves(1.92, .06, .08, 5, 0), .035, P.sea, { r: 0, back: false }), 0, .15, .468), at(plate(waves(1.92, .0, .06, 7, .4), .04, CREAM, { r: 0, back: false }), 0, .15, .482));
      for (const x of [-1, 1]) a.push(at(bx(.1, .66, .1, P.navy, { r: .025 }), x * 1.0, .37, .42));
      // the machine; its keys face the server on the north side
      const mx = -.3, prof = [[-.31, 0], [.27, 0], [.27, .43], [.2, .5], [.06, .5], [-.02, .44], [-.31, .14]];
      a.push(at(bx(.8, .15, .66, '#8a5a3c', { r: .025 }), mx, Y + .075, -.02), at(bx(.6, .08, .03, '#a8714b', { r: .012 }), mx, Y + .075, -.355), at(ball(.028, BRASS, { seg: 7, rows: 4 }), mx, Y + .075, -.38), at(plate(prof, .7, C, { r: .035 }), mx, Y + .15, -.02, 0, -PI / 2, 0));
      a.push(at(plate(rr(.5, .2, .05, 2), .03, CREAM, { r: .006, back: false }), mx, Y + .35, .262), at(plate(waves(.4, .035, .04, 4, 0, 4), .012, alt ? P.red : P.sea, { r: 0, back: false }), mx, Y + .285, .282), at(cy(.045, .045, .012, BRASS, { seg: 10, r: 0, nb: true }), mx + .08, Y + .385, .28, PI / 2, 0, 0));
      const ka = atan2(.3, .29); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const u = .2 + r * .3, z = lerp(-.31, -.02, u), y = lerp(.14, .44, u); a.push(at(cy(.052, .058, .05, r === 2 && c === 3 ? P.yellow : r === 0 && c === 0 ? P.yellow : CREAM, { seg: 8, r: 0, nb: true }), mx + (c - 1.5) * .15, Y + .15 + y + .02 * cos(ka), -.02 + z - .02 * sin(ka), -ka, 0, 0)); }
      a.push(at(plate([[-.23, 0], [.23, 0], [.23, .13], [.16, .24], [.06, .29], [-.06, .29], [-.16, .24], [-.23, .13]], .13, C2, { r: .025 }), mx, Y + .63, .1), at(at(icon3('coin'), 0, 0, 0, PI / 2, 0, 0, .62), mx, Y + .765, .15)); // coin roundel faces the queue
      a.push(at(cy(.075, .075, .2, WHITE, { seg: 10, r: .008 }), mx - .22, Y + .7, -.12, 0, 0, PI / 2), sheet([[0, .075], [.09, .06], [.15, 0], [.16, -.09], [.2, -.14]].map(([z, y]) => [-1, 1].map(k => [mx - .22 + k * .08, Y + .7 + y, -.12 - z])), WHITE), sheet([[0, .075], [.09, .06], [.15, 0], [.16, -.09], [.2, -.14]].map(([z, y]) => [1, -1].map(k => [mx - .22 + k * .08, Y + .7 + y - .002, -.12 - z])), WHITE));
      a.push(rod([mx + .34, Y + .4, .02], [mx + .47, Y + .4, .02], .026, BRASS, 6), rod([mx + .45, Y + .4, .02], [mx + .45, Y + .6, -.08], .022, BRASS, 6), at(ball(.048, alt ? P.red : P.navy, { seg: 8, rows: 5 }), mx + .45, Y + .62, -.09));
      // bell, tray and a stack of folded bags
      a.push(at(cy(.1, .115, .035, P.navy, { seg: 12, nb: true }), .52, Y + .018, .24), at(turn([[.1, 0, BRASS], [.098, .03], [.07, .075], [.02, .095], [.02, .115, CREAM], [0, .125]], BRASS, { seg: 12 }), .52, Y + .04, .24), at(bx(.46, .025, .5, '#4fb5b0', { r: .01 }), .82, Y + .012, -.1), ...[0, 1, 2, 3].map(i => at(bx(.3, .032, .36, i % 2 ? '#e9c48b' : '#d8a869', { r: .006 }), .82 + sin(i * 4) * .015, Y + .042 + i * .034, -.1, 0, sin(i * 7) * .08, 0)));
      const still = K.mesh(a); g.add(still);
      // brass cash tube: up from the counter, over and away north, ending in a cowl like a ship's ventilator
      const tx = -.9, R = .082, tube = K.mesh([at(cy(.14, .16, .05, '#b97f1f', { seg: 12, nb: true }), tx, Y + .025, -.1), pipe([[tx, Y, -.1], [tx, 1.26, -.1], [tx, 1.53, -.16], [tx, 1.69, -.45], [tx, 1.7, -.92]], [R, R, R, R, R, R, R, R, R, R, R * 1.05, R * 1.5, R * 2.1, R * 2.15, R * 1.9, R * .9], BRASS, { seg: 12, caps: false, ts: [0, .12, .13, .16, .3, .42, .52, .62, .7, .76, .84, .92, .985, 1, .97, .86], paint: i => i > 12 ? '#7a3f22' : i === 2 ? '#fff0c4' : BRASS }), at(cy(.102, .102, .045, '#b97f1f', { seg: 12 }), tx, .95, -.1), at(cy(.102, .102, .045, '#b97f1f', { seg: 12 }), tx, 1.35, -.103), at(cy(.09, .09, .36, '#cfeef0', { seg: 12, r: .01 }), tx, 1.155, -.1), at(cy(.094, .094, .12, P.red, { seg: 12, r: .02 }), tx, 1.12, -.1), at(cy(.096, .096, .03, BRASS, { seg: 12, r: .006 }), tx, 1.12, -.1)]);
      tube.visible = false; g.add(tube); g.userData.setTube = on => { tube.visible = !!on; }; const s = slots(g, { stock: [{ x: .82, y: Y + .19, z: -.1, ry: 0, s: .8 }] }); return s;
    },
    bin() {
      const g = new THREE.Group(), a = [turn([[.3, 0, P.bark], [.32, .01], [.355, .13, '#4e5f69'], [.372, .13], [.385, .2], [.365, .2, P.plankDark], [.4, .4], [.365, .6, '#4e5f69'], [.385, .6], [.372, .67], [.355, .67, P.plankDark], [.33, .76], [.36, .762, CREAM], [.372, .78], [.36, .81], [0, .815]], P.bark, { seg: 18, paint: (i, j) => i < 2 ? P.bark : i === 5 || i === 6 || i === 10 ? (j % 3 === 0 ? '#7f5238' : j % 3 === 1 ? P.plankDark : '#a26b46') : i < 5 || i < 10 ? '#4e5f69' : CREAM })];
      a.push(at(plate(rr(.46, .12, .055, 3), .02, '#1b2a36', { r: 0, back: false }), 0, .818, .15, -PI / 2, 0, 0), at(plate(ARROW(.3), .02, '#d8372a', { r: .004, back: false }), 0, .82, -.24, -PI / 2, 0, 0)); // on the lid, pointing at the slot
      const q = plate(ARROW(.34).map(([x, y]) => [x, -y]).reverse(), .024, P.yellow, { r: .006, back: false }), v = q.attributes.position, m = q.attributes.normal; // painted board bent round the staves, pointing up and in
      for (let i = 0; i < v.count; i++) { const t = v.getX(i) / .4, R = .405 + v.getZ(i), S = sin(t), C = cos(t), nx = m.getX(i), nz = m.getZ(i); v.setXYZ(i, S * R, v.getY(i) + .235, C * R); m.setXYZ(i, nx * C + nz * S, m.getY(i), nz * C - nx * S); } a.push(q); g.add(K.mesh(a)); return slots(g, { stock: [{ x: 0, y: .82, z: 0, ry: 0, s: .6 }] });
    },
  };
  const sign = v => v < 0 ? -1 : 1;
  function ARROW(h) { return [[0, -h], [h * .62, -h * .38], [h * .26, -h * .38], [h * .26, 0], [-h * .26, 0], [-h * .26, -h * .38], [-h * .62, -h * .38]]; } // tip points down, tail at 0
  const turnPlank = (l, h, d, hex) => { const g = [], n = 7; const rows = [[-d / 2, -h / 2], [-d / 2 + .01, h / 2], [d / 2 - .01, h / 2], [d / 2, -h / 2]].map(([z, y]) => seq(n + 1, i => [(i / n - .5) * l, y, z])); return sheet(rows.reverse(), hex); };
  const netBag = () => { const g = [at(ball(.17, '#8f948a', { seg: 8, rows: 6 }), 0, -.62, 0), at(bx(.16, .12, .16, P.red, { r: .02 }), .07, -.55, .07, .4, .5, .2), at(cy(.07, .07, .05, BRASS, { seg: 8, top: CREAM }), -.09, -.53, .06, .6, 0, .5), at(bx(.12, .1, .12, '#2f8f9d', { r: .02 }), -.03, -.54, -.1, .3, .2, .5)]; for (let i = 0; i < 4; i++) { const a = i * PI / 4; g.push(pipe(seq(9, k => { const q = k / 8 * PI - PI / 2, r = .185 * cos(q) * (q > 0 ? 1 - q * .35 : 1), y = -.62 + (q > 0 ? .22 : .185) * sin(q); return [cos(a) * r, y, sin(a) * r]; }).concat(seq(7, k => { const q = PI / 2 - (k + 1) / 8 * PI, r = .185 * cos(q) * (q > 0 ? 1 - q * .35 : 1), y = -.62 + (q > 0 ? .22 : .185) * sin(q); return [-cos(a) * r, y, -sin(a) * r]; })), .012, '#ecd2a0', { closed: true, seg: 3, len: 14 })); } return g; };

  M.station = id => { const d = D.STATIONS[id], g = BUILD[d.type](id, d); g.name = id; g.userData.id = id; return g; };

  /* ---------------------------------------------------------------- 5. painted signs: pads, bubbles, pointer, bottle */
  const FONT = px => `800 ${px}px Figtree, "Arial Rounded MT Bold", Arial, sans-serif`, pics = {};
  // icon(name, again): the rasterised icon, or null until it is ready (then `again` runs once)
  const icon = (name, again) => {
    let e = pics[name]; if (!e) {
      let svg = ''; try { svg = SS.icons && SS.icons.svg ? SS.icons.svg(name) || '' : ''; } catch { svg = ''; } if (!svg || typeof Image === 'undefined') return null;
      e = pics[name] = { img: new Image(), ok: false, wait: [] }; if (!/<svg[^>]*\swidth=/.test(svg)) svg = svg.replace('<svg', '<svg width="192" height="192"'); if (!/xmlns=/.test(svg)) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      e.img.onload = () => { e.ok = true; for (const f of e.wait.splice(0)) f(); }; e.img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    if (!e.ok && again) e.wait.push(again); return e.ok ? e.img : null;
  };
  const drawIcon = (c, name, x, y, s, again) => { const i = icon(name, again); if (i) c.drawImage(i, x - s / 2, y - s / 2, s, s); else { c.fillStyle = name === 'coin' ? BRASS : P.seaLight; c.beginPath(); c.arc(x, y, s * .4, 0, TAU); c.fill(); c.fillStyle = CREAM; c.beginPath(); c.arc(x, y, s * .2, 0, TAU); c.fill(); } };
  const box = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  const canvasTex = n => { const cv = document.createElement('canvas'); cv.width = cv.height = n; const x = new THREE.CanvasTexture(cv); x.encoding = THREE.sRGBEncoding; x.anisotropy = 4; return x; };
  const redraws = new Set(); let fontsAsked = false, fontsIn = false;
  const onFonts = f => { if (fontsIn) return; redraws.add(f); if (!fontsAsked && document.fonts) { fontsAsked = true; Promise.all([document.fonts.load(FONT(64), '0123456789KM,.').catch(() => 0), document.fonts.ready]).then(() => { fontsIn = true; for (const g of redraws) g(); redraws.clear(); }).catch(() => 0); } };
  const clock = () => (globalThis.performance ? performance.now() : Date.now()) / 1000;

  M.pad = () => {
    const N = 320, S = D.PAD || 1.7, g = new THREE.Group(), tex = canvasTex(N), c = tex.image.getContext('2d');
    const sheetM = new THREE.Mesh(new THREE.PlaneGeometry(S, S).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .95, emissive: new THREE.Color(1, 1, 1), emissiveMap: tex, emissiveIntensity: .2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); sheetM.position.y = .02; sheetM.receiveShadow = true; sheetM.renderOrder = 1; g.add(sheetM);
    const now = { icon: '', left: '', fill: -1, ok: null }; let last = 0, seen = false;
    const draw = () => {
      const m = 12, w = N - 2 * m, ok = now.ok; c.clearRect(0, 0, N, N);
      box(c, m, m, w, w, 52); c.fillStyle = 'rgba(34,55,90,.62)'; c.fill();
      if (now.fill > 0) { c.save(); box(c, m, m, w, w, 52); c.clip(); const y = m + w * (1 - now.fill), k = 9; c.fillStyle = '#f5b935'; c.beginPath(); c.moveTo(m, N); c.lineTo(m, y); for (let i = 0; i <= 24; i++) c.lineTo(m + w * i / 24, y - (now.fill < 1 ? abs(sin(i / 24 * PI * 4)) * k : 0)); c.lineTo(N - m, N); c.closePath(); c.fill(); c.restore(); }
      box(c, m + 9, m + 9, w - 18, w - 18, 44); c.lineWidth = 11; c.lineCap = 'round'; c.setLineDash([30, 23]); c.lineDashOffset = 12; c.strokeStyle = ok ? '#fff4de' : 'rgba(255,244,222,.62)'; c.stroke(); c.setLineDash([]);
      c.globalAlpha = ok ? 1 : .92; drawIcon(c, now.icon, N / 2, 118, 142, draw); c.globalAlpha = 1;
      // price on a dark lozenge so it stays readable over any fill
      let px = 74; c.font = FONT(px); let tw = c.measureText(now.left).width; const room = w - 66 - 66; if (tw > room) { px = floor(px * room / tw); c.font = FONT(px); tw = c.measureText(now.left).width; } const cw = 58, full = tw + cw + 8, x0 = N / 2 - full / 2, y0 = 240;
      box(c, x0 - 18, y0 - 41, full + 36, 82, 41); c.fillStyle = ok ? '#22375a' : '#46587a'; c.fill(); drawIcon(c, 'coin', x0 + cw / 2 - 2, y0, 62, draw); c.fillStyle = ok ? '#fffdf7' : '#f0d9b4'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(now.left, x0 + cw + 6, y0 + 4); tex.needsUpdate = true;
    };
    g.userData.set = o => {
      const cost = max(o.cost || 0, 1), left = SS.fmt(max(0, Math.ceil(cost - (o.paid || 0)))), fill = clamp((o.paid || 0) / cost, 0, 1), ok = !!o.affordable, t = clock(); g.userData.ok = ok;
      if (o.icon === now.icon && ok === now.ok && left === now.left && abs(fill - now.fill) < .002) return; if (seen && o.icon === now.icon && ok === now.ok && fill > 0 && fill < 1 && t - last < .05) return; // at most 20 redraws a second while coins pour in
      now.icon = o.icon || 'coin'; now.left = left; now.fill = fill; now.ok = ok; last = t; seen = true; draw(); onFonts(draw);
    };
    // breathes by itself when it can be afforded
    const plain = THREE.Object3D.prototype.updateMatrixWorld; sheetM.updateMatrixWorld = function (f) { const q = g.userData.ok ? .5 + .5 * sin(clock() * 4.2) : 0; this.scale.set(1 + q * .045, 1, 1 + q * .045); this.material.emissiveIntensity = .18 + q * .22; plain.call(this, f); };
    g.userData.dispose = () => { redraws.delete(draw); tex.dispose(); sheetM.material.dispose(); sheetM.geometry.dispose(); }; return g;
  };

  // what a waiting bird wants: 'radio', or 'radio*3' when it is after three of them
  const talk = {};
  M.bubble = name => {
    if (!talk[name]) {
      const [pic, count] = name.split('*'), N = 192, tex = talk[name] = canvasTex(N), c = tex.image.getContext('2d'), draw = () => {
        c.clearRect(0, 0, N, N); c.save(); c.shadowColor = 'rgba(60,35,20,.4)'; c.shadowBlur = 9; c.shadowOffsetY = 4; c.fillStyle = '#ecdfc6'; c.beginPath(); c.moveTo(66, 130); c.quadraticCurveTo(80, 164, 66, 182); c.quadraticCurveTo(108, 176, 128, 130); c.closePath(); c.fill(); c.beginPath(); c.ellipse(96, 84, 79, 71, 0, 0, TAU); c.fill(); c.restore();
        c.fillStyle = WHITE; c.beginPath(); c.ellipse(96, 78, count ? 91 : 77, 67, 0, 0, TAU); c.fill(); drawIcon(c, pic, count ? 65 : 96, 78, count ? 88 : 108, draw);
        if (count) { c.font = FONT(56); c.fillStyle = '#16323d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('\u00d7' + count, 133, 82); } tex.needsUpdate = true;
      }; draw(); if (count) onFonts(draw);
    }
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: talk[name], transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); m.scale.set(.92, .92, 1); m.renderOrder = 60; return m;
  };

  // How a customer feels: the same round faces as on the menus ('glad', 'fine', 'fed', 'cross'), with a white rim that reads over planks, sea and night.
  const moods = {};
  M.mood = name => {
    if (!moods[name]) {
      const N = 128, tex = moods[name] = canvasTex(N), c = tex.image.getContext('2d'), draw = () => {
        c.clearRect(0, 0, N, N); c.save(); c.shadowColor = 'rgba(50,28,16,.5)'; c.shadowBlur = 7; c.shadowOffsetY = 3; c.fillStyle = '#fffdf7'; c.beginPath(); c.arc(64, 58, 53, 0, TAU); c.closePath(); c.moveTo(117, 65); c.arc(64, 65, 53, 0, TAU); c.fill(); c.restore(); drawIcon(c, name, 64, 61.5, 111, draw); tex.needsUpdate = true;
      }; draw();
    }
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: moods[name], transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); m.scale.set(.68, .68, 1); m.renderOrder = 61; return m;
  };

  // The clock over a worker's head: a ring that runs down, minutes in the middle, and seconds in red for the last one.
  M.dial = () => {
    const N = 96, tex = canvasTex(N), c = tex.image.getContext('2d'), m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); let was = '', now = null; m.scale.set(.66, .66, 1); m.renderOrder = 59;
    const draw = () => { const { late, k, s } = now; c.clearRect(0, 0, N, N); c.fillStyle = 'rgba(40,24,20,.32)'; c.beginPath(); c.arc(48, 51, 43, 0, TAU); c.fill(); c.fillStyle = late ? '#dc4430' : WHITE; c.beginPath(); c.arc(48, 47, 43, 0, TAU); c.fill();
      c.lineWidth = 10; c.lineCap = 'round'; c.strokeStyle = late ? 'rgba(255,253,247,.35)' : '#dccdaf'; c.beginPath(); c.arc(48, 47, 34, 0, TAU); c.stroke(); if (k > .01) { c.strokeStyle = late ? '#fffdf7' : '#17808c'; c.beginPath(); c.arc(48, 47, 34, -PI / 2, -PI / 2 + TAU * k); c.stroke(); }
      c.fillStyle = late ? '#fffdf7' : '#16323d'; c.font = FONT(s > 9 ? 36 : 44); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(s), 48, 50); tex.needsUpdate = true; };
    m.userData.set = (left, full) => { const late = left <= 60, s = late ? Math.ceil(left) : Math.ceil(left / 60), k = clamp(left / (late ? 60 : full), 0, 1), key = s + '|' + late + '|' + Math.round(k * 48); if (key === was) return; was = key; now = { late, k, s }; draw(); onFonts(draw); };
    m.userData.dispose = () => { redraws.delete(draw); tex.dispose(); m.material.dispose(); }; return m;
  };

  // The shop's signs: painted boards that say what the shop is for. The lettering waits for its fonts and is painted again when they arrive.
  const SLAB = px => `400 ${px}px "Alfa Slab One", "Rockwell Extra Bold", Rockwell, "Roboto Slab", Georgia, serif`;
  const painted = (w, h, res, art) => { const cv = document.createElement('canvas'); cv.width = w * res; cv.height = h * res; const tex = new THREE.CanvasTexture(cv), c = cv.getContext('2d'); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8; const draw = () => { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.scale(res, res); art(c, draw); tex.needsUpdate = true; }; draw(); onFonts(draw); if (document.fonts) document.fonts.load(SLAB(64), 'SALT & SOLDER').then(draw, () => 0); return tex; };
  const face = (tex, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .85, emissive: new THREE.Color(1, 1, 1), emissiveMap: tex, emissiveIntensity: .1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; return m; };
  const fit = (c, font, text, px, room) => { c.font = font(px); const w = c.measureText(text).width; if (w > room) c.font = font(px * room / w); };
  // Tilt the board toward the player. Keep the name and the order icon legible after dark.
  function nameBoard(item, trim, w, h, y, z) {
    const label = D.ITEMS[item].name;
    const tex = painted(w, h, 160, (c, again) => {
      c.fillStyle = trim; c.fillRect(0, 0, w, h);
      box(c, .055, .055, w - .11, h - .11, .105); c.fillStyle = WHITE; c.fill();
      const iconSize = h - .16, left = iconSize + .14;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      fit(c, FONT, label, h * .65, w - left - .12);
      const margin = (w - left - .12 - c.measureText(label).width) / 2;
      drawIcon(c, item, h / 2 + .014 + margin, h / 2, iconSize, again);
      c.fillStyle = P.ink; c.fillText(label, (left + w - .12) / 2, h * .525);
    });
    // Only the front takes the lettering. The bevel and back sample the darker trim.
    const geo = plate(rr(w, h, .14, 4), .11, '#bda696', { r: .026, face: '#ffffff' });
    const p = geo.attributes.position, uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) if (geo.attributes.normal.getZ(i) === 1) uv.setXY(i, .5 + p.getX(i) / w, .5 + p.getY(i) / h);
    geo.setAttribute('uv', uv);
    const pane = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
    pane.name = label; pane.rotation.x = -.77; pane.position.set(0, y, z); return pane;
  }
  const hang = (a, x, H) => a.push(rod([x, H / 2 - .1, -.1], [x, H / 2 + .5, -.32], .08, CREAM, 7), rod([x, -H / 2 + .25, -.12], [x, -H / 2 + .1, -1.2], .09, P.bark, 7));
  M.sign = {
    // who we are and what we do: over the boathouse roof, and once more on the water side of the pier
    name(pier) {
      const W = 7.6, H = 2.1, g = new THREE.Group(), a = [at(plate(rr(W + .22, H + .22, .3, 4), .2, P.plank, { r: .03 }), 0, 0, -.13), at(plate(rr(W + .06, H + .06, .26, 4), .1, '#0d5566', { r: .02 }), 0, 0, -.03)];
      for (const x of [-2.9, 2.9]) pier ? hang(a, x, H) : a.push(rod([x, -1.5, -.2], [x, .2, -.26], .09, CREAM, 8), rod([x, -.4, -.3], [x, -1.35, -1.25], .06, P.plankDark, 6)); for (const x of [-1, 1]) for (const y of [-1, 1]) a.push(at(ball(.07, BRASS, { seg: 7, rows: 4 }), x * (W / 2 - .2), y * (H / 2 - .2), .03));
      const tex = painted(W, H, 150, (c, again) => {
        c.lineWidth = .045; c.strokeStyle = '#4fb5b0'; box(c, .1, .1, W - .2, H - .2, .2); c.stroke(); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        fit(c, SLAB, 'SALT & SOLDER', .98, W - .8); c.fillStyle = '#dc4430'; c.fillText('SALT & SOLDER', W / 2 + .045, 1.165); c.fillStyle = '#fffdf7'; c.fillText('SALT & SOLDER', W / 2, 1.12);
        box(c, .38, 1.36, W - .76, .5, .12); c.fillStyle = '#f5b935'; c.fill(); fit(c, FONT, 'GADGETS MENDED & SOLD', .4, W - 2.1); c.fillStyle = '#22375a'; c.textBaseline = 'middle'; c.fillText('GADGETS MENDED & SOLD', W / 2, 1.63);
        drawIcon(c, 'radio', .72, 1.6, .56, again); drawIcon(c, 'lamp', W - .72, 1.6, .56, again);
      });
      const f = face(tex, W, H); f.position.z = .025; g.add(K.mesh(a), f); g.userData.lit = f.material; return g;
    },
    // on the water side of each deck, leaning towards you: what is sold up there
    deck(goods, title, hue) {
      const W = 6.6, H = 1.62, g = new THREE.Group(), a = [at(plate(rr(W + .16, H + .16, .2, 3), .14, P.plank, { r: .025 }), 0, 0, -.09), at(plate(rr(W, H, .16, 3), .07, hue, { r: .015 }), 0, 0, -.02)];
      for (const x of [-2.5, 2.5]) hang(a, x, H);
      const tex = painted(W, H, 150, (c, again) => {
        box(c, .13, .13, W - .26, H - .26, .12); c.fillStyle = '#fffaf0'; c.fill(); c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, SLAB, title, .74, W - 2.75); c.fillStyle = '#22375a'; c.fillText(title, W / 2, .63);
        fit(c, FONT, 'MENDED & SOLD HERE', .29, W - 2.8); c.fillStyle = '#b8321f'; c.fillText('MENDED & SOLD HERE', W / 2, 1.18); drawIcon(c, goods[0], .82, H / 2, 1.02, again); drawIcon(c, goods[1], W - .82, H / 2, 1.02, again);
      });
      const f = face(tex, W, H); f.position.z = .018; g.add(K.mesh(a), f); g.userData.lit = f.material; return g;
    },
  };

  // Origin at the tip, so place it at the height the point should hang. Thick enough to spin.
  M.arrow = () => { const w = [[0, 0], [.4, .42], [.17, .42], [.17, .86], [-.17, .86], [-.17, .42], [-.4, .42]], g = new THREE.Group(); g.add(K.mesh([at(plate(w, .24, P.red, { r: .05 }), 0, 0, 0), at(plate(w.map(([x, y]) => [x * .52, y * .6 + .17]), .27, '#ff8a68', { r: .02 }), 0, 0, 0), at(bx(.38, .09, .29, CREAM, { r: .025 }), 0, .8, 0)])); return g; };

  M.bottle = () => {
    const g = new THREE.Group(), tilt = new THREE.Group(), ringPts = seq(12, i => { const a = i / 12 * TAU; return [cos(a) * .3, .06, sin(a) * .3]; });
    const solid = K.mesh([at(cy(.055, .048, .13, '#c98a52', { seg: 9, r: .012 }), 0, .66, 0), at(cy(.075, .075, .03, '#1f6b4a', { seg: 12, r: .012 }), 0, .585, 0), at(cy(.07, .07, .27, CREAM, { seg: 10, r: .01, top: '#e6cfa0' }), .02, .23, 0, .1, 0, -.16), at(cy(.076, .076, .035, P.red, { seg: 10, r: .006 }), .022, .235, 0, .1, 0, -.16)]);
    const glass = new THREE.Mesh(turn([[0, .0], [.13, .0], [.165, .03], [.168, .3], [.15, .38], [.075, .47], [.062, .52], [.062, .6]], '#3fbf86', { seg: 18 }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, transparent: true, opacity: .55, depthWrite: false })); glass.castShadow = true; glass.renderOrder = 3;
    tilt.add(solid, glass); tilt.position.y = .06; tilt.rotation.set(.12, 0, -.42); const rope = K.mesh(pipe(ringPts, .06, 0, { closed: true, len: 26, seg: 6, paint: (i, j) => (i + j) % 6 < 3 ? '#c79a5e' : '#ecd2a0' })); g.add(tilt, rope); return g;
  };
})();
