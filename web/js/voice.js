/* Salt & Solder: what the birds say when they are kept waiting.
   No recordings: a small formant synthesiser. A buzzing throat and a breath of noise go through resonators that move the way a mouth does.
   SS.voice.say('please', 44100) -> { rate, data: Float32Array }, or SS.voice.start(...) and then .work(samples) until .done, a little at a time.
   Pure arithmetic, so it runs in Node as well. */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};

  // Each sound: ms, [first three resonances], voice, breath (through the mouth), hiss (at the teeth) and where that hiss sits, [centre, width].
  // `to` is where a gliding vowel ends up. `nose` opens the nasal passage. Stops are a silence, a burst and a puff.
  const V = (ms, f, o) => Object.assign({ ms, f, voice: 1, breath: 0, hiss: 0 }, o);
  const SOUND = {
    IY: V(130, [300, 2260, 3000]), IH: V(90, [410, 1920, 2560]), EH: V(110, [560, 1790, 2520]), AH: V(100, [660, 1250, 2550]), AA: V(140, [740, 1180, 2580]), AO: V(140, [610, 940, 2570]),
    ER: V(140, [470, 1290, 1620]), UW: V(130, [320, 1150, 2260]), AE: V(130, [690, 1700, 2460]),
    EY: V(170, [500, 1850, 2560], { to: [330, 2230, 2850] }), AY: V(190, [730, 1230, 2560], { to: [390, 2030, 2650] }), OW: V(190, [560, 1080, 2400], { to: [370, 830, 2350] }),
    W: V(65, [300, 640, 2200], { voice: .7 }), Y: V(55, [270, 2200, 3050], { voice: .75 }), R: V(65, [330, 1130, 1500], { voice: .75 }), L: V(65, [340, 1150, 2850], { voice: .7 }),
    M: V(75, [280, 1050, 2200], { voice: .55, nose: 1 }), N: V(70, [280, 1500, 2550], { voice: .55, nose: 1 }), NG: V(90, [280, 2050, 2650], { voice: .55, nose: 1 }),
    Z: V(80, [270, 1500, 2550], { voice: .42, hiss: .22, at: [5600, 1900] }), S: V(100, [300, 1500, 2550], { voice: 0, hiss: .62, at: [6000, 2000] }), HH: V(60, null, { voice: .04, breath: .55 }),
    P: V(0, [300, 900, 2300], { stop: [62, 9, 34], burst: [900, 1200, .5] }), T: V(0, [310, 1750, 2650], { stop: [55, 11, 38], burst: [4600, 2400, .75] }), K: V(0, [300, 1900, 2400], { stop: [58, 14, 42], burst: [2000, 900, .85] }),
    _: V(60, null, { voice: 0 }),
  };

  // Lines, sound by sound: NAME, or NAME:ms:pitch, or NAME:ms:pitch:pitch at the end of it. The pitch glides from one mark to the next.
  const LINES = {
    please: { text: 'Please hurry!', s: 'P L:60:300 IY:185:318:296 Z:85:290 HH:62:320 ER:165:372:366 IY:270:330:236' },
    hurry: { text: 'Hurry up!', s: 'HH:60:320 ER:140:338:330 IY:115:322:312 AH:180:392:300 P' },
    hello: { text: 'Hello?', s: 'HH:58:280 EH:105:290:286 L:75:282 OW:300:300:430' },
    come: { text: 'Come on!', s: 'K AH:120:308:304 M:85:302 AA:240:384:290 N:130:270:236' },
    wait: { text: 'I\u2019m waiting!', s: 'AY:150:318:312 M:75:312 W:75:320 EY:190:380:352 T:0:330 IH:95:312 NG:170:300:246' },
  };

  function plan(s) { // the line as a list of stretches with a start, an end and a shape for the mouth
    const out = [], marks = []; let t = .012;
    const list = s.split(' ').map(w => { const [n, ms, a, b] = w.split(':'), d = SOUND[n]; return { d, ms: +ms || d.ms, a: +a || 0, b: +b || 0 }; });
    list.forEach((p, i) => {
      const near = (list.slice(i + 1).find(q => q.d.f) || list.slice(0, i).reverse().find(q => q.d.f)).d, f = p.d.f || near.f, last = i === list.length - 1;
      const add = (ms, o) => { out.push(Object.assign({ t0: t, t1: t += ms / 1000, f, voice: 0, breath: 0, hiss: 0, nose: 0 }, o)); };
      if (p.d.stop) {
        const [shut, burst, puff] = p.d.stop, first = i === 0; add(first ? 12 : shut, { f: mix(out.length ? out[out.length - 1].f : f, f, .7), quick: 1 });
        add(burst, { hiss: p.d.burst[2] * (last ? .5 : 1), at: p.d.burst, quick: 1 }); add(last ? puff * 1.6 : puff, { f: mix(f, near.f, .55), breath: last ? .16 : .42, quick: 1 });
        return;
      }
      if (p.a) { marks.push([t + (p.b ? .2 : .5) * p.ms / 1000, p.a]); if (p.b) marks.push([t + .92 * p.ms / 1000, p.b]); }
      if (p.d.to) { add(p.ms * .42, { voice: 1 }); add(p.ms * .58, { f: p.d.to, voice: 1, glide: 1 }); } else add(p.ms, { voice: p.d.voice, breath: p.d.breath, hiss: p.d.hiss, at: p.d.at, nose: p.d.nose || 0 });
      if (last && p.d.voice) out[out.length - 1].fade = 1;
    });
    return { list: out, marks, len: t + .05 };
  }
  const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), ease = k => k * k * (3 - 2 * k);

  // o.size: how small the bird is (its resonances sit higher). o.pitch: how high it talks.
  function start(name, rate, o) {
    o = o || {}; const line = LINES[name], { list, marks, len } = plan(line.s), sr = rate || 44100, n = Math.ceil(len * sr), out = new Float32Array(n), size = o.size || 1.16, pitch = o.pitch || 1, STEP = Math.round(sr * .002);
    let seed = 7 + name.length * 131; const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };
    const res = () => ({ a: 1, b: 0, c: 0, y1: 0, y2: 0 }), tune = (r, f, w) => { const e = Math.exp(-Math.PI * w / sr); r.c = -e * e; r.b = 2 * e * Math.cos(2 * Math.PI * Math.min(f, sr * .47) / sr); r.a = 1 - r.b - r.c; };
    const run = (r, x) => { const y = r.a * x + r.b * r.y1 + r.c * r.y2; r.y2 = r.y1; r.y1 = y; return y; };
    const mouth = [res(), res(), res(), res(), res()], nose = res(), zero = { a: 1, b: 0, c: 0, x1: 0, x2: 0 }, teeth = res(), teeth2 = res();
    let i0 = 0, phase = 0, f0 = 300, wob = 1, tilt = 0, voice = 0, breath = 0, hiss = 0, target = [0, 0, 0], peak = 0, dc = 0, i = 0;
    const now = { f: [500, 1500, 2500], nose: 0 };
    const sample = () => {
      if (i % STEP === 0) {
        const t = i / sr; while (i0 < list.length - 1 && t >= list[i0].t1) i0++;
        const s = list[i0], p = list[i0 - 1], q = list[i0 + 1], L = s.t1 - s.t0; let f = s.f, open = s.nose;
        // the mouth starts for the next shape before this one is over, and arrives a little after
        const wide = (a, b) => b.glide ? .13 : a.quick || b.quick ? .034 : .062, w1 = p ? Math.min(wide(p, s), L * 1.5, (p.t1 - p.t0) * 1.6) : 0, w2 = q ? Math.min(wide(s, q), L * 1.5, (q.t1 - q.t0) * 1.6) : 0;
        if (p && t < s.t0 + w1 / 2) { const k = ease((t - s.t0) / w1 + .5); f = mix(p.f, s.f, k); open = p.nose + (s.nose - p.nose) * k; }
        if (q && t > s.t1 - w2 / 2) { const k = ease((t - s.t1) / w2 + .5); f = mix(f, q.f, k); open = open + (q.nose - open) * k; }
        now.f = f; now.nose = open; const fade = s.fade ? Math.min(1, Math.max(0, (s.t1 - t) / Math.min(.12, L * .6))) : 1;
        target = [s.voice * fade, s.breath + (s.voice > .3 ? .03 : 0) * fade, s.hiss * (s.fade ? fade : 1)];
        tune(mouth[0], f[0] * (1 + (size - 1) * .8), 62 + f[0] * .05 + 40 * open); tune(mouth[1], f[1] * size, 90 + 40 * open); tune(mouth[2], f[2] * size, 140 + 60 * open); tune(mouth[3], 3500 * size, 250); tune(mouth[4], 4550 * size, 330);
        tune(nose, 290 * size, 90); tune(zero, (290 + 330 * open) * size, 90); const g = 1 / zero.a; zero.B = -zero.b * g; zero.C = -zero.c * g; zero.A = g;
        if (s.at) { tune(teeth, s.at[0], s.at[1]); tune(teeth2, s.at[0] * 1.35, s.at[1] * 1.3); }
        let a = marks[0], b = marks[marks.length - 1]; if (t <= a[0]) f0 = a[1]; else if (t >= b[0]) f0 = b[1]; else for (let m = 1; m < marks.length; m++) if (t < marks[m][0]) { a = marks[m - 1]; b = marks[m]; f0 = a[1] + (b[1] - a[1]) * ease((t - a[0]) / (b[0] - a[0])); break; }
      }
      const quick = 1 - Math.exp(-1 / (sr * .0045)); voice += (target[0] - voice) * quick; breath += (target[1] - breath) * quick; hiss += (target[2] - hiss) * (target[2] > hiss ? 1 - Math.exp(-1 / (sr * .0012)) : quick);
      phase += f0 * pitch * wob / sr; if (phase >= 1) { phase -= 1; wob = 1 + noise() * .006; }
      const OQ = .64; let x = 0; if (phase < OQ) { const u = phase / OQ; x = 2 * u - 3 * u * u; } tilt += (x - tilt) * .62;                     // air through the throat: opens gently, shuts at once
      const air = noise(); let y = tilt * voice + air * breath * (phase < OQ || voice < .2 ? .3 : .1);
      const z = zero.A * y + zero.B * zero.x1 + zero.C * zero.x2; zero.x2 = zero.x1; zero.x1 = y; y = run(nose, z);
      for (const r of mouth) y = run(r, y);
      if (hiss > .001) { const h = noise(); y += (run(teeth, h) * .7 + run(teeth2, h) * .4) * hiss * .55; }
      dc += (y - dc) * .004; y -= dc; out[i] = y; const m = Math.abs(y); if (m > peak) peak = m;
    };
    const job = { rate: sr, data: out, done: false, work(count) {
      for (const end = Math.min(n, i + count); i < end; i++) sample(); if (i < n || job.done) return job.done;
      const edge = sr * .008; for (let k = 0; k < n; k++) out[k] *= .92 / (peak || 1) * Math.min(1, k / edge, (n - k) / (edge * 3)); return job.done = true;
    } };
    return job;
  }
  const say = (name, rate, o) => { const j = start(name, rate, o); j.work(Infinity); return j; };
  SS.voice = { LINES, start, say };
})();
