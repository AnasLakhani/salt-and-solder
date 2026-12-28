// How much memory do bird outfits take if every one of them has been seen? And is Pim's wardrobe sound: all 144 looks, 9 outfits x 4 boots x 4 packs?
export default async ({ evaluate, wait, log }) => {
  await wait(900);
  log('looks', JSON.stringify(await evaluate(`(() => {
    const M = SS.models, D = SS.data; let n = 0, bytes = 0, most = 0, verts = 0, faces = 0; const t0 = performance.now(); let worst = 0;
    for (const species of D.SPECIES.filter(s => s !== 'puffin')) for (const acc of D.ACCS) for (let tint = 0; tint < (acc === 'none' ? 1 : 5); tint++) {
      const t = performance.now(), g = M.bird({ species, acc, tint }); worst = Math.max(worst, performance.now() - t); const f = g.userData.a.face; let b = 0;
      for (const k of ['position', 'normal', 'color']) b += f[0].attributes[k].array.byteLength; for (const q of f) b += q.index.array.byteLength; n++; bytes += b; most = Math.max(most, b); verts += f[0].attributes.position.count; faces = f.length;
    }
    return { outfits: n, totalMB: +(bytes / 1e6).toFixed(1), averageKB: Math.round(bytes / n / 1e3), biggestKB: Math.round(most / 1e3), averageVerts: Math.round(verts / n), facesEach: faces, msEach: +((performance.now() - t0) / n).toFixed(2), msWorst: +worst.toFixed(1) };
  })()`)));
  const r = await evaluate(`(() => {
    const M = SS.models, D = SS.data, pim = o => M.bird({ species: 'puffin', role: 'player', ...o }), parts = g => { const l = []; g.traverse(o => { if (o.isMesh) l.push(o.geometry); }); return l; }, tris = g => parts(g).reduce((n, q) => n + q.index.count / 3, 0);
    const plain = pim({}), base = tris(plain), out = { base, same: plain.userData.a.look === pim({ outfit: 'mender', boots: 0, pack: 0 }).userData.a.look && plain.userData.height === 1.17, looks: 0, threw: [], broken: [], blind: [], ms: [], rows: [], most: 0, flat: [] }, paint = {}, ray = new THREE.Raycaster(), at = new THREE.Vector3(), way = new THREE.Vector3();
    // share of each colour in what one sees of a look, to tell two outfits apart
    const colours = q => { const p = q.attributes.position, c = q.attributes.color, ix = q.index.array, h = {}, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); let all = 0; for (let i = 0; i < ix.length; i += 3) { A.fromBufferAttribute(p, ix[i]); B.fromBufferAttribute(p, ix[i + 1]).sub(A); C.fromBufferAttribute(p, ix[i + 2]).sub(A); const a = B.cross(C).length(), k = [c.getX(ix[i]), c.getY(ix[i]), c.getZ(ix[i])].map(v => Math.round(Math.sqrt(Math.min(v, 1)) * 5)).join(''); h[k] = (h[k] || 0) + a; all += a; } for (const k in h) h[k] /= all; return h; };
    for (const { id } of D.OUTFITS) { let ms = 0, most = 0, least = 1e9; for (let pack = 0; pack < 4; pack++) { let deep = 0; for (let boots = 0; boots < 4; boots++) { const name = id + ' ' + boots + ' ' + pack; let g; const t = performance.now();
      try { g = pim({ outfit: id, boots, pack }); const d = performance.now() - t; out.ms.push(d); ms = Math.max(ms, d); for (const o of [{ speed: 1 }, { speed: 0, carrying: true }, { speed: 0, mood: 'happy' }, { speed: 0, mood: 'cross' }]) for (let i = 0; i < 6; i++) M.animate(g, { t: i, dt: .05, ...o }); M.animate(g, { t: 0, dt: 0, speed: 0 }); } catch (e) { out.threw.push(name + ': ' + e.message); continue; }
      const a = g.userData.a, n = tris(g) - a.body.geometry.index.count / 3 + Math.max(...a.face.map(q => q.index.count)) / 3; out.looks++; most = Math.max(most, n); least = Math.min(least, n); if (a.face.length !== 5) out.broken.push(name + ' has ' + a.face.length + ' faces');
      for (const q of new Set([...parts(g), ...a.face])) for (const k of ['position', 'normal', 'color']) { let bad = 0; for (const v of q.attributes[k].array) if (!(Math.abs(v) < 9)) bad++; if (bad) out.broken.push(name + ' ' + k + ' ' + bad); }
      if (!boots) { a.body.geometry = a.face[0]; g.rotation.set(0, 0, 0); a.rig.position.set(0, 0, 0); a.rig.rotation.set(0, 0, 0); a.rig.scale.set(1, 1, 1); g.updateMatrixWorld(true); const { b, E } = a.S; // both eyes from the game's camera, 50 degrees up, a little left and right of the front
        for (const s of a.S.oneEye ? [1] : [1, -1]) for (const yaw of [0, .44 * s]) { let seen = 0; for (const [dx, dy] of [[0, 0], [.6, 0], [-.6, 0], [0, .7], [0, -.7]]) { const w = s * E.a + dx * E.rx / b.r(E.y), y = E.y + dy * E.ry, R = b.r(y) + .012; at.set(Math.sin(w) * R, y, Math.cos(w) * R); way.set(Math.sin(yaw) * .643, .766, Math.cos(yaw) * .643); ray.set(way.clone().multiplyScalar(6).add(at), way.clone().negate()); const hit = ray.intersectObject(a.rig, true)[0]; if (hit && hit.point.distanceTo(at) < .06) seen++; } if (seen < 3) out.blind.push(name + ' eye ' + s + ' ' + seen + '/5'); }
        const box = new THREE.Box3().setFromBufferAttribute(a.face[0].attributes.position); if (box.min.z > deep) out.flat.push(name); deep = box.min.z; if (!pack) paint[id] = colours(a.face[0]); if (pack && box.min.z > -.55) out.flat.push(name + ' is not on the back'); }
      M.release(g); } }
      out.rows.push({ id, least, most, ms: +ms.toFixed(1) }); out.most = Math.max(out.most, most); }
    let close = 0, pair = ''; const ids = Object.keys(paint); ids.forEach((x, i) => ids.slice(i + 1).forEach(y => { let s = 0; for (const k in paint[x]) s += Math.min(paint[x][k], paint[y][k] || 0); if (s > close) { close = s; pair = x + ' and ' + y; } })); out.close = +close.toFixed(2); out.pair = pair; out.ids = ids.length;
    out.ms.sort((a, b) => b - a); out.worst = +out.ms[0].toFixed(1); out.slow = out.ms[2]; out.ms = +(out.ms.reduce((a, b) => a + b, 0) / out.ms.length).toFixed(2); return out;
  })()`), ok = (v, ...a) => log(v ? 'PASS' : 'FAIL', ...a);
  for (const q of r.rows) log(q.id.padEnd(9), `${q.least} to ${q.most} triangles, slowest ${q.ms} ms`);
  ok(r.looks === 144 && !r.threw.length, 'all 144 looks can be made and move', r.looks, r.threw.slice(0, 3).join('; '));
  ok(!r.broken.length, 'every point, normal and colour is a number, and every look has five faces', r.broken.slice(0, 3).join('; '));
  ok(r.same, 'without an outfit Pim is the mender he always was');
  ok(r.ids === 9 && r.close < .8, 'no two outfits look alike', `closest: ${r.pair}, ${Math.round(r.close * 100)}% the same paint`);
  ok(!r.blind.length, "hats leave the eyes free from the game's camera", r.blind.slice(0, 4).join('; '));
  ok(!r.flat.length, 'each pack is bigger than the one before', r.flat.slice(0, 3).join('; '));
  ok(r.most > r.base && r.most <= r.base * 1.7, 'no look, whatever its face, is heavier than 1.7 times plain Pim', `${r.most} of ${Math.floor(r.base * 1.7)} triangles`);
  ok(r.slow < 25, 'a look is made within 25 ms', `${r.ms} on average, ${r.worst} at worst`); // two hiccups of the computer are forgiven
};
