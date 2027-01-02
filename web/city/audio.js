/* Original engine, traction motor, wet tires and passing effects. No downloads.
   The sound graph starts on a user gesture such as Start race or Sound. */
(() => {
  const City = globalThis.City = globalThis.City || {};
  const unit = x => Math.max(0, Math.min(1, x));

  City.createAudio = () => {
    let ctx, master, exhaust, motor, drive, whine, spray, tires, gust, wind, pan, knock;
    let enabled = false, audible = false, tailUntil = 0, suspendTimer;

    function gain(output, value) {
      const node = ctx.createGain();
      node.gain.value = value;
      node.connect(output);
      return node;
    }
    function band(source, output, hz, q) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hz;
      f.Q.value = q;
      source.connect(f);
      f.connect(output);
      return f.frequency;
    }
    function oscillator(output, hz, harmonics) {
      const o = ctx.createOscillator();
      o.frequency.value = hz;
      o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics)));
      o.connect(output);
      o.start();
      return o.frequency;
    }

    function build() {
      master = gain(ctx.destination, 0);
      // The combustion pulse has strong firing harmonics and uneven banks.
      // A slightly irregular idle keeps it from sounding like a steady tone.
      drive = gain(master, .14);
      exhaust = oscillator(drive, 50, [0,.47,.28,.18,1,.09,.14,.16,.61,.13,.12,.16,.31,.08,.07,.04,.15]);
      const flutter = gain(exhaust, .43);
      oscillator(flutter, 12.7, [0,1,.19,.34,.06]);
      whine = gain(master, .012);
      motor = oscillator(whine, 412, [0,1,.19,.075]);

      // A continuous stochastic spray, filtered separately for tread, intake,
      // short tire impacts and the pressure wave of a car passing alongside.
      const noise = ctx.createBufferSource();
      noise.buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noise.buffer.getChannelData(0);
      let seed = 7769;
      for (let i = 0; i < data.length; i++) {
        seed = Math.imul(1664525, seed) + 1013904223 | 0;
        data[i] = seed / 2147483648;
      }
      noise.loop = true;
      spray = gain(master, .09);
      tires = band(noise, spray, 2800, .92);
      band(noise, gain(master, .16), 181, .82);
      knock = gain(master, 0);
      band(noise, knock, 260, .65);
      pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      pan.connect(master);
      gust = gain(pan, 0);
      wind = band(noise, gust, 920, .84);
      band(noise, gust, 260, 1.4);
      noise.start();
    }

    function setAudible(on) {
      if (on === audible) return;
      audible = on;
      master.gain.setTargetAtTime(on ? .34 : 0, ctx.currentTime, on ? .028 : .012);
    }

    function setEnabled(on) {
      clearTimeout(suspendTimer);
      if (!on) {
        enabled = false;
        reset();
        if (ctx) suspendTimer = setTimeout(() => {
          if (!enabled) ctx.suspend().catch(() => {});
        }, 120);
        return false;
      }
      try {
        if (!ctx) {
          const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
          if (!Context) return false;
          ctx = new Context({latencyHint: 'interactive'});
          build();
        }
        if (ctx.state !== 'running') ctx.resume().catch(() => {});
        enabled = true;
        return true;
      } catch {
        // A missing or restricted audio device must never prevent a race.
        ctx?.close().catch(() => {});
        ctx = null;
        enabled = audible = false;
        return false;
      }
    }

    function update(r, running, timeScale = 1) {
      if (!enabled) return;
      setAudible(running && !r.done);
      if (!audible) return;
      const now = ctx.currentTime, speed = unit(r.v / 56);
      const pitch = .51 + .49 * unit(timeScale);
      let target = null, gap = Infinity;
      for (const car of r.rivals) {
        const d = car.s - r.s;
        if (d > 0 && d < gap) { target = car; gap = d; }
      }
      // As a rival drops behind, the revs settle back towards cruising speed
      // and rise again on the approach to the next car, even at top speed.
      const closing = target ? Math.max(0, r.v - target.v) : 0;
      const catchup = unit(1 - gap / 26) ** 2 * (r.brake ? 0 : 1);
      const revs = (28 + speed * 42 + catchup * 14) * pitch;
      exhaust.setTargetAtTime(revs, now, .073);
      motor.setTargetAtTime(revs * 8.46 + speed * 98, now, .056);
      drive.gain.setTargetAtTime(r.brake ? .074 : .097 + speed * .052 + catchup * .032, now, .039);
      whine.gain.setTargetAtTime(r.brake ? .007 : .009 + speed * .008 + catchup * .011, now, .05);
      tires.setTargetAtTime((1580 + speed * 1980) * pitch, now, .075);
      spray.gain.setTargetAtTime(.045 + speed * .058 + Math.abs(r.steer) * .036 + (r.brake ? .05 : 0), now, .042);

      // Build the leading edge before the pass. The simulation, not a
      // prediction, chooses the exact frame for the crest and Doppler fall.
      if (now < tailUntil) return;
      const near = closing > 0 ? unit(1 - gap / (.49 * closing)) ** 2 : 0;
      const side = target && target.x < r.x ? -1 : 1;
      if (pan.pan) pan.pan.setTargetAtTime(side * .63, now, .075);
      wind.setTargetAtTime((790 + near * 920) * pitch, now, .042);
      gust.gain.setTargetAtTime(near * (r.rank === 2 ? .49 : .17), now, .022);
    }

    function event(kind, r) {
      if (!enabled) return;
      const now = ctx.currentTime;
      if (kind === 'finish') {
        setAudible(false);
      } else if (kind === 'contact') {
        knock.gain.setValueAtTime(.48, now);
        knock.gain.setTargetAtTime(0, now + .004, .044);
      } else if (kind === 'pass' || kind === 'first') {
        const first = kind === 'first', tail = first ? .64 : .32;
        // Already-running noise avoids a buffer start delay. Hold the maximum
        // only for the overtake frame, then let the slipstream recede.
        gust.gain.cancelScheduledValues(now);
        gust.gain.setValueAtTime(first ? 1.08 : .27, now);
        if (first) gust.gain.setTargetAtTime(.63, now + .004, .007);
        gust.gain.setTargetAtTime(0, now + (first ? .023 : .006), tail / 5);
        wind.cancelScheduledValues(now);
        wind.setValueAtTime(first ? 1890 : 1410, now);
        wind.exponentialRampToValueAtTime(270, now + tail * .81);
        if (pan.pan) pan.pan.setTargetAtTime(0, now, tail * .29);
        tailUntil = now + tail;
      }
    }

    function reset() {
      if (!ctx) return;
      setAudible(false);
      const now = ctx.currentTime;
      for (const param of [gust.gain, knock.gain, wind]) {
        param.cancelScheduledValues(now);
        param.setValueAtTime(param === wind ? 920 : 0, now);
      }
      tailUntil = 0;
    }
    return {setEnabled, update, event, reset};
  };
})();
