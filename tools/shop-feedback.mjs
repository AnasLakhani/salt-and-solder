// Extra salvage on the pier, uniform wages and upgrades from older shops.
import assert from 'node:assert/strict';
import '../web/js/data.js';
import '../web/js/sim.js';

const { data: D, createSim } = globalThis.SS;
const ids = D.UNLOCKS.map(u => u.id);
const before = id => ids.slice(0, ids.indexOf(id));
const shop = save => createSim({ seed: 13, save: { served: 30, money: 10000, shifts: {}, ...save } });

for (const [zone, dock, hand, bench] of [
  ['B', 'dockB', 'hand2', 'benchCamera'],
  ['C', 'dockCWest', 'hand3', 'benchTelly'],
]) {
  const id = 'zone' + zone, sim = shop({ built: before(id) }), S = sim.state;
  const pad = S.pads.find(p => p.id === id), money = S.money;
  assert.ok(!S.stations[dock]);
  Object.assign(S.player, { x: pad.x, z: pad.z });
  sim.update(2);
  assert.ok(S.zones[zone] && S.stations[dock].stock > 0);
  assert.equal(S.money, money - pad.cost);
  assert.ok(!S.pads.some(p => p.id === dock));

  // An old save has no entry for this dock and may be standing inside its footprint.
  const d = D.STATIONS[dock], built = [...before(hand), hand].filter(id => id !== 'dockC');
  const old = shop({ built, player: { x: d.x, z: d.z } });
  const { player, stations } = old.state;
  assert.ok(old.debug.walkable(player.x, player.z, .33));
  assert.ok(!stations.dockC, 'The later east dock is still a separate purchase');
  const stock = stations[dock].stock;
  Object.assign(player, { x: d.x + 1.2, z: d.z });
  old.update(.5);
  assert.deepEqual(player.carry, Array(player.cap).fill('salvage'));
  assert.equal(stations[dock].stock, stock - player.cap);
  const again = shop(old.serialize());
  assert.equal(again.state.stations[dock].stock, stock - player.cap);
  again.update(2);
  assert.ok(again.state.stations[dock].stock > stock - player.cap);

  const staffed = shop({ built, shifts: { [hand]: 300 } }), trips = [];
  for (const event of ['pickup', 'drop']) staffed.on(event, e => {
    if (e.id === hand && e.kind === 'salvage') trips.push(e.station);
  });
  staffed.update(5);
  assert.deepEqual(trips, [dock, dock, bench, bench]);
  console.log('ok   ' + D.ZONES[zone].name + ' supplies Pim and the crew');
}

const full = shop({ built: before('beacon') });
for (const u of D.UNLOCKS.filter(u => u.kind === 'hire')) {
  const [hire, wage] = u.role === 'tiller' ? [90, 20] : [310, 60];
  assert.equal(shop({ built: before(u.id) }).state.pads.find(p => p.id === u.id).cost, hire);
  assert.equal(full.state.pads.find(p => p.id === u.id).cost, wage);
  assert.equal(full.shiftInfo(u.id).cost, wage);
  const money = full.state.money;
  assert.ok(full.buyShift(u.id));
  assert.equal(full.state.money, money - wage);
  assert.equal(full.shiftInfo(u.id).cost, wage);
}

// Two partial deposits made at the old prices, one for hiring and one for a shift.
const old = shop({ built: before('hand4'), money: 0, paid: { hand4: 1000, tillerB: 100 } });
assert.equal(old.state.money, 1000 - 310 + 100 - 20);
const resumed = shop(old.serialize());
assert.equal(resumed.state.money, old.state.money);
assert.equal(resumed.shiftInfo('tillerB').cost, 0);
assert.ok(resumed.buyShift('tillerB'));
const pad = resumed.state.pads.find(p => p.id === 'hand4');
Object.assign(resumed.state.player, { x: pad.x, z: pad.z });
resumed.update(.5);
assert.ok(resumed.state.built.hand4);
assert.equal(resumed.state.money, old.state.money);
console.log('ok   Equal pay by role and full credit for older deposits');

// The phone clock can jump by hours. Work, upgrades and saves use only elapsed play time.
const at = (h, m = 0) => SS.localDay(new Date(2027, 0, 2, h, m));
assert.equal(at(6), 0);
assert.ok(at(12) > .3 && at(12) < .4);
assert.ok(at(18, 31) > .725 && at(19) >= .75);
assert.ok(at(0) > .79 && at(0) < .90);
assert.ok(Math.abs(at(23, 59) - at(0)) < .001);
assert.ok(at(5, 59) > .99);
let hour = 12;
const clock = createSim({ seed: 42, save: { time: 345, built: ids, shifts: { tillerA: 211 } }, dayPhase: () => at(hour) });
const events = [];
clock.on('night', e => events.push(e.on));
for (hour of [12, 21, 0, 4, 6, 8]) {
  clock.update(1);
  assert.equal(clock.state.dayPhase, at(hour));
}
assert.deepEqual(events, [true, false]);
assert.ok(Math.abs(clock.state.time - 351) < .001);
assert.ok(Math.abs(clock.shiftInfo('tillerA').left - 205) < .001);
assert.ok(!('dayPhase' in clock.serialize()));
console.log('ok   Local sunrise, dusk, midnight and daylight changes leave the shift clock alone');
