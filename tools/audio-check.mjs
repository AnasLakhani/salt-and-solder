// Paper check of the tune, and a safety check of the API without any Web Audio. Run: node tools/audio-check.mjs
import fs from 'node:fs'; import vm from 'node:vm';
for (const f of ['voice.js', 'audio.js']) vm.runInThisContext(fs.readFileSync(new URL('../web/js/' + f, import.meta.url), 'utf8'), { filename: f });
const { SONG, ORDER, TEMPO, RUSH, voicing } = SS.createAudio.score, NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const nm = m => NAMES[m % 12] + (Math.floor(m / 12) - 1), deg = ['1', 'b9', '9', 'b3', '3', '11', '#11', '5', 'b6', '6', 'b7', '7'];
const ROOT = { 'F/A': 5, 'C/E': 0, 'Bb/D': 10, 'Bb/F': 10, 'Gm/F': 7, 'C/Bb': 0, 'Eb/Bb': 3 };
let problems = 0; const bad = s => { problems++; console.log('  !! ' + s); };
for (const id in SONG) {
  const S = SONG[id]; console.log(`\n${id}  ${S.chords.map(c => c.map(x => x.name).join('>')).join(' | ')}`);
  let prev = 0, lo = 999, hi = 0, big = 0, steps = 0, moves = 0, strong = 0, ok = 0;
  for (const part of ['lead', 'high']) {
    if (S[part].length !== 8) bad(`${part} has ${S[part].length} bars`);
    console.log('  ' + part.padEnd(5) + S[part].map((bar, b) => {
      const sum = bar.reduce((a, e) => a + e.d, 0); if (sum !== 6) bad(`${part} bar ${b + 1} is ${sum} eighths long`);
      return bar.map(e => {
        if (!e.m) return '-';
        const cs = S.chords[b], ch = e.p >= 2 ? cs[cs.length - 1] : cs[0], root = ROOT[ch.name] ?? ch.pcs[0], k = (e.m - root + 120) % 12, inside = ch.pcs.includes(e.m % 12) || ch.colour === e.m % 12;
        if (part === 'lead') { if (prev) { const d = Math.abs(e.m - prev); moves++; if (d <= 2) steps++; if (d > big) big = d; if (d > 9) bad(`leap of ${d} into ${nm(e.m)} bar ${b + 1}`); } prev = e.m; lo = Math.min(lo, e.m); hi = Math.max(hi, e.m); }
        if (e.d >= 2) { strong++; if (inside) ok++; else if (![2, 5, 9, 11].includes(k)) bad(`${part} ${nm(e.m)} on ${ch.name} is a ${deg[k]}`); }
        // the two tunes together
        if (part === 'high') for (const l of S.lead[b]) if (l.m && l.p < e.p + e.d && e.p < l.p + l.d) { const iv = Math.abs(e.m - l.m) % 12, both = Math.min(l.p + l.d, e.p + e.d) - Math.max(l.p, e.p); if ((iv === 1 || iv === 11 || iv === 6) && both > 1) bad(`bar ${b + 1}: ${nm(e.m)} against ${nm(l.m)}`); }
        return `${nm(e.m)}(${deg[k]})`;
      }).join(' ');
    }).join(' | '));
  }
  // every held chord as the squeeze-box plays it
  let v = null; console.log('  pad  ' + S.chords.map(c => c.map(x => (v = voicing(v, x.pcs, 60)).map(nm).join('-')).join('>')).join(' | ')); console.log('  bass ' + S.chords.map(c => nm(c[0].bass) + '/' + nm(c[c.length - 1].alt)).join(' | '));
  console.log(`  range ${nm(lo)} to ${nm(hi)}, widest leap ${big}, ${Math.round(100 * steps / moves)}% of moves by step, ${ok}/${strong} notes of a beat or longer belong to their chord`);
}
const secs = t => ORDER.length * 8 * 3 * 60 / t;
console.log(`\norder ${ORDER.map(o => o[0]).join(' ')}\n${ORDER.length * 8} bars: ${secs(TEMPO).toFixed(1)} s at ${TEMPO}, ${secs(TEMPO * RUSH).toFixed(1)} s in a rush`);

// No audio at all, a blocked constructor, and rubbish arguments: nothing may throw
const poke = a => { for (const n of [...SS.createAudio.names, 'nope', undefined]) for (const o of [undefined, null, {}, { pitch: 0 }, { pitch: NaN, vol: -1, pan: 9 }, { pitch: 'x' }]) a.sfx(n, o); a.music(true); a.set(); a.set({ music: 2, sfx: NaN }); a.mood(); a.mood({ night: 5, rush: 1 }); a.suspend(true); a.suspend(false); a.unlock(); a.sfx('tap'); a.music(false); a.suspend(true); a.unlock(); return a.stats().state; };
console.log('no AudioContext:', poke(SS.createAudio()));
globalThis.AudioContext = class { constructor() { throw new Error('blocked'); } }; console.log('blocked AudioContext:', poke(SS.createAudio()));

// ---- a strict stand-in for Web Audio: refuses NaN, negative times and impossible ramps, and counts what is still connected
let open = 0; const fin = (...a) => { for (const x of a) if (typeof x !== 'number' || !Number.isFinite(x)) throw new Error('not a number: ' + a); };
class Param { constructor(v) { this._v = v; } get value() { return this._v; } set value(v) { fin(v); this._v = v; } setValueAtTime(v, t) { fin(v, t); if (t < 0) throw new Error('negative time'); this._v = v; return this; } linearRampToValueAtTime(v, t) { fin(v, t); this._v = v; return this; } exponentialRampToValueAtTime(v, t) { fin(v, t); if (!(v > 0) || !(this._v > 0)) throw new Error(`exponential ramp ${this._v} to ${v}`); this._v = v; return this; } setTargetAtTime(v, t, k) { fin(v, t, k); if (k < 0) throw new Error('negative time constant'); return this; } cancelScheduledValues(t) { fin(t); return this; } }
class Node_ { constructor() { for (const k of ['gain', 'frequency', 'detune', 'Q', 'pan', 'delayTime', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) this[k] = new Param(k === 'gain' || k === 'playbackRate' ? 1 : 0); this.out = 0; } connect(d) { if (!d) throw new Error('connect to nothing'); if (!this.out++) open++; return d; } disconnect() { if (this.out) open--; this.out = 0; } setPeriodicWave() {} start(t = 0) { fin(t); if (t < 0) throw new Error('start before zero'); this.t0 = t; } stop(t) { fin(t); if (t < this.t0) throw new Error('stops before it starts'); } }
class Fake { constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.destination = new Node_(); } startRendering() {} resume() { return Promise.resolve(); } createPeriodicWave() { return {}; } createBuffer(ch, n, r) { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { duration: n / r, length: n, getChannelData: i => d[i] }; } }
for (const k of ['Gain', 'BiquadFilter', 'Oscillator', 'BufferSource', 'StereoPanner', 'DynamicsCompressor', 'WaveShaper', 'Convolver', 'Delay']) Fake.prototype['create' + k] = () => new Node_();
function play(mood, secs, { seed = 3, during } = {}) {
  const c = new Fake(), a = SS.createAudio({ context: c, seed }), log = []; a.unlock(); const base = open; a.mood(mood); a.music(true);
  for (const k in a._dev.band) { const f = a._dev.band[k]; a._dev.band[k] = (t, m, ...r) => { log.push({ k, t, m, v: k === 'pad' || k === 'stab' ? r[0] : r[0], len: r[1], at: c.currentTime, sec: a._dev.song }); f(t, m, ...r); }; }
  let top = 0; for (let t = 0; t < secs; t += .06) { c.currentTime = t; during && during(a, t, c); a._dev.tick(); top = Math.max(top, a.stats().nodes); }
  const late = a.stats().late, st = a.stats(); a.music(false); for (let k = 0; k < 40; k++) { c.currentTime += .3; a._dev.tick(); } return { log, top, left: a.stats().nodes, leak: open - base, late, st };
}
console.log('\nplaying the whole loop'); const label = { kal: 'tune', box: 'tune', reed: 'tune', low: 'low', bass: 'bass', pad: 'pad' };
for (const [name, mood] of [['day', {}], ['night', { night: 1 }], ['rush', { rush: true }], ['lit', { lit: true }], ['lit rush night', { lit: true, rush: true, night: 1 }]]) {
  const { log, top, left, leak, late, st } = play(mood, 245), n = {}; for (const e of log) n[e.k] = (n[e.k] || 0) + 1;
  // melody notes that rub: a semitone or minor ninth held together for more than a beat, in the same octave or next door
  const notes = log.filter(e => ['kal', 'box', 'reed', 'low'].includes(e.k)).map(e => ({ ...e, end: e.t + (e.k === 'reed' ? e.len : .45) })), rubs = {};
  for (let i = 0; i < notes.length; i++) for (let j = i + 1; j < notes.length && notes[j].t < notes[i].end; j++) { const a = notes[i], b = notes[j], d = Math.abs(a.m - b.m), both = Math.min(a.end, b.end) - Math.max(a.t, b.t); if ((d === 1 || d === 13) && both > .3) { const k = nm(Math.min(a.m, b.m)) + '+' + nm(Math.max(a.m, b.m)); rubs[k] = (rubs[k] || 0) + 1; } }
  if (late || leak || left) bad(`${name}: late ${late}, leaked ${leak}, left ${left}`);
  console.log(`  ${name.padEnd(15)} ${(log.length / 245).toFixed(1)} notes a second, most nodes at once ${top}, still held after stopping ${left}/${leak}, tempo ${st.tempo.toFixed(1)}, semitone rubs ${JSON.stringify(rubs)}\n${' '.repeat(18)}${Object.entries(n).map(([k, v]) => k + ' ' + v).join(', ')}`);
}
// a five second freeze (a throttled tab): the clock runs on without us, then the timer comes back
const frozen = play({}, 40, { during: (a, t, c) => { c.shift = (c.shift || 0) + (Math.abs(t - 20.04) < .03 ? 5 : 0); c.currentTime = t + c.shift; } }), after = frozen.log.filter(e => e.at >= 25 && e.at < 25.12), stale = frozen.log.filter(e => e.t < e.at - .02);
console.log(`  after a 5 s freeze: ${after.length} notes in the first 120 ms, ${stale.length} played late, ${frozen.late} quietly dropped`); if (after.length > 8 || stale.length) bad('burst after a freeze');
// tempo ramps and bar-line changes
const ramp = []; play({}, 30, { during: (a, t) => { if (t > 8 && t < 8.07) a.mood({ rush: true }); const s = a.stats(); if (!ramp.length || ramp[ramp.length - 1] !== s.tempo) ramp.push(s.tempo); } }); console.log('  tempo into a rush: ' + ramp.map(x => x.toFixed(1)).join(' > '));
// every effect with every kind of argument against the strict context, then thirty at once
{ const c = new Fake(), a = SS.createAudio({ context: c, seed: 5 }), warn = console.warn; let warned = 0; console.warn = (...m) => { warned++; warn(...m); }; a.unlock(); a.mood({ night: 1 }); const base = open; let t = 0;
  for (const n of SS.createAudio.names) for (const o of [undefined, { pitch: .25 }, { pitch: 4, vol: 2, pan: -1, line: 'hurry' }, { pitch: 1.2, vol: .2, pan: .5, line: 'nope' }]) { c.currentTime = t += 7; a.sfx(n, o); a._dev.tick(); }
  t += 9; c.currentTime = t; a._dev.tick(); let most = 0; for (let f = 0; f < 60; f++) { c.currentTime = t += .016; for (let i = 0; i < 30; i++) a.sfx(SS.createAudio.names[(i + f) % SS.createAudio.names.length]); a._dev.tick(); most = Math.max(most, a.stats().nodes); }
  c.currentTime = t += 14; a._dev.tick(); console.warn = warn;   // the lighthouse sound rings for eleven seconds
  const s = a.stats(); console.log(`  effects: 30 a frame for a second peaks at ${most} nodes, ${s.nodes} left after`); if (warned || s.nodes || open - base > 0) bad(`effects: warnings ${warned}, nodes left ${s.nodes}, leaked ${open - base}`); }
console.log(problems ? `${problems} problems` : 'all checks clean'); process.exit(problems ? 1 : 0);
