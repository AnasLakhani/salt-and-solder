// Run with node tools/city-test.mjs. Win with steering and braking inputs.
import assert from 'node:assert/strict';
import '../web/city/race.js';

const { newRace, step, finish } = globalThis.City;
const hz = 120, dt = 1 / hz;

function win(retake = false) {
  const car = newRace(), events = [];
  assert.equal(car.rank, 7);
  for (let frame = 0; frame < 60 * hz && !car.done; frame++) {
    // Change lanes twice to clear the two cars in the middle lanes.
    const t = frame / hz;
    const turn = t >= 8 && t < 8.4 ? -1 : t >= 16 && t < 16.4 ? 1 : 0;
    const previous = car.rank, count = events.length, alreadyLed = car.winCue;
    // One short brake after taking the lead lets the runner-up pass us again.
    const brake = retake && t >= 34 && t < 34.3;
    step(car, dt, turn, brake, event => events.push([event, frame + 1, car.rank]));
    const rank = 1 + car.rivals.filter(other => other.s > car.s).length;
    assert.equal(car.rank, rank);
    if (rank < previous) {
      assert.deepEqual(events[count], [rank === 1 && !alreadyLed ? 'first' : 'pass', frame + 1, rank],
        'announce each pass on the tick the cars cross');
    } else if (!car.done) assert.equal(events.length, count);
  }
  const expected = ['pass', 'pass', 'pass', 'pass', 'pass', 'first'];
  if (retake) expected.push('pass');
  assert.deepEqual(events.map(([name]) => name), [...expected, 'finish']);
  assert.ok(car.done && car.rank === 1 && car.winCue);
  assert.equal(car.s, finish);
  const frozen = structuredClone(car);
  step(car, dt, -1, true, assert.fail);
  assert.deepEqual(car, frozen);
  return { car, events };
}

const result = win();
assert.deepEqual(win(), result, 'fixed-step replay must reproduce the race and every event tick');
assert.ok(win(true).car.time > result.car.time);

for (const turn of [-1, 1]) {
  const car = newRace(), hits = [];
  const start = car.x;
  for (let tick = 0; tick < 3 * hz; tick++) {
    step(car, dt, turn, true, event => {
      assert.equal(event, 'contact');
      assert.ok(car.vx * turn < 0, 'rebound from the barrier');
      hits.push(tick);
    });
    assert.ok(Math.abs(car.x) <= 7.16);
    assert.ok(car.v >= 12 && car.v < 25, 'brake without dropping below cruising speed');
  }
  assert.ok((car.x - start) * turn > 0 && hits.length >= 2);
  assert.ok(hits.every((tick, i) => !i || tick - hits[i - 1] >= .48 * hz), 'contact cooldown');
}

// Isolate a side impact with too little clearance between a rival and the wall.
for (const side of [-1, 1]) {
  const car = newRace();
  car.x = side * 7;
  const rival = car.rivals.find(other => other.x === side * 6);
  rival.s = car.s;
  const events = [];
  step(car, dt, 0, false, event => events.push(event));
  assert.ok(events.includes('contact') && Math.abs(car.x) <= 7.16);
  assert.ok(Math.abs(car.x - rival.x) >= 2.05, 'cars separate inside the wall');
}

// Staying in the starting lane must stop us driving through the next rival.
const car = newRace();
let bumped = false;
for (let i = 0; i < 20 * hz && !bumped; i++) {
  const speed = car.v;
  step(car, dt, 0, false, event => { if (event === 'contact') bumped = true; });
  if (bumped) {
    const leader = car.rivals.find(other => other.x === car.x);
    assert.ok(car.v < speed && car.v <= leader.v);
    assert.ok(Math.abs(leader.s - car.s - 4.53) < 1e-8);
  }
}
assert.ok(bumped);
console.log('City race passed steering, braking, collisions, overtakes, first place, finish and replay.');
