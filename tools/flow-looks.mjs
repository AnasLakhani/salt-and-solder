// How much memory do bird outfits take if every one of them has been seen?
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
};
