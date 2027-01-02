// One place, many hours: photographs the shop through the day. env TIMES (seconds of the 420 s day), OUT
import fs from 'node:fs';
export default async ({ evaluate, shot, wait, log }) => {
  const out = process.env.OUT || 'dev/day', times = (process.env.TIMES || '20,130,235,262,277,290,298,306,314,322,335,360,385,394,401,410').split(',').map(Number); fs.mkdirSync(out, { recursive: true });
  await evaluate(`document.querySelector('#play').click()`); await wait(2000); await evaluate(`document.querySelector('[role=dialog] .btn')?.click()`); await wait(700); const at = (process.env.AT || '9,3.2').split(',').map(Number);
  await evaluate(`(() => { const s = SS.game.sim, p = s.state.player; Object.assign(p, { x: ${at[0]}, z: ${at[1]} }); s.state.time = ${times[0]}; })()`); await wait(1500);
  for (const t of times) { await evaluate(`SS.localDay = () => ${t / 420 % 1}; 1`); await wait(1150); await shot(`${out}/t${String(t).padStart(3, '0')}.png`); } log('hours', times.length);
};
