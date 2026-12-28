// For the page tests: opens a saved game, and has a finger that reaches only what a player could reach.
import fs from 'node:fs';
export default ({ evaluate, until, reload, touch, mouse, wait, log }) => {
  const finger = process.argv.includes('--mobile'), str = JSON.stringify;
  const ok = (what, good, x = '') => log(good ? 'PASS' : 'FAIL', what, typeof x === 'string' ? x : str(x));
  // Taps the middle of the first thing that fits the selector and lies open there: on the screen, not covered, not scrolled away.
  const tap = async sel => {
    const [x, y] = await until(`(() => { for (const n of document.querySelectorAll(${str(sel)})) { const r = n.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (r.width && n.contains(document.elementFromPoint(x, y))) return [x, y]; } })()`, 6000).catch(() => { throw new Error(`a player cannot reach ${sel}`); });
    if (finger) { await touch('start', [[x, y]]); await wait(50); await touch('end'); } else { await mouse('down', x, y); await wait(50); await mouse('up', x, y); } await wait(350);
  };
  // Starts from tools/saves/<stage>.json, or from a new game. change: something to set in the save first
  const play = async (stage, change) => {
    if (stage) { const s = JSON.parse(fs.readFileSync(`tools/saves/${stage}.json`, 'utf8')); s.at = Date.now(); if (change) change(s); await reload(`SS.save.write = () => {}; localStorage.setItem('salt-and-solder.save', ${str(str(s))})`); }
    await tap('#play'); await until(`document.querySelector('#title').hidden`); await wait(900);
  };
  // Which of these things cannot be seen whole: off the screen, scrolled out of their frame, wider than their own box, or with something else on top.
  const cut = sel => evaluate(`[...document.querySelectorAll(${str(sel)})].filter(n => { const r = n.getBoundingClientRect(); let p = n.parentElement; while (p && getComputedStyle(p).overflowY === 'visible') p = p.parentElement; const f = (p || document.documentElement).getBoundingClientRect(), on = y => { const e = document.elementFromPoint(r.x + r.width / 2, y); return e && (n.contains(e) || e.contains(n)); };
    return !r.width || r.left < Math.max(f.left, 0) - 1 || r.top < Math.max(f.top, 0) - 1 || r.right > Math.min(f.right, innerWidth) + 1 || r.bottom > Math.min(f.bottom, innerHeight) + 1 || n.scrollWidth > n.clientWidth + 1 && n.clientWidth || !on(r.top + 3) || !on(r.bottom - 3); }).map(n => n.className + ': ' + n.textContent.trim().slice(0, 24))`);
  const clock = () => evaluate('SS.game.sim.state.time'), stopped = async () => { const a = await clock(); await wait(700); return await clock() === a; }, running = async () => { const a = await clock(); return until(`SS.game.sim.state.time > ${a}`, 5000).then(() => true, () => false); };
  return { ok, tap, play, cut, clock, stopped, running };
};
