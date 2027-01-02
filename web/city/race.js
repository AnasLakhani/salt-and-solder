/* All distances in metres. A running start keeps the field together.
   One step takes 1/120 s even when the tire camera is slowing down time. */
(() => {
  const City = globalThis.City = globalThis.City || {};
  const {abs,max,min,exp,sign} = Math;
  const clamp = City.clamp = (x,a,b)=>max(a,min(b,x));
  const grid = [
    [-2, 11, 44.2, '#1597ea'], [6, 16, 47.8, '#feb50a'],
    [-6, 26, 50.8, '#f3f6fa'], [2, 42, 52.5, '#12bda4'],
    [-2, 57, 53.3, '#6526dc'], [6, 76, 53.65, '#ff630f']
  ];
  City.finish = 2280;
  City.newRace = () => ({
    x:2, s:0, vx:0, v:25, steer:0, brake:false, rank:7, time:0, hit:0, winCue:false,
    rivals:grid.map(([x,s,maxV,color])=>({x,s,maxV,color,v:24})), done:false,
  });

  City.step = (r,dt,turn,brake,emit) => {
    if (r.done) return;
    r.time += dt;
    r.hit = max(0,r.hit-dt);
    r.brake = brake;
    r.steer += (turn-r.steer)*(1-exp(-13*dt));
    r.vx += (r.steer*9.8-r.vx)*(1-exp(-7*dt));
    r.x += r.vx*dt;
    // An electric motor with diminishing torque near its top speed.
    r.v += dt*(brake ? -22 : min(9.8,(55.8-r.v)*.57));
    r.v = clamp(r.v,12,55.8);
    r.s += r.v*dt;
    function impact() {
      if (!r.hit) {
        r.hit=.48;
        r.v = max(12,r.v*.88);
        emit('contact');
      }
    }
    if (abs(r.x)>7.16) {
      r.x = sign(r.x)*7.16;
      r.vx = -sign(r.x)*2;
      impact();
    }
    for (const rival of r.rivals) {
      rival.v += min(7.4,(rival.maxV-rival.v)*.7)*dt;
      rival.s += rival.v*dt;
      const gap = rival.s-r.s, dx = r.x-rival.x;
      if (abs(gap)<4.53 && abs(dx)<2.05) {
        if (gap>4.18 && r.v>=rival.v) {
          // Stay behind a car until there is room to pass.
          r.s = rival.s-4.53;
          impact();
          r.v = min(r.v,rival.v);
        } else if (gap < -4.18 && r.v<rival.v) {
          rival.s = r.s-4.53;
          rival.v = r.v;
        } else {
          // There's no car-width gap between an outer lane and its wall.
          const away = abs(rival.x)>5 ? -sign(rival.x) : sign(dx) || -sign(rival.x);
          r.x = rival.x + 2.05*away;
          r.vx = away * max(.2,abs(r.vx)*.21);
          impact();
        }
      }
    }
    const before = r.rank;
    r.rank = 1;
    for (const rival of r.rivals) if (rival.s > r.s) r.rank++;
    if (r.rank===1 && before!==1 && !r.winCue) {
      r.winCue = true;
      emit('first');
    } else if (r.rank<before) emit('pass');
    if (r.s>=City.finish) {
      r.s = City.finish;
      r.done = true;
      emit('finish');
    }
  };
})();
