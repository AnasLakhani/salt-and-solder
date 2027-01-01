/* Short Web Audio effects and a speed-dependent electric motor. */
(() => {
  globalThis.Rally.createAudio = () => {
    let ctx, out, motor, volume, noise, enabled = true;
    function unlock() {
      if (!enabled) return;
      if (!ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        ctx = new Audio();
        out = ctx.createGain();
        out.gain.value = .34;
        out.connect(ctx.destination);
        motor = ctx.createOscillator();
        motor.type = 'triangle';
        volume = ctx.createGain();
        volume.gain.value = 0;
        motor.connect(volume).connect(out);
        motor.start();
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(()=>{});
    }
    function toggle() {
      enabled = !enabled;
      if (enabled) unlock();
      if (ctx) out.gain.setTargetAtTime(enabled ? .34 : 0,ctx.currentTime,.012);
      return enabled;
    }
    function fx(type) {
      if (!enabled || !ctx) return;
      const t = ctx.currentTime;
      const gain = ctx.createGain();
      gain.connect(out);
      const ping = type==='star' || type==='finish', jump = type==='jump';
      const duration = type==='finish' ? .65 : ping ? .29 : jump ? .43 : .16;
      gain.gain.setValueAtTime(.001,t);
      gain.gain.linearRampToValueAtTime(ping ? .36 : jump ? .23 : .57,t+.014);
      gain.gain.exponentialRampToValueAtTime(.001,t+duration);
      if (ping || type==='start') {
        const osc = ctx.createOscillator();
        osc.connect(gain);
        osc.frequency.setValueAtTime(ping ? 790 : 250,t);
        osc.frequency.exponentialRampToValueAtTime(ping ? 1450 : 510,t+.086);
        osc.start(t); osc.stop(t+duration);
      } else {
        const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
        src.buffer = noise;
        filter.type = jump ? 'bandpass' : 'lowpass';
        filter.frequency.setValueAtTime(jump ? 1400 : 390,t);
        filter.frequency.exponentialRampToValueAtTime(84,t+duration);
        src.connect(filter).connect(gain);
        src.start(t); src.stop(t+duration);
      }
    }
    function engine(car,playing) {
      if (!ctx) return;
      const now = ctx.currentTime;
      const frequency = 72 + car.speed*4.2 + 3*Math.sin(car.time*13);
      motor.frequency.setTargetAtTime(frequency,now,.042);
      volume.gain.setTargetAtTime(playing && !car.air ? .065 : 0,now,.046);
    }
    return {unlock,toggle,fx,engine};
  };
})();
