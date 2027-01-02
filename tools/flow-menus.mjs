// Photographs every menu and checks that each one sits in the middle of the screen. OUT=folder node tools/shot.mjs web/index.html --script=tools/flow-menus.mjs [--seed=save.json --mobile --w= --h=]
import hands from './hands.mjs';
const OUT = process.env.OUT || 'dev/menus';
export default async t => {
  const { evaluate, shot, wait, log } = t, { cut } = hands(t);
  await wait(900); const size = await evaluate('innerWidth + "x" + innerHeight');
  const mid = async (sel, what) => { const r = await evaluate(`(() => { const n = document.querySelector('${sel}'); if (!n) return null; const b = n.getBoundingClientRect(); return { x: b.x + b.width / 2 - innerWidth / 2, y: b.y + b.height / 2 - innerHeight / 2, top: b.top, bottom: innerHeight - b.bottom, left: b.left, right: innerWidth - b.right, over: n.scrollHeight - n.clientHeight }; })()`);
    if (!r) { log(`FAIL ${size} ${what}: not there`); return; } const ok = Math.abs(r.x) < 3 && Math.abs(r.y) < 6 && /* cards count their plywood edge */ Math.min(r.top, r.bottom, r.left, r.right) >= 0; log(`${ok ? 'ok  ' : 'FAIL'} ${size} ${what}: off centre by ${r.x.toFixed(0)}, ${r.y.toFixed(0)}, margins ${r.left.toFixed(0)} ${r.top.toFixed(0)} ${r.right.toFixed(0)} ${r.bottom.toFixed(0)}`); };
  const whole = async (sel, what) => { const lost = await cut(sel); log(`${lost.length ? 'FAIL' : 'ok  '} ${size} ${what}${lost.length ? ': ' + lost.join(', ') : ''}`); };
  await shot(`${OUT}/title-${size}.png`);
  await whole('#ios-download, #play, #title .small a', 'web game and App Store links');
  const app = await evaluate(`(() => {
    const a = document.getElementById('ios-download');
    return a.href === 'https://apps.apple.com/us/app/salt-solder/id6854263592' && a.target === '_blank' &&
      a.relList.contains('noopener') && a.querySelector('img').naturalWidth > 0 && a.getBoundingClientRect().height >= 44;
  })()`);
  log(app ? 'ok' : 'FAIL', 'App Store link opens the released game separately');
  const both = await evaluate(`(() => { const a = document.querySelector('.sign').getBoundingClientRect(), b = document.querySelector('.counter').getBoundingClientRect(); return { top: Math.min(a.top, b.top), bottom: innerHeight - Math.max(a.bottom, b.bottom) }; })()`); log(`     ${size} title: ${both.top.toFixed(0)} above, ${both.bottom.toFixed(0)} below`);
  await evaluate(`document.querySelector('#play').click()`); await wait(2600); if (await evaluate(`!!document.querySelector('.scrim .card')`)) { await mid('.scrim .card', 'welcome back card'); await shot(`${OUT}/back-${size}.png`); await evaluate(`document.querySelector('.scrim .card .btn-red').click()`); } await wait(1200); await shot(`${OUT}/play-${size}.png`);
  const t0 = await evaluate('SS.game.sim.state.time');
  await evaluate(`SS.game.ui.openLedger()`); await wait(600);
  await mid('.ledger', 'ledger'); const tabs = await evaluate(`[...document.querySelectorAll('.tabs button')].map(b => b.textContent.trim())`); log('     tabs: ' + tabs.join(' | '));
  const t1 = await evaluate('SS.game.sim.state.time'); await wait(500); const t2 = await evaluate('SS.game.sim.state.time'); log(`${t2 === t1 ? 'ok  ' : 'FAIL'} ${size} the shop waits while the ledger is open`);
  for (let i = 0; i < tabs.length; i++) { await evaluate(`document.querySelectorAll('.tabs button')[${i}].click()`); await wait(260); await mid('.ledger', 'tab ' + tabs[i]); if (!i) await whole('.about .act, .fit, .fit .cap', 'every outfit and the button that buys it are in view without scrolling'); await shot(`${OUT}/ledger${i}-${size}.png`); }
  await evaluate(`document.querySelector('.veil').click()`); await wait(450); const t3 = await evaluate('SS.game.sim.state.time'); log(`${t3 > t2 && !(await evaluate(`!!document.querySelector('.ledger')`)) ? 'ok  ' : 'FAIL'} ${size} a tap outside closes it and the shop goes on`);
  await evaluate(`SS.game.ui.openJoy()`); await wait(700); await mid('.scrim .card', 'happy customers'); await whole('.moods .score b, .moods .heads li, .moods .btn', 'the score, the four faces and the way back are in view without scrolling'); await shot(`${OUT}/joy-${size}.png`); await evaluate(`SS.back()`); await wait(500); log(`${await evaluate(`!document.querySelector('.scrim .card')`) ? 'ok  ' : 'FAIL'} ${size} back closes it`);
  await evaluate(`SS.back()`); await wait(500); await mid('.scrim .card', 'pause card'); await shot(`${OUT}/pause-${size}.png`); const again = await evaluate('SS.back()'); log(`${again === false ? 'ok  ' : 'FAIL'} ${size} back on the pause card hands over to the phone`);
  await evaluate(`document.querySelector('.scrim .card .btn-red').click()`); await wait(400);
  await evaluate(`SS.game.ui.openLedger()`); await wait(200); await evaluate('SS.back()'); await wait(350); log(`${await evaluate(`!document.querySelector('.ledger') && !document.querySelector('.scrim .card')`) ? 'ok  ' : 'FAIL'} ${size} back closes the ledger first`);
};
