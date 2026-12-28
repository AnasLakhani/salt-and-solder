// Pause has to be easy to find and has to work: by its button, by P and Esc, and by itself for somebody coming back from another app.
import hands from './hands.mjs';
export default async t => {
  const { evaluate, until, shot, wait, key } = t, { ok, tap, play, stopped, running } = hands(t);
  await play(process.env.STAGE || 'b');
  const b = await evaluate(`(() => { const b = document.querySelector('[data-act=pause]'), w = b.querySelector('.word'), r = b.getBoundingClientRect(), c = w.getBoundingClientRect(); return { word: w.innerText.trim(), type: parseFloat(getComputedStyle(w).fontSize), name: b.getAttribute('aria-label'), size: [Math.round(r.width), Math.round(r.height)], inside: c.left >= r.left && c.right <= r.right && c.top >= r.top && c.bottom <= r.bottom }; })()`);
  ok('the button says Pause', b.word === 'Pause' && b.type >= 10 && b.inside && Math.min(...b.size) >= 44 && b.name === 'Pause and settings', b); ok('the clock runs', await running());
  const card = () => evaluate(`(() => { const all = document.querySelectorAll('.scrim:not(.bye) .card'), n = all[0]; return n ? { cards: all.length, settings: n.matches('.board.card.settings'), head: n.querySelector('h2').textContent, first: n.querySelector('button').innerText.trim(), dark: +(getComputedStyle(n.parentNode).backgroundColor.match(/[\\d.]+/g)[3] ?? 1), focus: document.activeElement.matches('button') ? document.activeElement.innerText.trim() : '' } : null; })()`), paused = c => c?.cards === 1 && c.settings && c.head === 'Paused' && c.first === 'Resume';
  await tap('[data-act=pause]'); let c = await card(); ok('one tap and the shop stands still', paused(c) && await stopped(), c); ok('the harbour goes dim', c?.dark > .5, String(c?.dark)); await shot(process.env.OUT || 'dev/pause.png');
  await tap('.settings [data-act=shut]'); ok('Resume goes on', !await card() && await running());
  for (const [k, name] of [['p', 'P'], ['Escape', 'Esc']]) { await evaluate(`document.querySelector('[data-act=pause]').focus()`); await key(k); await wait(350); c = await card(); ok(`${name} pauses`, paused(c) && c.focus === 'Resume' && await stopped(), c); await key(k); await wait(350); ok(`${name} goes on, and the focus is back where it was`, !await card() && await evaluate(`document.activeElement.dataset.act`) === 'pause' && await running()); }
  // away in another app or tab, and back
  await evaluate(`Object.defineProperty(document, 'hidden', { get: () => !!window.gone, configurable: true }); 1`); const go = async gone => { await evaluate(`window.gone = ${gone}; document.dispatchEvent(new Event('visibilitychange'))`); await wait(500); };
  await go(true); await go(false); c = await card(); ok('coming back finds the shop paused', paused(c) && await stopped(), c); await go(true); await go(false); ok('and leaving again does not pile up cards', paused(await card())); await tap('.settings [data-act=shut]'); ok('Resume goes on from there', !await card() && await running());
};
