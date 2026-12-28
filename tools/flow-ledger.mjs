// The ledger by finger: Upgrades opens it, every page turns, a price takes that many coins for one upgrade, and the goal board leads to the right page.
import hands from './hands.mjs';
export default async t => {
  const { evaluate, until, shot, wait } = t, { ok, tap, play, stopped, running } = hands(t), out = 'dev/ledger', tag = process.env.TAG || 'm';
  await play(process.env.STAGE || 'a', s => { if (process.env.LOW) s.sim.rep = { level: 1, xp: 0 }; });
  const page = () => evaluate(`(() => { const b = document.querySelector('.ledger:not(.bye)'); if (!b) return null; const l = b.querySelector('.list'), on = [...b.querySelectorAll('[aria-selected=true]')].map(t => t.dataset.tab).join(); return { on, head: b.querySelector('h2').textContent, filled: l.textContent.trim().length > 20, wide: l.scrollWidth - l.clientWidth, past: [...l.querySelectorAll('button')].filter(n => n.getBoundingClientRect().right > l.getBoundingClientRect().right + 1).length }; })()`);
  await tap('[data-act=ledger]'); let p = await page(); ok('Upgrades opens the shop page', p?.on === 'shop', p); ok('the shop waits meanwhile', await stopped());
  for (const [k, head] of [['pim', 'Wardrobe'], ['crew', 'The crew'], ['post', 'Letters'], ['shop', 'Upgrades']]) { await tap(`[data-tab=${k}]`); p = await page(); await shot(`${out}/${tag}-${k}.png`); ok(`page ${k}`, p.on === k && p.head === head && p.filled && p.wide <= 0 && !p.past, p); }
  // buying
  const state = () => evaluate(`({ money: SS.game.sim.state.money, up: { ...SS.game.sim.state.up } })`), levels = s => Object.values(s.up).reduce((a, b) => a + b, 0);
  const deal = await evaluate(`(() => { const b = document.querySelector('.list .buy[aria-disabled=false]'); if (!b) return null; b.dataset.test = 1; const name = b.getAttribute('aria-label').split(',')[0], id = Object.keys(SS.data.UPGRADES).find(k => SS.data.UPGRADES[k].name === name), i = SS.game.sim.upgradeInfo(id); return { id, cost: i.cost, level: i.level }; })()`);
  ok('something on the shop page is affordable', deal, deal); const a = await state(); await tap('[data-test]'); const b = await state();
  ok('a price takes that many coins and gives one upgrade', a.money - b.money === deal.cost && levels(b) === levels(a) + 1 && b.up[deal.id] === deal.level + 1, { deal, coins: [a.money, b.money] });
  ok('the row counts one more', await evaluate(`document.querySelector('[data-test]').closest('.up').querySelectorAll('.pips .on').length`) === deal.level + 1); await shot(`${out}/${tag}-bought.png`);
  // the two buttons on top turn the pages as well, and the book opens where it was left
  await tap('[data-act=outfits]'); ok('Outfits turns to Pim', (await page())?.on === 'pim'); await tap('[data-act=ledger]'); ok('Upgrades turns back', (await page())?.on === 'shop'); await tap('[data-tab=crew]'); await tap('[data-act=ledger]'); ok('and closes the book', !await page() && await running());
  await tap('[data-act=ledger]'); ok('which opens where it was left', (await page())?.on === 'crew'); await tap('.ledger [aria-label=Close]'); ok('the cross closes it too', !await page() && await running());
  // goals about a page open it
  await evaluate(`(() => { const s = SS.game.sim.state, g = s.goal; window.aim = g; Object.defineProperty(s, 'goal', { get: () => window.aim, set() {}, configurable: true, enumerable: true }); })()`);
  for (const [id, on] of [['ms_outfit', 'pim'], ['ms_upgrade', 'crew']]) { await evaluate(`window.aim = { id: '${id}', text: 'Test ${id}', have: 0, target: 1, x: 0, z: 0 }; 1`); await until(`document.querySelector('.goal .txt').textContent === 'Test ${id}'`); await wait(400); await tap('.goal'); ok(`the goal ${id} opens its page`, (await page())?.on === on); await tap('.ledger [aria-label=Close]'); }
};
