// Sends hundreds of birds through the shop view, then checks that outfits are let go and nobody loses their clothes.
export default async ({ evaluate, wait, shot, log }) => {
  await evaluate(`document.querySelector('#play').click()`); await wait(1500);
  const info = () => evaluate(`(() => { const m = SS.game.view.renderer.info.memory; return { geos: m.geometries, tex: m.textures, objs: SS.game.view.scene.children.length }; })()`);
  log('start', JSON.stringify(await info()));
  await evaluate(`(() => { const D = SS.data, st = SS.game.sim.state, sp = D.SPECIES.filter(s => s !== 'puffin'); let n = 0; window.crowd = setInterval(() => { st.customers.length = 0; for (let i = 0; i < 12; i++) { n++; st.customers.push({ id: 90000 + n, species: sp[n * 7 % sp.length], acc: D.ACCS[n * 5 % 8], tint: n % 5, carry: [], want: null, state: 'pose', mood: 'ok', x: -8 + i * 1.2, z: 5.5, heading: 0, speed: 0, path: [], t: 0 }); } window.crowdN = n; }, 420); const u = SS.game.sim.update; SS.game.sim.update = () => {}; })()`);
  let a = null, b = null; for (let i = 0; i < 5; i++) { await wait(3000); b = await info(); a = a || b; log('birds seen', await evaluate('crowdN'), JSON.stringify(b)); }
  const naked = await evaluate(`(() => { let bad = 0, n = 0; SS.game.view.scene.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position && !o.geometry.attributes.position.array.length) bad++; n++; }); return [bad, n]; })()`); log('empty meshes', JSON.stringify(naked)); log(naked[0] ? 'FAIL' : 'PASS', 'nobody loses their clothes'); log(b.geos < a.geos + 40 && b.tex < a.tex + 3 && b.objs < a.objs + 20 ? 'PASS' : 'FAIL', 'old outfits are let go', a.geos, b.geos); await shot('dev/crowd.png');
};
