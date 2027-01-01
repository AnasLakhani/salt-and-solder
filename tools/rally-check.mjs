// Run with node tools/rally-check.mjs. Only steer and brake, never reposition the car.
import assert from 'node:assert/strict';
import '../web/rally/route.js';
import '../web/rally/drive.js';

const { route, stars, newRun, drive } = globalThis.Rally;
const hz = 120;
assert.equal(route.jumps.length, 6);
assert.equal(stars.length, 30);

function run(brake) {
  const car = newRun(), input = { steer: 0, brake };
  let finishes = 0, pickups = 0, landed = 0, takeoff = null;
  function onEvent(event) {
    if (event === 'finish') {
      assert.ok(car.done && car.s === route.length);
      finishes++;
    }
    if (event === 'star') {
      assert.equal(car.air, stars[car.next - 1].high);
      pickups++;
    }
    if (event === 'jump') {
      assert.equal(takeoff, null);
      assert.ok(Math.abs(car.s - route.jumps[landed]) < .5);
      takeoff = car.time;
    }
    if (event === 'land') {
      assert.ok(takeoff !== null && car.time - takeoff > .5 && car.time - takeoff < 1.2);
      assert.ok(car.s >= route.jumps[landed] + 8, 'clear the entire gap');
      assert.equal(car.y, route.deck(car.s));
      takeoff = null;
      landed++;
    }
  }
  for (let frame = 0; !car.done && frame < 180 * hz; frame++) {
    // Steer ten times a second, allowing for sideways momentum.
    if (!brake && frame % (hz / 10) === 0) {
      const target = stars[car.next]?.side ?? 0;
      input.steer = route.clamp(target - car.side - .3 * car.lateral, -1, 1);
    }
    drive(car, 1 / hz, input, onEvent);
    assert.equal(car.air, takeoff !== null);
    if (car.air) assert.ok(car.y > route.deck(car.s));
  }
  assert.equal(car.done, true);
  assert.equal(landed, 6);
  assert.equal(car.count, pickups);
  const finish = { ...car };
  drive(car, 1 / hz, input, onEvent);
  assert.equal(finishes, 1);
  assert.deepEqual(car, finish);
  return car;
}

const fast = run(false), slow = run(true);
assert.equal(fast.count, 30);
assert.ok(slow.time > fast.time && slow.count < fast.count);
assert.deepEqual(run(false), fast, 'replay starts fresh');

for (const steer of [-1, 1]) {
  const car = newRun();
  let hit = false;
  for (let i = 0; i < 5 * hz && !hit; i++) {
    const before = car.speed;
    drive(car, 1 / hz, { steer, brake: false }, event => { if (event === 'bump') hit = true; });
    if (hit) assert.ok(car.speed < before && car.lateral * steer < 0, 'slow and rebound');
  }
  assert.ok(hit && Math.sign(car.side) === steer, 'hit the chosen verge');
}
console.log('Pebble Rally passed all 6 jumps, 30 stars, braking, both verges, finish and replay.');
