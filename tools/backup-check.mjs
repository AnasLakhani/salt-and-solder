// Exercise the iOS bridge contract without access to anyone's real shop or iCloud account.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import '../web/js/data.js';
import '../web/js/sim.js';

const disk = new Map(), localStorage = {
  getItem: k => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v), removeItem: k => disk.delete(k),
};
let current = '', previous = '', file = null, cancel = false, full = false, enabled = false, cloud = null;
const status = () => ({ available: true, enabled, at: cloud ? JSON.parse(cloud).at : null });
const app = {
  get canUndo() { return !!previous; },
  load: () => current,
  save(text) {
    current = text;
    if (!text) { previous = ''; enabled = false; }
    if (enabled) cloud = text;
  },
  async backup(action, text) {
    if (cancel) return null;
    if (action === 'export') { file = text; return true; }
    if (action === 'open') return file;
    if (action === 'previous') return previous;
    if (action === 'status') return status();
    if (action === 'cloud') return cloud;
    if (action === 'enable') {
      if (text !== String(status().at ?? '')) throw new Error('The cloud shop has changed');
      enabled = true; cloud = current;
      return status();
    }
    if (action === 'disable') { enabled = false; return status(); }
    assert.equal(action, 'checkpoint');
    if (full) throw new Error('No space');
    previous = text;
    enabled = false;
    return true;
  },
};
function boot(SSApp) {
  runInNewContext(readFileSync('web/js/save.js', 'utf8'), { SS, SSApp, localStorage });
  return SS.save;
}
assert.equal(boot().backup, null); // browser
assert.equal(boot({ load: app.load, save: app.save }).backup, null); // Android
const store = boot(app), backup = store.backup;
assert.equal(backup.canUndo, false);
for (const name of readdirSync('tools/saves').filter(n => n.endsWith('.json'))) {
  const s = JSON.parse(readFileSync('tools/saves/' + name, 'utf8'));
  store.write(s.sim, s.played);
  assert.equal(await backup.export(), true);
  const picked = await backup.open();
  assert.equal(picked.sim.money, s.sim.money, name);
  assert.equal(picked.sim.served, s.sim.served, name);
  assert.ok(s.sim.built.every(id => picked.sim.built.includes(id)), name);
  const fresh = SS.createSim().serialize();
  store.write(fresh, 0);
  const before = current;
  await backup.open();
  assert.equal(current, before, 'picking a file alone changed the shop');
  await backup.restore(picked);
  assert.equal(store.load().sim.money, s.sim.money);
  disk.clear(); // WebKit lost its copy
  const reboot = boot(app);
  assert.equal(reboot.load().sim.served, s.sim.served);
  assert.equal(reboot.backup.canUndo, true);
  await reboot.backup.restore(await reboot.backup.open(true));
  assert.equal(reboot.load().sim.money, fresh.money);
}

const before = current, old = previous, good = file;
cancel = true;
assert.equal(await backup.open(), null);
assert.ok(!await backup.export());
cancel = false;
const chosen = await backup.open();
full = true;
await assert.rejects(backup.restore(chosen), /No space/);
assert.equal(current, before);
assert.equal(previous, old);
full = false;
for (file of ['{', '{}', '{"v":1,"sim":{}}', JSON.stringify({ ...JSON.parse(good), v: 99 }),
  JSON.stringify({ ...chosen, sim: { ...chosen.sim, money: -1 } }),
  JSON.stringify({ ...chosen, sim: { ...chosen.sim, built: ['bogus'] } })]) {
  await assert.rejects(backup.open(), /complete Salt & Solder/);
  assert.equal(current, before);
  assert.equal(previous, old);
}
assert.equal((await backup.cloud()).enabled, false);
assert.equal(cloud, null);
assert.equal((await backup.setAuto(true, null)).enabled, true);
assert.equal((await backup.setAuto(false)).enabled, false);
const stamp = (await backup.cloud()).at;
await assert.rejects(backup.setAuto(true, stamp - 1), /changed/);
assert.equal((await backup.setAuto(true, stamp)).enabled, true);
const protectedCopy = cloud;
await backup.restore(await backup.open('cloud'));
assert.equal((await backup.cloud()).enabled, false);
assert.equal(cloud, protectedCopy);
store.clear();
assert.equal(store.load(), null);
assert.equal(cloud, protectedCopy);
assert.equal(backup.canUndo, false);
assert.equal(boot(app).backup.canUndo, false);
console.log('Backups passed with existing shops, restore, undo, cancellation, full storage, damaged files and Start over.');
