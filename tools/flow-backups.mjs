// Exercise the iOS-only controls in Chrome with an in-memory stand-in for Files and iCloud.
// The simulator test covers the real Files picker. No tester credentials or real shop are involved.
import hands from './hands.mjs';
export default async t => {
  const { evaluate, shot, key, wait, until } = t, { ok, tap, play, stopped, running } = hands(t);
  await play('b');
  ok('web users see no iCloud controls', await evaluate('SS.save.backup === null'));
  await evaluate(`(() => {
    const file = SS.save.load();
    file.sim.money = 7000;
    file.at = new Date(2027, 0, 2, 12, 0).getTime();
    let previous, enabled = false;
    window.sent = []; window.syncing = true;
    SS.save.backup = {
      async cloud() { return { available: true, enabled, at: syncing ? null : file.at }; },
      async setAuto(on, expected) {
        if (on && expected !== file.at) throw Error('Wrong backup');
        sent.push(on); enabled = on;
      },
      get canUndo() { return !!previous; },
      async open(src) { return src === true ? previous : src === 'cloud' ? file : null; },
      async restore(s) { previous = SS.save.load(); enabled = false; SS.save.write(s.sim, s.played); },
      async export() { return true; }
    };
  })()`);
  const path = 'dev/test/backups-' + await evaluate('innerWidth'), coins = () => evaluate('SS.game.sim.state.money');
  await tap('[data-act=pause]');
  const start = await coins();
  await tap('.backup-link');
  const action = a => tap('[data-do=' + a + ']');
  await action('auto');
  ok('an empty cache still warns before the first write', await evaluate('sent.length === 0 && document.querySelector(".backup-ask").textContent.includes("syncing")'));
  await tap('.backup-ask .btn-red');
  await evaluate('window.syncing = false');
  await action('cloud');
  ok('checking again finds the other device without writing', await evaluate('sent.length === 0 && document.querySelector("[data-do=cloud]").innerText === "Restore from iCloud"'));
  await shot(path + '.png');
  await action('open');
  ok('cancel in Files keeps the shop', await coins() === start && await stopped());
  await action('auto');
  await until('document.querySelector(".backup-ask")');
  await key('Escape'); await wait(400);
  ok('Escape never replaces an existing backup', await evaluate('sent.length === 0'));
  await action('auto'); await tap('.backup-ask .btn-ink');
  ok('automatic backup needs consent', await evaluate('sent.length === 1 && sent[0] === true && document.querySelector("[role=switch]").getAttribute("aria-checked")==="true"'));
  await action('cloud'); await shot(path + '-ask.png');
  await tap('.backup-ask .btn-red');
  ok('cancel keeps both copies', await coins() === start && await evaluate('!SS.save.backup.canUndo'));
  await action('cloud'); await tap('.backup-ask .btn-ink');
  ok('restored on screen and in storage, still paused', await coins() === 7000 && await evaluate('SS.save.load().sim.money === 7000') && await stopped());
  await action('previous'); await tap('.backup-ask .btn-ink');
  ok('undo brings back the original', await coins() === start && await evaluate('SS.save.load().sim.money') === start);
  await action('back'); await tap('.settings [data-act=shut]');
  ok('resume plays the chosen shop', await running());
};
