// Loads a stage save, presses Carry on and takes shots. env: STAGE=a|b|c|end OUT=dir SHOTS=2,8 AT=x,z PAGE=web/index.html AUTO=1 TIME=seconds
import fs from 'node:fs';
export const stageSave = (st, env) => { const save = JSON.parse(fs.readFileSync(`tools/saves/${st}.json`, 'utf8')); save.at = Date.now(); if (env.TIME) save.sim.time = +env.TIME; if (env.LIT) { save.sim.lit = true; save.sim.built.push('beacon'); } return save; };
export default async ({ evaluate, shot, wait, log }) => {
  const st = process.env.STAGE || 'c', out = process.env.OUT || 'dev/stage', tag = process.env.TAG || st; fs.mkdirSync(out, { recursive: true });
  const save = stageSave(st, process.env);
  if (!process.env.SEEDED) await evaluate(`SS.game && (SS.save.write = () => {}); localStorage.setItem('salt-and-solder.save', ${JSON.stringify(JSON.stringify(save))}); location.reload()`); await wait(process.env.SEEDED ? 0 : +(process.env.LOAD || 2500));
  if (process.env.TIME) await evaluate(`SS.localDay = () => ${save.sim.time / 420 % 1}; 1`);
  if (!process.env.SEEDED) await shot(`${out}/${tag}-title.png`); await evaluate(fs.readFileSync('tools/pilot.js', 'utf8')); await evaluate(`document.querySelector('#play').click()`); await wait(300);
  if (process.env.AT) { const [x, z] = process.env.AT.split(',').map(Number); await evaluate(`Object.assign(SS.game.sim.state.player, {x:${x}, z:${z}}); pilot.to = null`); }
  await wait(2400); if (process.env.AUTO) await evaluate('pilot.auto = true'); if (process.env.DO) log(JSON.stringify(await evaluate(process.env.DO)));
  let t = 0; for (const m of (process.env.SHOTS || '2').split(',').map(Number)) { await wait((m - t) * 1000); t = m; await shot(`${out}/${tag}-${String(m).padStart(3, '0')}.png`); log(tag, JSON.stringify(await evaluate('pilot.sum()'))); }
};
