/* Salt & Solder: every sound in the game, synthesised live with Web Audio. No samples, no downloads.

   const audio = SS.createAudio();
   audio.unlock()                      call from a user gesture (safe to call on every tap)
   audio.sfx(name, {pitch, vol, pan})  pitch is a ratio, 1 = as written. "pick" and "coin" land on the notes of the tune's scale, and a rising run of picks
                                       always steps up. Tonal sounds (mend, level, goal...) move by fourths, fifths and octaves only, so they stay in key.
                                       vol under .4 means somebody else's work: it never holds up or outranks a louder sound of the same name
   audio.music(on)                     fades in and out, keeps its place
   audio.set({music, sfx})             0..1 each, either may be left out. The sea and the gulls follow sfx
   audio.mood({night, rush, lit})      any subset, cheap enough to call every frame. Heard from the next bar line
   audio.hush(bool)                    paused: the band plays on softly, as if from the next room
   audio.suspend(bool)                 soft fade, then the whole audio clock stops (UI clicks too); false carries on from the same beat
   audio.stats()                       for tests

   SS.createAudio({context: new OfflineAudioContext(...), seed}) renders without a clock: call audio._dev.tick() yourself (see dev/audio.html). */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};

  // ------------------------------------------------------------------------------------------------ the tune
  // "Low Water Waltz". B flat major, 3/4. Eight bars a section; the number is a length in eighths, "-" is a rest.
  // `high` is the music-box line that joins once the lighthouse is lit. Chords: ^ = major seventh, 4 = suspended,
  // _ = bass an octave down, a>b = b arrives on beat two.
  const TEMPO = 108, RUSH = 1.08, SWING = .565;
  const SONG = {
    A: { // the question: a dropped fourth and a step up, passed down the scale, then again from the fourth
      chords: 'Bb F/A Gm7 C/E Eb^ Bb/D Cm7 F4>F7',
      lead: 'D5:3 A4:1 Bb4:2 | C5:3 G4:1 A4:2 | Bb4:2 D5:2 F5:2 | E5:4 D5:2 | G5:3 D5:1 Eb5:2 | F5:3 C5:1 D5:2 | Eb5:2 C5:2 Bb4:2 | C5:4 -:2',
      high: 'F5:4 G5:2 | A5:6 | Bb5:4 A5:2 | G5:6 | Bb5:4 C6:2 | D6:6 | C6:4 Bb5:2 | -:2 A5:4' },
    A2: { // the answer: a flat-seven stumble in bar four, then home
      chords: 'Bb F/A Gm7 Ab Eb^ Bb/D F7 Bb',
      lead: 'D5:3 A4:1 Bb4:2 | C5:3 G4:1 A4:2 | Bb4:2 D5:2 G5:2 | F5:4 Eb5:2 | G5:3 D5:1 Eb5:2 | F5:3 C5:1 D5:2 | Eb5:2 C5:2 A4:2 | Bb4:4 -:2',
      high: 'F5:4 G5:2 | A5:6 | Bb5:6 | C6:6 | Bb5:4 C6:2 | D6:6 | C6:2 Eb6:2 C6:2 | D6:6' },
    A3: { // the question again, with busy hands
      chords: 'Bb F/A Gm7 C/E Eb^ Bb/D Cm7 F4>F7',
      lead: 'D5:1 C5:1 D5:1 A4:1 Bb4:2 | C5:1 Bb4:1 C5:1 G4:1 A4:2 | Bb4:1 C5:1 D5:2 F5:2 | E5:3 F5:1 D5:2 | G5:1 F5:1 G5:1 D5:1 Eb5:2 | F5:1 Eb5:1 F5:1 C5:1 D5:2 | Eb5:1 D5:1 C5:2 Bb4:2 | C5:4 -:2',
      high: 'F5:4 G5:2 | A5:6 | Bb5:4 A5:2 | G5:6 | Bb5:4 C6:2 | D6:6 | C6:4 Bb5:2 | -:2 A5:4' },
    B: { // three waves, each reaching further up the beach; the third turns minor and slides back
      chords: 'Cm7 F7 Dm7 Gm7 Eb^ Ebm6 Bb/F F4>F7',
      lead: 'G4:1 Bb4:1 C5:2 Eb5:2 | D5:4 C5:2 | A4:1 C5:1 D5:2 F5:2 | G5:4 D5:2 | Bb4:1 D5:1 Eb5:2 G5:2 | Bb5:4 Gb5:2 | F5:2 D5:2 C5:2 | Bb4:2 C5:4',
      high: '-:6 | -:2 A5:1 C6:1 Eb6:2 | -:6 | -:2 Bb5:1 D6:1 F6:2 | -:6 | -:4 Eb6:2 | D6:2 Bb5:2 A5:2 | G5:2 A5:4' },
    C: { // fog: the tune waits a beat before it speaks, and the bass walks down underneath
      chords: 'Gm7 Gm/F C/E Eb^_ Dm7_ Gm7 Cm7 F4>F7',
      lead: '-:2 G4:2 D5:2 | C5:3 D5:1 Bb4:2 | -:2 G4:2 E5:2 | D5:3 Eb5:1 Bb4:2 | -:2 A4:2 F5:2 | D5:3 C5:1 Bb4:2 | Eb5:2 D5:2 C5:2 | C5:2 F5:4',
      high: 'D6:2 -:4 | -:6 | E6:2 -:4 | -:6 | F6:2 -:4 | -:6 | C6:2 Bb5:2 G5:2 | -:2 A5:4' },
    D: { // slack water: scraps of the question, mostly echo
      chords: 'Bb Bb Eb/Bb Eb/Bb Gm7 Eb^_ Cm7 F4',
      lead: 'D5:3 A4:1 Bb4:2 | -:6 | G5:3 D5:1 Eb5:2 | -:6 | F5:6 | D5:6 | Bb4:2 C5:2 Eb5:2 | C5:6',
      high: '-:6 | -:2 F5:1 Bb5:1 D6:2 | -:6 | -:2 G5:1 Bb5:1 Eb6:2 | -:6 | -:6 | -:6 | -:6' },
    E: { // ripples over a held note, then four chords sliding down the slipway together
      chords: 'Bb C/Bb Eb/Bb Bb Ab Gm7 Gb^ F4>F7',
      lead: 'F4:1 Bb4:1 D5:1 F5:1 D5:2 | G4:1 C5:1 E5:1 G5:1 E5:2 | Bb4:1 Eb5:1 G5:1 Bb5:1 G5:2 | F5:4 D5:2 | Eb5:3 C5:1 Eb5:2 | D5:3 Bb4:1 D5:2 | Db5:3 Bb4:1 Db5:2 | C5:6',
      high: '-:6 | -:6 | -:6 | -:2 D6:1 C6:1 Bb5:2 | -:1 C6:1 Ab5:1 -:3 | -:1 Bb5:1 G5:1 -:3 | -:1 Bb5:1 Gb5:1 -:3 | -:2 F5:1 A5:1 C6:2' },
  };
  // Section, who leads (kal = thumb piano, box = music box, reed = squeeze-box), and how many hands are playing (0..3). 144 bars, four minutes.
  const ORDER = [
    ['A', 'kal', 1], ['A2', 'kal', 2], ['B', 'kal', 2], ['A2', 'box', 3], ['C', 'reed', 1], ['E', 'kal', 2],
    ['A3', 'kal', 2], ['A2', 'reed', 3], ['D', 'box', 0], ['B', 'reed', 2], ['C', 'kal', 1], ['A', 'box', 2],
    ['A2', 'kal', 3], ['E', 'box', 2], ['B', 'kal', 3], ['A3', 'kal', 3], ['A2', 'box', 3], ['D', 'kal', 0],
  ];
  // bass note, the three notes the squeeze-box holds, and the colour that joins when the lighthouse is lit
  const CHORDS = {
    'Bb': 'Bb2 Bb D F C', 'F/A': 'A2 F A C G', 'Gm7': 'G2 G Bb D F', 'C/E': 'E2 C E G D', 'Eb^': 'Eb3 Eb G Bb D', 'Bb/D': 'D3 Bb D F C',
    'Cm7': 'C3 C Eb G Bb', 'F4': 'F2 F Bb C Eb', 'F7': 'F2 F A C Eb', 'Ab': 'Ab2 Ab C Eb Bb', 'Dm7': 'D3 D F A C', 'Ebm6': 'Eb3 Eb Gb Bb C',
    'Bb/F': 'F2 Bb D F C', 'Gm/F': 'F2 G Bb D F', 'C/Bb': 'Bb2 C E G D', 'Eb/Bb': 'Bb2 Eb G Bb F', 'Gb^': 'Gb2 Gb Bb Db F',
  };

  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pc = s => (STEP[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? 11 : 0)) % 12;
  const midi = s => 12 * (+s.slice(-1) + 1) + STEP[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const mod = (a, n) => ((a % n) + n) % n;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const num = (x, d) => typeof x === 'number' && x === x && Math.abs(x) !== Infinity ? x : d;

  const readChord = s => {
    const low = s.endsWith('_'), a = CHORDS[low ? s.slice(0, -1) : s].split(' '), bass = midi(a[0]) - (low ? 12 : 0), pcs = a.slice(1, 4).map(pc);
    let alt = bass + mod(pcs[2] - bass, 12); if (alt === bass) alt = bass + 7; if (alt > 51 || alt - bass > 7) alt -= 12; // a second bass note, close by
    return { name: s, bass, alt: alt < 38 ? alt + 12 : alt, pcs, colour: pc(a[4]) };
  };
  const readLine = s => s.split('|').map(bar => { let p = 0; return bar.trim().split(/\s+/).map(x => { const [n, d] = x.split(':'), e = { p, d: +d, m: n === '-' ? 0 : midi(n), n }; p += +d; return e; }); });
  for (const k in SONG) { const s = SONG[k]; s.chords = s.chords.split(' ').map(x => x.split('>').map(readChord)); s.lead = readLine(s.lead); s.high = readLine(s.high); }

  const SCALE = [10, 0, 2, 3, 5, 7, 9]; // B flat major
  const above = m => { do m++; while (!SCALE.includes(mod(m, 12))); return m; };
  const under = (m, pcs, a, b) => { for (let k = a; k <= b; k++) if (pcs.includes(mod(m - k, 12))) return m - k; return 0; }; // a chord note a..b semitones below

  // Close three-note voicing that moves as little as possible from the last one
  function voicing(prev, pcs, mid) {
    let best = null, cost = 1e9;
    for (let r = 0; r < 3; r++) for (let a = mid - 11; a <= mid + 3; a++) {
      if (mod(a, 12) !== pcs[r]) continue;
      const b = a + (mod(pcs[(r + 1) % 3] - a, 12) || 12), c = b + (mod(pcs[(r + 2) % 3] - b, 12) || 12);
      const k = (prev ? Math.abs(a - prev[0]) + Math.abs(b - prev[1]) + Math.abs(c - prev[2]) : 0) + Math.abs(b - mid) * .6;
      if (k < cost) { cost = k; best = [a, b, c]; }
    }
    return best;
  }

  // ------------------------------------------------------------------------------------------------ sound effect rules
  // name: [shortest gap in seconds, how many may queue up behind it, priority 0..4, level, reverb send, music duck, duck seconds]
  const RULES = {
    step: [.085, 0, 0, .19, .04], pick: [.05, 3, 1, .3, .14], drop: [.065, 2, 1, .34, .06], mend: [.12, 1, 1, .3, .2], spark: [.12, 0, 0, .28, .05],
    till: [.16, 1, 2, .3, .14], coin: [.045, 4, 1, .24, .1], spend: [.09, 0, 0, .17, .05], build: [.35, 1, 3, .42, .2, .72, .9], deck: [1.2, 0, 3, .5, .14, .7, 1.4],
    hire: [.6, 0, 3, .3, .26, .7, .7], level: [.8, 0, 3, .36, .26, .55, 1.4], goal: [.3, 0, 3, .32, .22, .75, .4], bottle: [.25, 0, 2, .3, .24], boost: [.4, 0, 2, .3, .22, .75, .5],
    ferry: [2.5, 0, 2, .3, .5, .7, 1.8], gull: [.9, 0, 1, .12, .7], happy: [.14, 1, 0, .2, .12], sad: [.22, 1, 0, .2, .12], hurry: [1.3, 0, 2, .3, .1, .78, .8], full: [.35, 0, 1, .4, .05],
    tap: [.05, 0, 2, .3, .04], open: [.1, 0, 2, .3, .06], close: [.1, 0, 2, .3, .06], postcard: [.5, 0, 3, .3, .22], relight: [4, 0, 4, .6, .34, .3, 4.2],
  };
  const TONAL = 'mend till build hire level goal bottle boost postcard relight'.split(' '), KIN = [-24, -19, -17, -12, -7, -5, 0, 5, 7, 12, 17, 19, 24]; // these move by fourths, fifths and octaves only, so they always sit in the tune's key
  const CROWD = [7, 11, 15, 20, 99]; // a sound is skipped when this many are already ringing, by priority

  SS.createAudio = function (opt) {
    opt = opt || {};
    const G = globalThis, doc = G.document;
    const want = { music: false, held: false, vol: { music: .7, sfx: .8 }, night: 0, rush: false, lit: false };
    let c = null, N = null, W = null, offline = false, tries = 0, timer = 0, wall = 0, askedAt = -1e9, warned = false, early = null; const last = {};
    const live = []; let nodes = 0, made = 0, late = 0, peakNodes = 0;
    let seed = (opt.seed == null ? Math.random() * 4294967296 : opt.seed) >>> 0;
    const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const about = (x, k) => x * (1 + (rnd() * 2 - 1) * k), any = a => a[rnd() * a.length | 0];
    const clock = () => G.performance ? G.performance.now() : Date.now();

    // ---------------------------------------------------------------------------------------------- nodes
    // A voice is one note or one effect: every node it owns is dropped by sweep() once its last source has stopped.
    const own = (v, n) => { if (v) { v.n.push(n); nodes++; made++; } return n; };
    const gain = (v, x) => { const g = c.createGain(); g.gain.value = x; return own(v, g); };
    const filt = (v, type, f, q) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return own(v, b); };
    const panner = (v, x) => { if (!c.createStereoPanner) return gain(v, 1); const p = c.createStereoPanner(); p.pan.value = clamp(x, -1, 1); return own(v, p); };
    const osc = (v, w, f, t, end, cents) => {
      const o = c.createOscillator(); if (typeof w === 'string') o.type = w; else o.setPeriodicWave(w);
      o.frequency.value = f; if (cents) o.detune.value = cents; o.start(t); o.stop(end); if (end > v.end) v.end = end; return own(v, o);
    };
    const noise = (v, buf, t, end, rate) => {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true; if (rate) s.playbackRate.value = rate;
      s.start(t, rnd() * buf.duration * .9); s.stop(end); if (end > v.end) v.end = end; return own(v, s);
    };
    function voice(dest, vol, pan, send) {
      const v = { n: [], end: 0, fx: false, out: null }; v.out = gain(v, vol);
      let o = v.out; if (pan) { o = panner(v, pan); v.out.connect(o); }
      o.connect(dest); if (send) { const s = gain(v, send); o.connect(s); s.connect(N.sSend); }
      live.push(v); return v;
    }
    function sweep(t) {
      if (nodes > peakNodes) peakNodes = nodes;
      for (let i = live.length - 1; i >= 0; i--) if (live[i].end < t - .06) {
        const v = live[i]; for (const n of v.n) { try { n.disconnect(); } catch (e) { /* already gone */ } }
        nodes -= v.n.length; live[i] = live[live.length - 1]; live.pop();
      }
    }

    // ---------------------------------------------------------------------------------------------- building blocks
    // One decaying partial. o: a attack, from/glide pitch at the start as a ratio, to/slide pitch at the end, wave, cents, into
    function tone(v, t, f, vol, tau, o) {
      o = o || {}; const a = o.a || .002, end = t + a + tau * 7, s = osc(v, o.wave || 'sine', f, t, end, o.cents), g = gain(v, 0);
      if (o.from) { s.frequency.setValueAtTime(f * o.from, t); s.frequency.exponentialRampToValueAtTime(f, t + (o.glide || .03)); }
      if (o.to) { s.frequency.setValueAtTime(f, t); s.frequency.exponentialRampToValueAtTime(f * o.to, t + (o.slide || tau * 3)); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setTargetAtTime(0, t + a, tau);
      s.connect(g); g.connect(o.into || v.out); return s;
    }
    // A breath of filtered noise that swells for `a` and is gone after `len`
    function hiss(v, t, len, o) {
      const s = noise(v, o.buf || W.white, t, t + len + .03, o.rate), f = filt(v, o.type || 'bandpass', o.f, o.q == null ? .8 : o.q), g = gain(v, 0), a = o.a || .002;
      if (o.to) { f.frequency.setValueAtTime(o.f, t); f.frequency.exponentialRampToValueAtTime(o.to, t + len); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.vol, t + a); g.gain.setTargetAtTime(0, t + a, Math.max(.002, (len - a) / 4.5)); g.gain.linearRampToValueAtTime(0, t + len + .02);
      s.connect(f); f.connect(g); g.connect(o.into || v.out);
    }
    // Knuckles on timber: a short body note that sags into place, its first overtone, and the contact click
    function knock(v, t, f, vol, tau, into) {
      tone(v, t, f, vol, tau, { from: 1.2, glide: .014, into });
      tone(v, t, f * 2.68, vol * .3, tau * .45, { into });
      hiss(v, t, .016, { f: Math.min(4200, 900 + f * 2.2), vol: vol * .4, into });
    }
    // A plucked metal tongue on a wooden box. The second oscillator bends the first for a few milliseconds: that is the "tink"
    function pluck(v, t, f, vol, tau, tink, o) {
      o = o || {}; const fm = Math.min(9000, f * (o.ratio || 5.43)), g = gain(v, 0), m = gain(v, 0), end = t + .1 + tau * 5.6, s = osc(v, W.tine, f, t, end), k = osc(v, 'sine', fm, t, t + .26);
      m.gain.setValueAtTime(fm * tink, t); m.gain.setTargetAtTime(0, t, .03);
      if (o.from) { s.frequency.setValueAtTime(f * o.from, t); s.frequency.exponentialRampToValueAtTime(f, t + (o.glide || .045)); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .003); g.gain.setTargetAtTime(vol * .46, t + .003, .045); g.gain.setTargetAtTime(0, t + .1, tau);
      k.connect(m); m.connect(s.frequency); s.connect(g); g.connect(o.into || v.out);
    }
    const ting = (v, t, f, vol, tau, into) => { tone(v, t, f, vol, tau, { into }); tone(v, t, f * 2.76, vol * .26, tau * .34, { into }); tone(v, t, f * 5.4, vol * .07, tau * .12, { into }); };
    // A held chord of soft paired notes that opens and fades
    function glow(v, t, notes, vol, a, len, wide, bright) {
      const lp = filt(v, 'lowpass', bright || 1800, .3), g = gain(v, 0), k = vol / Math.sqrt(notes.length * 2);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + a); g.gain.setTargetAtTime(0, t + Math.max(a, len * .42), len * .13); g.gain.linearRampToValueAtTime(0, t + len);
      lp.connect(g); g.connect(v.out);
      notes.forEach((m, i) => { const p = panner(v, wide * (i % 2 ? 1 : -1) * (i + 1) / notes.length); p.connect(lp); for (const d of [-5, 6]) osc(v, W.soft, hz(m), t, t + len + .02, d).connect(p); });
    }

    // ---------------------------------------------------------------------------------------------- the effects
    const said = {}, lines = SS.voice ? Object.keys(SS.voice.LINES) : []; // spoken lines are worked out bit by bit in the quiet moments after the sound comes on
    const rehearse = n => { for (const k of lines) { const j = said[k] || (said[k] = SS.voice.start(k, 32000)); if (!j.done) { j.work(n); return; } } };
    let foot = false; const picks = { s: 0, n: 0, t: -9 }, spent = { n: 0, t: -9 };
    // Nearest note of the tune's five-note scale, counted from a root. With `run`, every rise in pitch is a real step up, however small
    function climb(root, five, p, t, run) {
      const s = 12 * Math.log2(p), at = i => 12 * Math.floor(i / 5) + five[mod(i, 5)]; let n = 0;
      for (let i = -5; i < 11; i++) if (Math.abs(at(i) - s) < Math.abs(at(n) - s) - 1e-6) n = i;
      if (run) { if (t - run.t < 2.5 && s > run.s + .02 && n <= run.n) n = run.n + 1; n = Math.min(n, 9); run.s = s; run.n = n; run.t = t; }
      return hz(root + at(n));
    }
    const FX = {
      step(v, t, p) { foot = !foot; const f = about(foot ? 372 : 338, .05) * p; tone(v, t, f, 1, .013, { from: 1.25, glide: .012 }); hiss(v, t, .014, { f: 1500, vol: .5 }); },
      pick(v, t, p, quiet) { const f = climb(70, [0, 2, 4, 7, 9], p, t, quiet ? null : picks); pluck(v, t, f, 1, .1, .34, { from: .8 }); tone(v, t, 880, .16, .008); },
      drop(v, t, p) { knock(v, t, about(214, .04) * p, 1, .03); hiss(v, t, .06, { type: 'lowpass', f: 420, vol: .5 }); },
      mend(v, t, p) { const [a, b, d] = any([[77, 82, 86], [74, 79, 82], [77, 84, 89]]); pluck(v, t, hz(a) * p, .8, .12, .34); pluck(v, t + .1, hz(b) * p, 1, .24, .3); pluck(v, t + .112, hz(d) * p, .55, .24, .2); },
      spark(v, t, p) { hiss(v, t, about(.15, .25), { buf: W.crackle, f: 4300 * p, q: .6, vol: 1.6, a: .01, rate: about(1, .2) }); hiss(v, t, .1, { f: 5200 * p, q: 1.2, vol: .22, a: .02 }); },
      till(v, t, p) { // a small brass pair, then the drawer runs out on its wooden slide and stops
        const [a, b] = any([[86, 82], [89, 84], [86, 82], [84, 79]]); ting(v, t, hz(a) * p, .6, .15); ting(v, t + .075, hz(b) * p, .75, .22);
        hiss(v, t + .07, .12, { f: 620, to: 1100, q: 1.4, vol: .4, a: .05 }); knock(v, t + .185, 176 * p, .85, .035); knock(v, t + .205, 415 * p, .25, .016);
      },
      coin(v, t, p) { const f = climb(84, [0, 2, 5, 7, 10], p, t); tone(v, t, f, .6, .05); tone(v, t, f * 1.506, .55, .07); tone(v, t, f * 2.83, .26, .024); },
      spend(v, t, p) { // creeps upwards for as long as the coins keep pouring
        spent.n = t - spent.t < .4 ? Math.min(spent.n + 1, 30) : 0; spent.t = t;
        for (let i = 0; i < 2; i++) { const u = t + i * about(.046, .16), f = about(980 + spent.n * 17, .05) * p; tone(v, u, f, .8, .012); tone(v, u, f * 2.31, .24, .006); }
      },
      build(v, t, p) {
        knock(v, t, 430 * p, .55, .022); knock(v, t + .12, 455 * p, .6, .022); knock(v, t + .27, 330 * p, 1, .04); hiss(v, t + .27, .09, { type: 'lowpass', f: 380, vol: .5 });
        [58, 65, 70, 74, 77].forEach((m, i) => pluck(v, t + .36 + i * .026, hz(m) * p, .42, .34, .22)); glow(v, t + .34, [58, 65, 72, 74], .5, .16, 1.15, .6);
      },
      deck(v, t, p) { // ten planks, left to right, and a last push with the boot
        for (let i = 0; i < 10; i++) {
          const u = t + i * .124 + rnd() * .018, f = (138 + i * 15) * p, side = panner(v, -.7 + i * .155); side.connect(v.out);
          tone(v, u, f, .75, .038, { from: 1.25, glide: .02, into: side }); tone(v, u, f * 2.6, .26, .02, { into: side }); hiss(v, u, .03, { f: 1100 + i * 60, vol: .3, into: side });
        }
        knock(v, t + 1.36, 98 * p, 1, .07); hiss(v, t + 1.36, .16, { type: 'lowpass', f: 300, vol: .7 });
      },
      hire(v, t, p) { whistle(v, t, [[932.3, .11], [1174.7, .11], [1046.5, .26]], .8, p); },
      level(v, t, p) {
        [70, 74, 77, 79, 82, 86].forEach((m, i) => pluck(v, t + i * .068, hz(m) * p, .5 + i * .05, .2, .26));
        [77, 82, 86].forEach((m, i) => pluck(v, t + .5 + i * .014, hz(m) * p, .6, .42, .22)); glow(v, t + .2, [58, 65, 70, 72, 74], .8, .3, 1.7, .7); ting(v, t + .5, hz(89) * p, .2, .35);
      },
      goal(v, t, p) { pluck(v, t, hz(82) * p, .7, .12, .3); pluck(v, t + .07, hz(86) * p, .8, .14, .24); pluck(v, t + .14, hz(89) * p, .75, .24, .18); ting(v, t + .14, hz(82) * p, .22, .3); },
      bottle(v, t, p) {
        [[430, .062], [590, .055], [760, .05]].forEach(([f, d], i) => tone(v, t + i * .085, f * p, .8 - i * .14, d * .55, { to: 1.9, slide: d, a: .008 }));
        ting(v, t + .26, 1396.9 * p, .34, .26); ting(v, t + .33, 1864.7 * p, .16, .2);
      },
      boost(v, t, p) { hiss(v, t, .5, { f: 340 * p, to: 2600 * p, q: 1.1, vol: 1.1, a: .3 }); [74, 77, 79, 82, 84, 86].forEach((m, i) => pluck(v, t + .16 + i * .05, hz(m) * p, .3 + i * .05, .13, .18)); },
      ferry(v, t, p) { horn(v, t, [174.6, 233.1], .75, 1, p); horn(v, t + .92, [130.8, 174.6], 1.15, .9, p); },
      gull(v, t, p) { let u = t; for (let i = 0, n = 3 + (rnd() * 2 | 0); i < n; i++) { cry(v, u, about(1180, .04) * p, i ? .22 : .34, 1 - i * .2); u += i ? .27 : .43; } },
      happy(v, t, p) { p *= about(1, .05); tone(v, t, 1250 * p, .8, .022, { to: 1.45, slide: .06, a: .008 }); tone(v, t + .085, 1480 * p, 1, .026, { to: 1.5, slide: .075, a: .008 }); },
      hurry(v, t, p, quiet, o) { // a bird with something to say: a made-up voice, see voice.js
        const line = said[o.line] || said.please; if (!line || !line.done) return; if (!line.buf) { line.buf = c.createBuffer(1, line.data.length, line.rate); line.buf.getChannelData(0).set(line.data); }
        const s = c.createBufferSource(), body = filt(v, 'highpass', 190, .7), end = t + line.buf.duration / p; s.buffer = line.buf; s.playbackRate.value = p; own(v, s).connect(body); body.connect(v.out); s.start(t); if (end > v.end) v.end = end;
      },
      sad(v, t, p) { p *= about(1, .04); tone(v, t, 1080 * p, 1, .06, { to: .62, slide: .24, a: .014 }); tone(v, t, 2160 * p, .12, .03, { to: .62, slide: .24, a: .014 }); },
      full(v, t, p) { for (const [u, f] of [[0, 158], [.115, 141]]) { tone(v, t + u, f * p, 1, .034, { from: 1.2, glide: .016 }); tone(v, t + u, f * 2.4 * p, .34, .018); hiss(v, t + u, .04, { type: 'lowpass', f: 520, vol: .5 }); } },
      tap(v, t, p) { knock(v, t, 640 * p, .9, .014); },
      open(v, t, p) { knock(v, t, 470 * p, .75, .016); knock(v, t + .058, 700 * p, .9, .016); },
      close(v, t, p) { knock(v, t, 700 * p, .75, .016); knock(v, t + .058, 440 * p, .9, .02); },
      postcard(v, t, p) { hiss(v, t, .15, { f: 1500, to: 2700, q: .9, vol: .55, a: .07 }); hiss(v, t + .13, .16, { f: 2500, to: 1100, q: .9, vol: .45, a: .04 }); ting(v, t + .27, 698.5 * p, .8, .42); ting(v, t + .285, 1046.5 * p, .34, .36); },
      relight(v, t, p) {
        // the big switch
        tone(v, t, 74 * p, 1.1, .1, { from: 1.7, glide: .05 }); knock(v, t, 190 * p, .5, .04); hiss(v, t, .22, { type: 'lowpass', f: 300, vol: .8 }); knock(v, t + .075, 520 * p, .3, .018);
        // the lamp warms up
        const a = t + .28, b = t + 2.1, lp = filt(v, 'lowpass', 150, 1.4), g = gain(v, 0); lp.connect(g); g.connect(v.out);
        lp.frequency.setValueAtTime(150, a); lp.frequency.exponentialRampToValueAtTime(1500, b); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.1, a + .5); g.gain.linearRampToValueAtTime(.34, b); g.gain.setTargetAtTime(0, b, .14);
        for (const [f, d] of [[58.27, -6], [58.27, 7], [87.31, 0]]) { const o = osc(v, W.reed, f * p, a, b + .9, d); o.frequency.setValueAtTime(f * p, a); o.frequency.exponentialRampToValueAtTime(f * 2 * p, b); o.connect(lp); }
        hiss(v, a + .5, 1.45, { f: 500, to: 2400, q: 1.6, vol: .12, a: 1.2 });
        // and the light goes out across the water
        glow(v, b - .04, [46, 53, 58, 62, 65, 70, 72, 74], 1.5, .4, 3.4, .9, 2200); ting(v, b, hz(70) * p, .5, .9);
        [77, 82, 84, 86, 89, 94].forEach((m, i) => { const s = panner(v, i % 2 ? .6 : -.6); s.connect(v.out); pluck(v, b + .1 + i * .13, hz(m) * p, .3 - i * .025, .4, .14, { into: s }); });
      },
    };
    // Lips and breath: one gliding tone with a little air around it
    function whistle(v, t, notes, vol, p) {
      const len = notes.reduce((a, x) => a + x[1], 0), end = t + len + .14, s = osc(v, 'sine', notes[0][0] * p, t, end), g = gain(v, 0), air = noise(v, W.white, t, end), bp = filt(v, 'bandpass', notes[0][0] * p, 9), ag = gain(v, .32);
      const lfo = osc(v, 'sine', 6.2, t, end), lg = gain(v, 0); lg.gain.setValueAtTime(0, t + len - notes[notes.length - 1][1] * .6); lg.gain.linearRampToValueAtTime(14, end); lfo.connect(lg); lg.connect(s.frequency);
      let u = t; g.gain.setValueAtTime(0, t);
      notes.forEach(([f, d], i) => {
        for (const q of [s.frequency, bp.frequency]) { q.setValueAtTime(f * p * (i ? 1 : .9), u); q.exponentialRampToValueAtTime(f * p, u + .035); if (i < notes.length - 1) { q.setValueAtTime(f * p, u + d - .022); q.exponentialRampToValueAtTime(notes[i + 1][0] * p, u + d); } }
        g.gain.linearRampToValueAtTime(vol, u + .03); g.gain.linearRampToValueAtTime(vol * .8, u + d - .03); g.gain.linearRampToValueAtTime(i < notes.length - 1 ? vol * .25 : 0, u + d + (i < notes.length - 1 ? 0 : .09)); u += d;
      });
      s.connect(g); air.connect(bp); bp.connect(ag); ag.connect(g); g.connect(v.out);
    }
    // Two pipes over warm steam, well down the harbour
    function horn(v, t, fs, len, vol, p) {
      const end = t + len + .4, lp = filt(v, 'lowpass', 260, .5), g = gain(v, 0); lp.connect(g); g.connect(v.out);
      lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(760, t + .16); lp.frequency.setTargetAtTime(480, t + .2, .3);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * .5, t + .1); g.gain.linearRampToValueAtTime(vol * .42, t + len - .1); g.gain.setTargetAtTime(0, t + len - .1, .06);
      for (const f of fs) for (const d of [-4, 5]) { const o = osc(v, W.reed, f * p, t, end, d); o.frequency.setValueAtTime(f * p * .965, t); o.frequency.exponentialRampToValueAtTime(f * p, t + .12); o.frequency.setValueAtTime(f * p, t + len - .12); o.frequency.exponentialRampToValueAtTime(f * p * .975, end); o.connect(lp); }
      hiss(v, t, len, { f: 1300, q: .5, vol: vol * .05, a: .08 });
    }
    function cry(v, t, f, len, vol) {
      const o = osc(v, W.reed, f, t, t + len + .05), bp = filt(v, 'bandpass', 1650, 1.6), g = gain(v, 0);
      o.frequency.setValueAtTime(f * .74, t); o.frequency.exponentialRampToValueAtTime(f, t + len * .22); o.frequency.setValueAtTime(f, t + len * .4); o.frequency.exponentialRampToValueAtTime(f * .68, t + len);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * .25); g.gain.linearRampToValueAtTime(vol * .6, t + len * .6); g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(bp); bp.connect(g); g.connect(v.out);
    }

    // ---------------------------------------------------------------------------------------------- the band
    const ring = m => .32 * Math.pow(440 / hz(m), .42);
    const BAND = {
      kal(t, m, vol) { pluck(voice(N.kal, 1), t, hz(m), vol, ring(m), .3 * vol + .1); },
      low(t, m, vol) { pluck(voice(N.low, 1), t, hz(m), vol, ring(m) * .8, .3); },
      box(t, m, vol) { pluck(voice(N.box, 1), t, hz(m), vol, ring(m) * 1.7, .2, { ratio: 6.27 }); },
      reed(t, m, vol, len) {
        const v = voice(N.reed, 1), f = hz(m), end = t + len + .3, lp = filt(v, 'lowpass', 900, .4), g = gain(v, 0), wob = gain(v, 0);
        lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(2700, t + .09); lp.frequency.setTargetAtTime(1900, t + .1, .3);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .045); g.gain.linearRampToValueAtTime(vol * .74, t + Math.max(.1, len * .8)); g.gain.setTargetAtTime(0, t + Math.max(.1, len * .93), .045);
        const l = osc(v, 'sine', 5.1, t, end); wob.gain.setValueAtTime(0, t + .2); wob.gain.linearRampToValueAtTime(len > .5 ? f * .0045 : 0, t + .55); l.connect(wob);
        for (const d of [-4, 4]) { const o = osc(v, W.reed, f, t, end, d); o.frequency.setValueAtTime(f * .985, t); o.frequency.exponentialRampToValueAtTime(f, t + .05); wob.connect(o.frequency); o.connect(lp); }
        lp.connect(g); g.connect(v.out);
      },
      // The squeeze-box: every note is a pair of reeds that do not quite agree, left and right. Bellows open one bar and close the next
      pad(t, notes, vol, len, push, bright) {
        const v = voice(N.pad, 1), lp = filt(v, 'lowpass', bright, .4), g = gain(v, 0), l = panner(v, -.45), r = panner(v, .45), k = vol / Math.sqrt(notes.length * 2), a = push ? .62 : 1, b = push ? 1 : .6;
        lp.frequency.setValueAtTime(bright * (.55 + .4 * a), t); lp.frequency.linearRampToValueAtTime(bright * (.55 + .4 * b), t + len);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k * a, t + .16); g.gain.linearRampToValueAtTime(k * b, t + len); g.gain.linearRampToValueAtTime(0, t + len + .24);
        for (const m of notes) { osc(v, W.reed, hz(m), t, t + len + .26, -6).connect(l); osc(v, W.reed, hz(m), t, t + len + .26, 7).connect(r); }
        l.connect(lp); r.connect(lp); lp.connect(g); g.connect(v.out);
      },
      stab(t, notes, vol, len) {
        const v = voice(N.stab, 1), lp = filt(v, 'lowpass', 1700, .4), g = gain(v, 0), k = vol / Math.sqrt(notes.length);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + .025); g.gain.setTargetAtTime(k * .5, t + .03, .06); g.gain.setTargetAtTime(0, t + len, .035);
        for (const m of notes) osc(v, W.reed, hz(m), t, t + len + .26).connect(lp); lp.connect(g); g.connect(v.out);
      },
      bass(t, m, vol, len) {
        const v = voice(N.bass, 1), f = hz(m), o = osc(v, W.bass, f, t, t + len + .32), lp = filt(v, 'lowpass', f * 3, .5), g = gain(v, 0);
        o.frequency.setValueAtTime(f * 1.014, t); o.frequency.setTargetAtTime(f, t, .022); lp.frequency.setValueAtTime(Math.min(1500, f * 10), t); lp.frequency.setTargetAtTime(f * 3, t, .07);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.setTargetAtTime(vol * .55, t + .006, .07); g.gain.setTargetAtTime(vol * .2, t + .2, .4); g.gain.setTargetAtTime(0, t + len, .045);
        o.connect(lp); lp.connect(g); g.connect(v.out);
      },
      brush(t, vol, len) { hiss(voice(N.brush, 1), t, len, { f: about(3300, .1), to: 2300, q: .6, vol, a: len * .35 }); },
      block(t, f, vol) { const v = voice(N.block, 1); tone(v, t, f, vol, .02, { from: 1.12, glide: .01 }); tone(v, t, f * 2.42, vol * .3, .009); },
      buoy(t, vol) { // a bell on a float, hit by whatever the swell sends it
        const v = voice(N.buoy, 1), hit = (u, k) => [[.5, .3, 1.7], [1, 1, 1.1], [1.189, .42, .8], [1.5, .2, .7], [2, .45, .5], [2.66, .16, .3]].forEach(([r, a, q]) => tone(v, u, 392 * r, vol * a * k, q, { a: .004 }));
        hit(t, 1); hit(t + about(.62, .1), .55); if (rnd() < .5) hit(t + about(1.5, .1), .35);
      },
    };

    // ---------------------------------------------------------------------------------------------- the player
    const song = { on: false, i: 0, bar: 0, pass: 0, next: 0, tempo: TEMPO, lead: 'kal', nite: false, chord: null, bars: 0, buoy: -1 };
    const due = []; // notes written but not yet handed to the audio thread, in time order
    function writeBar(t0) {
      const [id, first, hands] = ORDER[song.i], S = SONG[id], b = song.bar, rush = want.rush, lit = want.lit, night = want.night;
      if (b === 0) { song.lead = song.pass && rnd() < .35 ? any(['kal', 'box', 'reed']) : first; song.buoy = id === 'D' ? 1 : rnd() < .3 ? S.chords.findIndex(x => x[0].pcs.includes(7) && x[0].pcs.includes(10)) : -1; }
      if (b % 4 === 0) song.nite = night > (song.nite ? .4 : .55); // the night band takes over between phrases
      song.tempo += clamp(TEMPO * (rush ? RUSH : 1) * (1 - .05 * night) - song.tempo, -2.4, 2.4);
      const nite = song.nite, h = nite ? Math.min(1, hands) : hands, beat = 60 / song.tempo, swing = rush ? .54 : SWING, arc = [.9, .94, .98, 1, 1.05, 1.03, .97, .9][b];
      const add = (t, f) => due.push({ t, f }), at = (p, loose) => t0 + beat * ((p >> 1) + (p & 1 ? swing : 0)) + (rnd() - .5) * 2 * (loose == null ? .006 : loose);
      const lean = [0, .965, 2.012]; // the wonk: the band leans into beat two and is late for beat three

      // held chords
      S.chords[b].forEach((ch, k, all) => {
        const v = song.chord = voicing(song.chord, ch.pcs, nite ? 56 : 60), t = t0 + (k ? beat : 0), len = beat * (all.length > 1 ? k ? 2 : 1 : 3), notes = v.slice();
        if (lit) { let x = v[2] + 2; while (mod(x, 12) !== ch.colour) x++; notes.push(x > 71 ? x - 12 : x); if (h > 1) notes.push(v[0] - 12 < 46 ? v[1] + 12 : v[0] - 12); }
        add(t, () => BAND.pad(t, notes, (h ? .92 : .8) * (lit ? 1.12 : 1) * (nite ? .85 : 1), len, b % 2 === 0, nite ? 1050 : lit ? 2100 : 1600));
      });
      const ch = S.chords[b][0], end = S.chords[b][S.chords[b].length - 1], v = song.chord, say = (S.lead[b].length > 4);
      // pah, pah
      if (h > 1 && !nite) for (const k of [1, 2]) { const t = t0 + beat * lean[k] + rnd() * .006, x = (k === 2 && rnd() < .25 ? .6 : 1) * (h > 2 ? 1 : .75) * arc; add(t, () => BAND.stab(t, v, x, .13)); }

      // bass
      if (rush) for (let p = 0; p < 6; p++) { const t = at(p, .003), m = p % 2 ? ch.bass : p === 0 ? ch.bass : p === 2 ? end.alt : end.bass, x = (p === 0 ? 1 : p % 2 ? .42 : .66) * (nite ? .75 : 1); add(t, () => BAND.bass(t, m, x, beat * .4)); }
      else {
        const t = at(0, .004), long = !h || nite ? 2.7 : 1.6; add(t, () => BAND.bass(t, ch.bass, nite ? .85 : 1, beat * long));
        if (h && !nite && (b === 7 || rnd() < .62)) { const u = t0 + beat * lean[2], m = end.alt; add(u, () => BAND.bass(u, m, .62, beat * .8)); }
        else if (h && !nite) { const u = at(5), m = ch.bass; add(u, () => BAND.bass(u, m, .4, beat * .35)); }
      }

      // low tongues, broken chords
      if (h === 1 || h === 3 || (h === 2 && b % 4 === 3)) {
        const pat = nite ? [[2, 0], [4, 2]] : say ? [[2, 0], [4, 1]] : any([[[1, 0], [2, 1], [3, 2], [5, 1]], [[1, 0], [2, 2], [4, 1], [5, 2]], [[2, 0], [3, 1], [4, 2], [5, 1]]]);
        for (const [p, k] of pat) { const t = at(p, .008), x = about(.8, .15) * arc; add(t, () => BAND.low(t, v[k], x)); }
      }

      // the tune
      const lead = nite && song.lead !== 'box' ? 'kal' : song.lead, up = lead === 'box' && !nite ? 12 : nite && lead === 'kal' ? -12 : 0, soft = nite ? .82 : 1;
      for (const e of S.lead[b]) if (e.m) {
        const t = at(e.p, .007), x = arc * soft * about(e.p === 0 ? 1 : e.d === 1 ? .76 : .88, .07), len = e.d * beat / 2, tones = (e.p >= 2 ? end : ch).pcs, m = e.m + up;
        add(t, () => BAND[lead](t, m, x, len));
        if (nite && lead === 'kal') add(t, () => BAND.box(t + .012, e.m, x * .7)); // a glint of it further up, so small speakers still hear the tune
        if (h > 2 && e.d > 1) { const o = under(m, tones, 3, 9); if (o) add(t, () => BAND[lead](t + .01, o, x * .42, len)); }
        if (lead !== 'reed' && e.d > 1) { // small ornaments, never the same twice
          const r = rnd();
          if (r < .1) { const g = above(m); add(t - .075, () => BAND[lead](t - .075, g, x * .42)); }
          else if (r < .19) { const g = under(m, tones, 2, 9); if (g) add(t - .06, () => BAND[lead](t - .06, g, x * .45)); }
          else if (r < .27 && e.d > 2) { const u = at(e.p + 2); add(u, () => BAND[lead](u, m, x * .36)); }
        }
        if (e.d > 3 && h && rnd() < .4) { const g = under(m, tones, 2, 9), u = at(Math.min(5, e.p + 3)); if (g) add(u, () => BAND.low(u, g, x * .7)); }
      }

      // the bright line, once the light is on
      if (lit) for (const e of S.high[b]) if (e.m) {
        const t = at(e.p, .006), who = lead === 'box' ? 'kal' : 'box', x = about(e.d === 1 ? .62 : .78, .08) * (nite ? .5 : 1) * arc, tones = (e.p >= 2 ? end : ch).pcs; add(t, () => BAND[who](t, e.m, x));
        if (e.d > 3 && !nite) { let m = e.m; for (const p of [e.p + 2, e.p + 3]) if (p < 6) { m = under(m, tones, 3, 7) || m; const q = m, u = at(p); add(u, () => BAND[who](u, q, x * .45)); } }
      }

      // brushes and blocks
      if (rush) for (let p = 0; p < 6; p++) { const t = at(p, .002), x = (p === 0 ? 1.7 : p === 3 ? 1.35 : .75) * (nite ? .5 : 1); add(t, () => BAND.block(t, p % 3 ? 740 : 560, x)); if (p % 2 === 0) add(t, () => BAND.brush(t, p ? .8 : .5, .09)); }
      else if (h && !nite) {
        const a = at(0); add(a, () => BAND.brush(a, .5, beat * .7));
        for (const k of [1, 2]) { const t = t0 + beat * lean[k]; add(t, () => BAND.brush(t, k === 1 ? .9 : .6, .1)); if (h > 1) add(t, () => BAND.block(t, k === 1 ? 600 : 690, k === 1 ? .6 : .38)); }
        if (h > 1 && rnd() < .3) { const t = at(5); add(t, () => BAND.block(t, 780, .26)); }
      }
      if (b === song.buoy || (id === 'D' && b === 5)) { const t = at(3, .15); add(t, () => BAND.buoy(t, id === 'D' ? 1 : .6)); }

      due.sort((x, y) => x.t - y.t);
      if (Math.abs(N.lag - beat * 1.5) > .003) { N.lag = beat * 1.5; N.delay.delayTime.setTargetAtTime(N.lag, t0, 1.6); }
      const wet = clamp((id === 'D' ? .34 : .15) + night * .3, 0, .55); ease('echo', N.echo.gain, wet, .8);
      song.next = t0 + beat * 3; song.bars++;
      if (++song.bar > 7) { song.bar = 0; if (++song.i >= ORDER.length) { song.i = 0; song.pass++; } }
    }

    // ---------------------------------------------------------------------------------------------- the graph
    function rig() {
      const sr = c.sampleRate, wave = a => { const re = new Float32Array(a.length + 1), im = new Float32Array(a.length + 1); a.forEach((x, i) => { im[i + 1] = x; }); return c.createPeriodicWave(re, im); };
      const buffer = (ch, len, fill) => { const b = c.createBuffer(ch, Math.max(1, len | 0), sr); for (let i = 0; i < ch; i++) fill(b.getChannelData(i)); return b; };
      W = {
        tine: wave([1, .17, .1, .05, .02]), soft: wave([1, .34, .16, .08, .04]), bass: wave([1, .55, .34, .16, .09, .05]), reed: wave([1, .6, .5, .3, .26, .13, .11, .06, .05]),
        white: buffer(1, sr * 1.5, d => { let m = 0; for (let i = 0; i < d.length; i++) m += d[i] = rnd() * 2 - 1; m /= d.length; for (let i = 0; i < d.length; i++) d[i] -= m; }),
        crackle: buffer(1, sr * .8, d => { for (let i = 0; i < d.length; i++) d[i] = rnd() < .011 ? (rnd() * 2 - 1) : 0; }),
        sea: buffer(1, sr * 5, d => { // soft-edged noise whose end folds into its start, so the loop has no seam
          const f = sr * .5 | 0, n = d.length, x = new Float32Array(n + f); let a = 0, b = 0, m = 0;
          for (let i = 0; i < n + f; i++) { const w = rnd() * 2 - 1; a += (w - a) * .05; b += (w - b) * .35; x[i] = a * 2.2 + b * .5; }
          for (let i = 0; i < n; i++) m += d[i] = i < f ? x[i] * Math.sqrt(i / f) + x[n + i] * Math.sqrt(1 - i / f) : x[i];
          for (let i = 0; i < n; i++) d[i] -= m / n;
        }),
      };
      N = { lag: 0 };
      const link = (...a) => { for (let i = 1; i < a.length; i++) a[i - 1].connect(a[i]); return a[0]; };
      // out: rumble filter, gentle compressor (its built-in make-up gain taken off again), and a soft lid that nothing can get past
      const comp = c.createDynamicsCompressor(), lid = c.createWaveShaper(), curve = new Float32Array(4097);
      comp.threshold.value = -15; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .18;
      for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 3, a = Math.abs(x); curve[i] = Math.sign(x) * (a < .6 ? a : .6 + .27 * Math.tanh((a - .6) / .27)); }
      lid.curve = curve; N.mix = gain(null, 1); N.fade = gain(null, 1); N.trim = gain(null, .5 / 3);
      link(N.mix, filt(null, 'highpass', 32, .6), comp, N.fade, N.trim, lid, c.destination);
      // room: a small boathouse, darker as it dies away
      const conv = c.createConvolver(); conv.normalize = false;
      conv.buffer = buffer(2, sr * 1.5, d => { let y = 0, e = 0, m = 0; const n = d.length; for (let i = 0; i < n; i++) { const t = i / n; y += (rnd() * 2 - 1 - y) * (.5 - .4 * Math.sqrt(t)); d[i] = y * Math.exp(-6.2 * t) * Math.min(1, i / (sr * .008)); m += d[i]; } m /= n; for (let i = 0; i < n; i++) { d[i] -= m * Math.exp(-6.2 * i / n); e += d[i] * d[i]; } e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e; });
      N.mSend = gain(null, 0); N.sSend = gain(null, 0); N.mSend.connect(conv); N.sSend.connect(conv); link(conv, filt(null, 'highpass', 160, .5), gain(null, .8), N.mix);
      // music and its echo
      N.music = gain(null, 0); N.shade = filt(null, 'lowpass', 9500, .3); N.duck = gain(null, 1); link(N.music, N.shade, N.duck, N.mix);
      N.echo = gain(null, .15); N.delay = c.createDelay(2); N.lag = 90 / TEMPO; N.delay.delayTime.value = N.lag; const back = gain(null, .36), dull = filt(null, 'lowpass', 1700, .3);
      link(N.echo, N.delay, dull, back, N.delay); dull.connect(N.music);
      const seat = (k, level, pan, room, echo) => { const g = N[k] = gain(null, level), p = panner(null, pan); g.connect(p); p.connect(N.music); if (room) { const s = gain(null, room); p.connect(s); s.connect(N.mSend); } if (echo) p.connect(N.echo); };
      seat('kal', .2, .08, .2, true); seat('box', .1, .3, .32, true); seat('reed', .085, -.1, .22, true); seat('low', .07, -.32, .2, false); seat('pad', .068, 0, .16, false); seat('stab', .05, -.12, .12, false);
      seat('bass', .24, 0, .03, false); seat('brush', .085, .28, .1, false); seat('block', .15, -.36, .18, false); seat('buoy', .03, .55, .9, false);
      N.sfx = gain(null, 0); N.sfx.connect(N.mix);
      // the sea: one long noise, a low swell and a thin line of foam, each breathing at its own pace
      N.sea = gain(null, 0); N.sea.connect(N.mix); N.far = gain(null, 0); N.far.connect(N.mix);
      const s = c.createBufferSource(); s.buffer = W.sea; s.loop = true;
      for (const [type, f, q, level, depth, rate, pan] of [['lowpass', 420, .4, .5, .3, .083, -.3], ['bandpass', 1900, .5, .2, .16, .127, .35]]) {
        const a = filt(null, type, f, q), g = gain(null, level), l = c.createOscillator(), d = gain(null, depth); l.frequency.value = rate; l.connect(d); d.connect(g.gain); link(s, a, g, panner(null, pan), N.sea); l.start();
      }
      s.start(); N.gull = 9 + rnd() * 14;
    }
    // Move a level towards a value, but only when it has really changed
    const eased = {};
    function ease(key, param, x, tau) {
      if (eased[key] != null && Math.abs(eased[key] - x) < Math.abs(x) * .012 + 1e-5) return;
      const cut = eased[key] == null; eased[key] = x; if (cut) { param.value = x; param.setValueAtTime(x, c.currentTime); } else param.setTargetAtTime(x, c.currentTime, tau);
    }
    function levels() {
      const n = want.night, m = want.music ? Math.pow(want.vol.music, 1.35) * 2.1 * (1 - .22 * n) * (want.hush ? .42 : 1) : 0, s = Math.pow(want.vol.sfx, 1.5) * 1.1, tau = want.music ? .12 : .2;
      if (eased.music == null) eased.music = eased.mSend = 0; // always fade the band in
      ease('music', N.music.gain, m, tau); ease('mSend', N.mSend.gain, m * (1 + .5 * n), tau); ease('shade', N.shade.frequency, 9500 * Math.pow(.46, n) * (want.hush ? .11 : 1), want.hush ? .12 : .4);
      ease('sfx', N.sfx.gain, s, .03); ease('sSend', N.sSend.gain, s, .03); ease('sea', N.sea.gain, s * .055 * (1 - .15 * n) * (want.hush ? .4 : 1), .4); ease('far', N.far.gain, s, .1);
    }
    function duck(to, len) { const g = N.duck.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, .05); g.setTargetAtTime(1, t + len, .35); }

    // ---------------------------------------------------------------------------------------------- the clock
    const running = () => offline || c.state === 'running';
    const wake = () => { try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* not allowed yet */ } };
    function tick() {
      if (!N || !running()) return;
      const t = c.currentTime, w = clock(), hidden = !offline && doc && doc.hidden, ahead = offline ? .25 : clamp((w - wall) * .0017, hidden ? 1.7 : .25, 2.4); wall = w; // look further ahead when the browser slows our timer
      sweep(t); levels(); rehearse(offline ? 1e6 : 2600);
      const play = want.music && want.vol.music > .001;
      if (play && !song.on) { song.on = true; song.bar = 0; song.next = t + .15; due.length = 0; } else if (!play && song.on) { song.on = false; due.length = 0; }
      if (song.on) {
        while (due.length && due[0].t < t - .015) { due.shift(); late++; } // too late to play: leave it out, never catch up in a burst
        if (song.next < t) song.next = t + .1;                             // we were away for a while: carry on with the next bar
        while (song.next < t + ahead + .1) writeBar(song.next);
        while (due.length && due[0].t < t + ahead) due.shift().f();
      }
      if (t > N.gull) { N.gull = t + 28 + rnd() * 45; if (want.night < .6 && want.vol.sfx > .001 && !hidden) { const v = voice(N.far, .016, rnd() * 1.6 - .8, .03); FX.gull(v, t + .05, about(.92, .08)); } }
    }
    function loop() { clearTimeout(timer); if (want.held) return; timer = setTimeout(loop, 60); try { tick(); } catch (e) { fail(e); } }
    function fail(e) { if (!warned && G.console) { warned = true; console.warn('audio:', e && e.message || e); } }

    // ---------------------------------------------------------------------------------------------- the public part
    // Nothing in here may ever throw: no sound is always better than no game.
    const safe = f => (...a) => { try { return f(...a); } catch (e) { fail(e); } };
    const api = {
      unlock: safe(() => {
        if (!N) {
          if (tries > 3) return; tries++;
          const AC = G.AudioContext || G.webkitAudioContext; if (!opt.context && !AC) return;
          try { c = opt.context || new AC({ latencyHint: 'interactive' }); } catch (e) { c = null; return; }
          offline = typeof c.startRendering === 'function'; rig(); levels(); wall = clock();
          if (!offline && doc) doc.addEventListener('visibilitychange', () => { if (want.held || !N) return; if (!doc.hidden && !running()) wake(); try { tick(); } catch (e) { fail(e); } });
          if (!offline && G.addEventListener) for (const e of ['pointerup', 'touchend', 'keydown']) G.addEventListener(e, () => { if (!want.held && c.state !== 'running' && c.state !== 'closed') wake(); }, { capture: true, passive: true }); // a phone call or a locked screen can stop the sound: the next tap brings it back
          if (!offline) loop();
        }
        if (offline || want.held || c.state === 'running' || c.state === 'closed') return;
        askedAt = clock(); wake(); const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); // older phones want a sound inside the tap
        if (early && clock() - early.at < 400) api.sfx(early.name, early.o); early = null;
      }),
      sfx: safe((name, o) => {
        const R = RULES[name]; if (R && !N && !want.held) early = { name, o, at: clock() }; if (!R || !N || want.held || want.vol.sfx < .001 || !(running() || clock() - askedAt < 700)) return;
        o = o || {}; const now = c.currentTime, [gap, queue, order, level, send, dip, dipLen] = R, vol = clamp(num(o.vol, 1), 0, 2); if (vol < .01) return;
        const quiet = vol < .4, lane = quiet ? name + '~' : name, rank = quiet ? 0 : order; // quiet ones are somebody else's work: they never hold up or outrank the player's own
        let p = num(o.pitch, 1); p = clamp(p > 0 ? p : 1, .25, 4); if (TONAL.includes(name)) { const s = 12 * Math.log2(p); p = Math.pow(2, KIN.reduce((a, x) => Math.abs(x - s) < Math.abs(a - s) ? x : a, 0) / 12); }
        let t = Math.max(now + .004, num(o.at, 0)); const free = (last[lane] == null ? -9 : last[lane]) + gap;
        if (t < free) { if (free - t > queue * gap + 1e-6) return; t = free; }
        let crowd = 0; for (const v of live) if (v.fx && v.end > now) crowd++; if (crowd >= CROWD[rank] || (rank < 3 && nodes > 460)) return;
        last[lane] = t; const v = voice(N.sfx, level * vol / (1 + crowd * .07), clamp(num(o.pan, 0), -1, 1), send); v.fx = true;
        FX[name](v, t, p, quiet, o); if (dip && vol >= .4) duck(1 - (1 - dip) * Math.min(1, vol), dipLen);
        if (name === 'relight' && song.on) { due.length = 0; song.i = song.bar = 0; song.next = t + 4.9; } // the band holds its breath, then starts the tune again from the top
      }),
      music: safe(on => { want.music = !!on; if (N) levels(); }),
      set: safe(o => { if (!o) return; for (const k of ['music', 'sfx']) want.vol[k] = clamp(num(o[k], want.vol[k]), 0, 1); if (N) levels(); }),
      mood: safe(o => { if (!o) return; want.night = clamp(num(o.night, want.night), 0, 1); if (o.rush != null) want.rush = !!o.rush; if (o.lit != null) want.lit = !!o.lit; }),
      hush: safe(on => { want.hush = !!on; if (N) levels(); }),
      suspend: safe(on => {
        on = !!on; if (on === want.held) return; want.held = on; if (!N || offline) return; const g = N.fade.gain, t = c.currentTime; g.cancelScheduledValues(t);
        if (on) { g.setTargetAtTime(0, t, .035); clearTimeout(timer); setTimeout(() => { if (want.held) { try { const p = c.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) { fail(e); } } }, 180); }
        else { g.setTargetAtTime(1, t, .06); askedAt = clock(); wake(); wall = clock(); loop(); }
      }),
      stats: () => ({ state: c ? c.state : 'locked', time: c ? c.currentTime : 0, voices: live.length, nodes, peakNodes, made, late, queued: due.length, section: ORDER[song.i][0], bar: song.bar, bars: song.bars, tempo: song.tempo, lead: song.lead, night: song.nite }),
      _dev: { tick, song, graph: () => N, band: BAND },
    };
    return api;
  };
  SS.createAudio.names = Object.keys(RULES);
  SS.createAudio.score = { SONG, ORDER, TEMPO, RUSH, voicing };
})();
