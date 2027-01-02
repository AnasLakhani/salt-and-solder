/* The track and wheel motion run on the same clock. Moving the camera and
   opening the pause menu stay responsive even at one tenth speed. */
(() => {
  const C = City, byId = id => document.getElementById(id);
  const world = byId('world'), tire = byId('tire'), sound = byId('sound'), pause = byId('pause');
  const start = byId('start'), brake = byId('brake'), stick = byId('stick'), overlay = byId('shade');
  const audio = C.createAudio(), keys = new Set();
  const step = 1/120, clamp = C.clamp;
  const clock = t => Math.floor(t/60)+':'+(Math.floor(t*100)%6000/100).toFixed(2).padStart(5,'0');
  let view, race = C.newRace(), state = 'grid', unmuted = true;
  let prev = 0, debt = 0, sceneTime = 0, close = false, camera = 0;
  let drag, steering = 0, braking = false, dirty = true;
  function label(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }
  function speed() {
    label(byId('rank'),String(race.rank));
    label(byId('timer'),clock(race.time));
    label(byId('km'),String(Math.round(3.6*race.v)));
    const left = C.finish-race.s;
    label(byId('distance'),left<1000 ? Math.ceil(left)+' m' : (left/1000).toFixed(2)+' km');
    byId('progress').style.transform='scaleX('+race.s/C.finish+')';
  }
  function toggleCamera(on) {
    close = on;
    tire.setAttribute('aria-pressed',String(close));
    label(tire.querySelector('span'),close ? 'Chase cam' : 'Tire cam');
    byId('slow').hidden = !close;
    label(byId('slow'),state==='grid' ? 'Rear tire' : '0.1× Slow motion');
  }
  function release() {
    keys.clear();
    steering = 0;
    drag = null;
    stick.hidden = true;
    braking = false;
    brake.classList.remove('held');
  }
  function enable(on) {
    unmuted = audio.setEnabled(on);
    sound.setAttribute('aria-pressed',String(unmuted));
  }
  function change(next) {
    release();
    const grid = next==='grid', running = next==='race', done = next==='finish';
    state = document.body.dataset.state = next;
    dirty = true;
    prev = 0;
    byId('launch').hidden = byId('title').hidden = !grid;
    byId('dash').hidden = pause.hidden = !running;
    byId('instruments').inert = !grid && !running;
    overlay.hidden = grid || running;
    toggleCamera(close);
    if (running && unmuted) enable(true);
    audio.update(race,running,close ? .1 : 1);
    if (!overlay.hidden) {
      const place = ['','1st','2nd','3rd','4th','5th','6th','7th'][race.rank];
      label(byId('heading'),done ? (race.rank===1 ? 'Victory' : 'Finished') : 'Paused');
      label(byId('result'),place+' of 7  ·  '+clock(race.time)+'  ·  '+(race.s/1000).toFixed(2)+' km');
      label(byId('continue').querySelector('span'),done ? 'Replay' : 'Resume');
      byId('restart').hidden = done;
      byId('continue').focus({preventScroll:true});
    } else {
      document.activeElement?.blur();
      speed();
    }
  }
  function reset(next) {
    audio.reset();
    race = C.newRace();
    debt = camera = sceneTime = 0;
    close = false;
    change(next);
  }
  function pauseRace() {
    if (state==='race') change('paused');
  }
  function resume() {
    if (state==='finish') reset('race');
    else if (state==='paused') change('race');
  }
  sound.onclick = () => enable(!unmuted);
  start.onclick = () => change('race');
  pause.onclick = pauseRace;
  tire.onclick = () => toggleCamera(!close);
  byId('continue').onclick = resume;
  byId('restart').onclick = () => reset('race');
  byId('grid').onclick = () => reset('grid');
  world.onpointerdown = e => {
    if (state!=='race' || drag || e.button!==0) return;
    world.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY};
    stick.style.left = drag.x+'px';
    stick.style.top = drag.y+'px';
    stick.firstElementChild.style.transform = 'none';
    stick.hidden = false;
  };
  world.onpointermove = e => {
    if (e.pointerId!==drag?.id) return;
    steering = clamp((e.clientX-drag.x)/Math.min(58,innerWidth*.13),-1,1);
    stick.firstElementChild.style.transform = 'translateX('+steering*45+'px)';
  };
  world.onlostpointercapture = e => {
    if (drag?.id===e.pointerId) {
      drag = null;
      steering = 0;
      stick.hidden = true;
    }
  };
  brake.onpointerdown = e => {
    brake.setPointerCapture(e.pointerId);
    braking = true;
    brake.classList.add('held');
  };
  brake.onlostpointercapture = () => {
    braking = false;
    brake.classList.remove('held');
  };
  window.addEventListener('keydown',e => {
    if (!view || e.metaKey || e.altKey || e.ctrlKey) return;
    const k = e.key.toLowerCase();
    if (k==='tab' && !overlay.hidden) {
      const options = [...overlay.querySelectorAll('button:not([hidden])')];
      const i = options.indexOf(document.activeElement);
      options[(i+(e.shiftKey ? -1 : 1)+options.length)%options.length].focus();
      e.preventDefault();
      return;
    }
    if ((k==='enter' || k===' ') && document.activeElement.tagName==='BUTTON') return;
    if (['arrowleft','arrowright','arrowdown','a','d','s',' '].includes(k)) {
      e.preventDefault();
      keys.add(k);
    }
    if (e.repeat) return;
    if (k==='escape' || k==='p') state==='paused' ? resume() : pauseRace();
    if (k==='enter' && state==='grid') change('race');
    if (k==='c' && overlay.hidden) toggleCamera(!close);
  });
  window.addEventListener('keyup',e => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',pauseRace);
  window.addEventListener('resize',() => {dirty=true;});
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) pauseRace();
    prev = 0;
  });
  world.addEventListener('webglcontextlost',e => {
    e.preventDefault();
    pauseRace();
    byId('error').hidden = false;
  });

  const emit = kind => audio.event(kind,race);
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || (!overlay.hidden && !dirty)) return;
    const real = prev ? clamp((now-prev)*.001,0,.1) : 0;
    prev = now;
    const grid = state==='grid', running = state==='race';
    if (running || grid) camera = clamp(camera+(close ? 1 : -1)*real*1.65,0,1);
    const scale = 1-.9*camera*camera*(3-2*camera);
    let dt = 0;
    if (running) {
      const right = keys.has('arrowright') || keys.has('d');
      const left = keys.has('arrowleft') || keys.has('a');
      const turn = left || right ? Number(right)-Number(left) : steering;
      const stop = braking || keys.has('arrowdown') || keys.has('s') || keys.has(' ');
      debt += real*scale;
      while (debt>=step && !race.done) {
        C.step(race,step,turn,stop,emit);
        debt -= step;
        dt += step;
      }
      speed();
      view.adapt(real);
    }
    sceneTime += grid ? real : dt;
    audio.update(race,running,scale);
    const fraction = race.done ? 0 : debt;
    view.draw(race,dt,sceneTime+fraction,camera,grid,fraction);
    dirty = false;
    if (race.done && running) change('finish');
  }
  C.createView(world).then(v => {
    view = v;
    view.draw(race,0,0,0,true);
    start.disabled = tire.disabled = sound.disabled = false;
    label(start.querySelector('span'),'Start race');
    requestAnimationFrame(frame);
  }).catch(error => {
    console.error(error);
    byId('error').hidden = false;
  });
})();
