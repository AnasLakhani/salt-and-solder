(() => {
  const R = globalThis.Rally;
  const $ = id => document.getElementById(id);
  const canvas = $('world'), sound = R.createAudio();
  let view;
  try {
    view = R.createView(canvas);
  } catch (error) {
    $('home').hidden = $('sound').hidden = true;
    $('error').hidden = false;
    throw error;
  }
  let state = R.newRun(), mode = 'home', previous = 0, time = 0, accumulator = 0;
  let best = Infinity, finishTime = 0, dirty = true;
  const keys = new Set();
  let drag = null, brakePointer = null;
  const step = 1/120;
  const format = t => Math.floor(t/60) + ':' + (Math.floor(t*100)%6000/100).toFixed(2).padStart(5,'0');

  function release() {
    drag = brakePointer = null;
    keys.clear();
    $('stick').hidden = true;
    $('brake').classList.remove('held');
  }
  function show(next) {
    release();
    mode = next;
    dirty = true;
    $('home').hidden = next!=='home';
    $('hud').hidden = next!=='drive';
    $('sound').hidden = next==='drive' || next==='coast';
    $('overlay').hidden = next!=='pause' && next!=='finish';
    if (next==='pause' || next==='finish') {
      const finished = next==='finish';
      $('heading').textContent = finished ? 'Finish!' : 'Paused';
      $('total').textContent = state.count + ' / ' + R.stars.length;
      $('elapsed').textContent = format(state.time);
      $('continue').querySelector('span').textContent = finished ? 'Race again' : 'Resume';
      $('restart').hidden = finished;
      $('message').textContent = finished ?
        (state.count===R.stars.length ? 'All stars collected!  ' : '') + 'Best time this session ' + format(best) :
        'Steer with a drag or the arrow keys. Collect stars to go faster.';
      $('continue').focus({preventScroll:true});
    } else if (next==='drive') {
      canvas.focus({preventScroll:true});
    }
    sound.engine(state,next==='drive');
  }
  function reset() {
    state = R.newRun();
    accumulator = 0;
    view.clear();
  }
  function start() {
    reset();
    sound.unlock();
    sound.fx('start');
    show('drive');
  }
  function resume() {
    if (mode==='finish') return start();
    sound.unlock();
    show('drive');
  }
  function pause() {
    if (mode==='drive') show('pause');
    else if (mode==='pause') resume();
  }

  $('drive').onclick = $('restart').onclick = start;
  $('pause').onclick = pause;
  $('continue').onclick = resume;
  $('garage').onclick = () => { reset(); show('home'); };
  $('sound').onclick = () => {
    const enabled = sound.toggle();
    $('sound').setAttribute('aria-pressed',String(enabled));
    $('sound').querySelector('use').setAttribute('href',enabled?'#speaker':'#muted');
    $('sound').querySelector('span').textContent = enabled ? 'Sound' : 'Muted';
    if (enabled) sound.fx('start');
  };
  for (const swatch of $('paint').children) {
    swatch.onclick = () => {
      for (const other of $('paint').children) other.setAttribute('aria-pressed', String(swatch===other));
      view.paint(swatch.dataset.paint);
      dirty = true;
    };
  }
  const driveKeys = ['ArrowLeft','ArrowRight','ArrowDown','KeyA','KeyD','KeyS','Space'];
  addEventListener('keydown', e => {
    if (e.metaKey || e.altKey || e.ctrlKey || e.repeat) return;
    if (['KeyP','Escape'].includes(e.code)) { pause(); return; }
    if (e.code==='Enter' && e.target.tagName==='BUTTON') {
      e.preventDefault();
      e.target.click();
      return;
    }
    if ((mode==='home' || mode==='finish' || mode==='pause') &&
        (e.code==='Enter' || e.code==='Space') && e.target.tagName!=='BUTTON') {
      e.preventDefault();
      if (mode==='home') start(); else resume();
      return;
    }
    if (mode!=='drive' || !driveKeys.includes(e.code)) return;
    e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  addEventListener('blur',()=>{ if (mode==='drive') pause(); });
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && mode==='drive') pause();
    previous = 0;
  });
  addEventListener('resize',()=>{dirty = true;});
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    if (mode==='drive') pause();
  });
  canvas.addEventListener('webglcontextrestored',()=>{dirty = true;});

  const brake = $('brake');
  brake.onpointerdown = e => {
    if (mode!=='drive' || brakePointer!==null) return;
    brakePointer = e.pointerId;
    brake.setPointerCapture(e.pointerId);
  };
  brake.onlostpointercapture = () => {brakePointer = null;};
  canvas.onpointerdown = e => {
    if (mode!=='drive' || drag || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId, x:e.clientX, steer:0};
    $('stick').hidden = false;
    $('stick').firstElementChild.style.transform = '';
  };
  canvas.onpointermove = e => {
    if (e.pointerId!==drag?.id) return;
    const range = Math.min(92,innerWidth*.16);
    const dx = R.route.clamp(e.clientX-drag.x,-range,range);
    // Re-centre at full lock so a thumb can reverse without crossing the screen.
    drag.x = e.clientX-dx;
    drag.steer = dx/range;
    $('stick').firstElementChild.style.transform = 'translateX('+drag.steer*38+'px)';
  };
  canvas.onlostpointercapture = e => {
    if (e.pointerId!==drag?.id) return;
    drag = null;
    $('stick').hidden = true;
  };
  function event(type) {
    sound.fx(type);
    if (type!=='jump') view.burst(state,type);
    if (type==='star') {
      $('stars').classList.remove('pop');
      void $('stars').offsetWidth;
      $('stars').classList.add('pop');
    }
    if (type==='finish') {
      best = Math.min(best,state.time);
      finishTime = time;
      show('coast');
    }
  }
  function stepGame(dt) {
    const left = keys.has('ArrowLeft') || keys.has('KeyA'), right = keys.has('ArrowRight') || keys.has('KeyD');
    const input = {
      steer: drag ? drag.steer : Number(right)-Number(left),
      brake: brakePointer!==null || keys.has('ArrowDown') || keys.has('KeyS') || keys.has('Space'),
    };
    accumulator += dt;
    while (accumulator>=step) {
      R.drive(state,step,input,event);
      accumulator -= step;
    }
    sound.engine(state,mode==='drive');
    $('score').textContent = state.count;
    $('fill').style.transform = 'scaleX('+ state.s/R.route.length +')';
    $('time').textContent = format(state.time);
    $('km').textContent = Math.round(state.speed*3.6);
    $('brake').classList.toggle('held',input.brake);
    $('speed').classList.toggle('boost',state.boost>0);
    $('help').hidden = state.time>3.2 || !!drag;
  }
  function frame(now) {
    const dt = previous ? Math.min(.1,(now-previous)/1000) : 0;
    const moving = mode==='home' || mode==='drive' || mode==='coast';
    // Keep the garage alive at 30 fps. A paused frame needs no GPU work.
    if (mode==='home' && !dirty && dt<.031) return requestAnimationFrame(frame);
    previous = now;
    if (moving) time += dt;
    if (mode==='drive') stepGame(dt);
    if (mode==='coast' && time-finishTime>1) show('finish');
    if (moving || dirty) view.draw(state, moving ? dt : 0, time, mode==='home');
    dirty = false;
    requestAnimationFrame(frame);
  }
  frame(performance.now());
  $('drive').disabled = false;
  $('drive').querySelector('span').textContent = 'Drive';
})();
