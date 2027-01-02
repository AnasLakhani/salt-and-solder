// Visit What's new and both Help links on a small phone. The support address stays on the page.
import hands from './hands.mjs';
export default async t => {
  const { evaluate, until, shot } = t, { tap, play, ok } = hands(t);
  const visit = async where => {
    const link = `${where} a[href="support.html"]`;
    if (where === '#title') {
      await evaluate(`document.querySelector('${link}').focus()`);
      await t.key('Enter');
    } else await tap(link);
    await until(`location.pathname.endsWith('/support.html') && document.readyState === 'complete'`);
    ok('the email link matches the visible support address', await evaluate(`(() => {
      const a = document.querySelector('#support');
      return a.textContent.includes('@') && a.href === 'mailto:' + a.textContent;
    })()`));
    ok('the page fits without sideways scrolling', await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await shot('dev/test/help.png');
    await tap('.back');
    await until(`document.querySelector('#play:enabled') && !!window.SS?.game`);
  };
  await tap('#whats-new');
  await until(`location.pathname.endsWith('/changelog.html') && document.readyState === 'complete'`);
  ok('the web updates fit on a phone and point to feedback', await evaluate(`(() => {
    const dates = [...document.querySelectorAll('article time')].map(n => Date.parse(n.dateTime));
    return dates.length > 0 && dates.every((d, i) => Number.isFinite(d) && (!i || d <= dates[i - 1])) &&
      !!document.querySelector('article a[href="support.html#support"]') && document.documentElement.scrollWidth <= innerWidth;
  })()`));
  await tap('.back');
  await until(`document.querySelector('#play:enabled') && !!window.SS?.game`);
  await visit('#title');
  await play('b');
  await tap('[data-act=pause]');
  const coins = await evaluate('SS.game.sim.state.money');
  await visit('.settings');
  ok('returning from Help keeps the shop', await evaluate(`document.querySelector('#play').textContent === 'Carry on' && SS.game.sim.state.money === ${coins}`));
};
