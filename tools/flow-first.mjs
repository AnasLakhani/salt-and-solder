// Title, press Play, then let the pilot play. Usage: --script=tools/flow-first.mjs  env: OUT=dir SHOTS=5,20,60
import fs from 'node:fs';
export default async ({ evaluate, shot, wait, log }) => {
  const out = process.env.OUT || 'dev/run', marks = (process.env.SHOTS || '2,8,20,45,75').split(',').map(Number); fs.mkdirSync(out, { recursive: true });
  await shot(`${out}/title.png`); log('title ok', await evaluate('({started: SS.game.ui.started, fail: document.body.innerText.slice(0,200)})'));
  await evaluate(fs.readFileSync('tools/pilot.js', 'utf8'));
  await evaluate(`(document.querySelector('#play') || [...document.querySelectorAll('button')].find(b => /play|carry on/i.test(b.textContent))).click()`);
  await wait(2600); await evaluate('pilot.auto = true'); let t = 0; for (const m of marks) { await wait((m - t) * 1000); t = m; await shot(`${out}/t${String(m).padStart(3, '0')}.png`); log(JSON.stringify(await evaluate('pilot.sum()'))); }
};
