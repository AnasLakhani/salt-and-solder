// Makes saves at each stage of the game for screenshots and tests: node tools/mksaves.mjs
import fs from 'node:fs'; import { createRequire } from 'node:module';
const req = createRequire(import.meta.url); req('../web/js/data.js'); req('../web/js/sim.js'); const { SS } = globalThis, D = SS.data;
const made = {}, upTo = id => { const ids = D.UNLOCKS.map(u => u.id); return ids.slice(0, ids.indexOf(id) + 1); };
const wear = { c: ['mender', 'deckhand', 'rain', 'diver'], end: ['mender', 'deckhand', 'rain', 'diver', 'captain', 'pirate'] };      // a and b still have the wardrobe ahead of them
const stages = { a: ['hand1', 520, 3, { pack: 2, boots: 1 }, 170], b: ['dispGram', 2600, 5, { pack: 4, boots: 2, polish: 2, solder: 2, shelf: 1, crewPack: 1 }, 60], c: ['hand3', 9000, 7, { pack: 6, boots: 4, polish: 4, solder: 4, shelf: 2, crewPack: 2, crewBoots: 2, paint: 2, tide: 2 }, 260], end: ['hand4', 31000, 9, { pack: 8, boots: 6, polish: 6, solder: 5, shelf: 4, crewPack: 4, crewBoots: 4, paint: 4, tide: 3, quickTill: 3 }, 100] };
for (const [k, [last, money, level, up, time]] of Object.entries(stages)) {
  const base = SS.createSim({ seed: 7 }).serialize(), sim = SS.createSim({ seed: 7, save: { ...base, shifts: undefined, built: upTo(last), money, up, rep: { level, xp: 2 }, served: 40 * level, outfits: wear[k], outfit: k === 'c' ? 'diver' : k === 'end' ? 'captain' : 'mender', joy: { score: 88, n: 41 * level, glad: 31 * level, fine: 6 * level, fed: 3 * level, cross: level }, time, goals: { i: 99, n: 9, pads: 9, ms: null } } });
  for (let i = 0; i < 60 * 45; i++) sim.update(1 / 60, { x: 0, z: 0 });
  const s = sim.serialize(); s.joy.score = { a: 81, b: 88, c: 93, end: 96 }[k]; s.time = time; s.money = money; fs.writeFileSync(`tools/saves/${k}.json`, JSON.stringify({ v: 1, at: Date.now(), played: time, sim: s })); made[k] = s; console.log(k, 'built', s.built.length, 'birds', sim.state.customers.length, 'crew', sim.state.staff.length, 'goal:', sim.state.goal && sim.state.goal.text);
}
// variations: a minute before each new deck, and with the ferry about to come in
const put = (k, s, played) => { fs.writeFileSync(`tools/saves/${k}.json`, JSON.stringify({ v: 1, at: Date.now(), played, sim: s })); console.log(k); };
for (const [k, from, zone] of [['preB', 'b', 'zoneB'], ['preC', 'c', 'zoneC']]) { const ids = upTo(zone).slice(0, -1), cost = D.UNLOCKS.find(u => u.id === zone).cost, sim = SS.createSim({ seed: 7, save: { ...made[from], shifts: undefined, built: ids, money: Math.round(cost * 1.1), time: 60 } }); put(k, sim.serialize(), 60); }
for (const k of ['b', 'c']) put(k + 'Ferry', { ...made[k], ferryIn: 3, time: 70 }, 70);
